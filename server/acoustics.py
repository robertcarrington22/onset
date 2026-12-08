"""What the sound itself shows, which a transcript cannot.

Whisper hands back words. It erases sound repetitions, it stretches word timings
across blocks, and it carries nothing about how a word was started. Hard onsets,
loudness errors, and broken phonation only exist in the waveform, so this module
measures them there. It runs on the decoded turn, once, and keeps nothing.

    analyze(audio, sample_rate=16000) -> dict of plain measurements

This file only measures. It does not decide what counts as an error: that is
server/targets.mjs, which also knows which word each moment landed on.

Sources for the choices below:
- Onset rise over the first 100 ms: Webster's Precision Fluency Shaping, and
  US patent 4,020,567.
- Energy near the fundamental against its harmonics, and how that balance shifts
  over 50 to 100 ms: US patent 10,789,966. Its own data found loudness alone did
  no better than chance at telling gentle from not gentle (AUC 0.42), so loudness
  is never the only evidence for an onset.
- Too loud, too soft, intense peak, and gentle offset as named errors: US patent
  10,188,341.
- 250 ms as the shortest pause that counts, and 0.5 s for a prolongation or a
  block: the stuttering measurement literature.

Everything is relative to the person's own level in this turn. Distance from the
microphone changes absolute level, so absolute level means nothing here.
"""

import numpy as np

SR = 16000
HOP = 160  # 10 ms
WIN = 400  # 25 ms
FRAME_S = HOP / SR

# Speech and pauses
PAUSE_S = 0.25  # a silence this long ends a phrase
BREAK_MIN_S = 0.15  # shorter dips are ordinary stop closures
MIN_PHRASE_S = 0.08
MIN_LEAD_FRAMES = 3

# Recording quality. Below these the target measures are not trusted.
MIN_SNR_DB = 18.0
MAX_CLIPPED = 0.001
MIN_SPEECH_S = 0.4

# Voicing
F0_MIN = 70.0
F0_MAX = 400.0
VOICED_NCCF = 0.6

# Syllable nuclei and repeated units
NUCLEUS_DIP_DB = 5.0
UNIT_MAX_S = 0.45
UNIT_MIN_S = 0.04
UNIT_GAP_MAX_S = 0.6
REPEAT_SIMILARITY = 0.72
REPEAT_DURATION_RATIO = 2.2

# Held sounds
PROLONG_MIN_S = 0.5
PROLONG_SIMILARITY = 0.8
PROLONG_LEVEL_DB = 8.0

# Pitch breaks
PITCH_JUMP_ST = 4.0
OCTAVE_ERROR_ST = 10.0


def runs(mask):
    """(start, end) index pairs for each stretch of True."""
    edges = np.flatnonzero(np.diff(np.concatenate(([0], mask.astype(np.int8), [0]))))
    return list(zip(edges[::2].tolist(), edges[1::2].tolist()))


def frame_time(i):
    return i * FRAME_S + WIN / (2 * SR)


def frames_of(x, length, hop):
    if x.size < length:
        x = np.pad(x, (0, length - x.size))
    count = 1 + (x.size - length) // hop
    return np.lib.stride_tricks.sliding_window_view(x, length)[::hop][:count]


def level_db(x):
    window = np.hanning(WIN)
    power = np.sum((frames_of(x, WIN, HOP) * window) ** 2, axis=1) / np.sum(window**2)
    return 10 * np.log10(power + 1e-10)


def gate(db):
    """The person's noise floor and speech level, and which frames are speech."""
    active = db[db > -90]
    if active.size == 0:
        return -100.0, -100.0, np.zeros(db.size, dtype=bool)
    floor = float(np.percentile(active, 5))
    top = float(np.percentile(active, 95))
    high = max(floor + 10, top - 32)
    low = high - 6
    mask = np.zeros(db.size, dtype=bool)
    for a, b in runs(db > low):
        if np.any(db[a:b] > high):
            mask[a:b] = True
    return floor, top, mask


def pitch_track(x, speech):
    """Normalized autocorrelation pitch on 40 ms frames, one per level frame."""
    length = 640
    pad = (length - WIN) // 2
    padded = np.pad(x, (pad, length))
    frames = frames_of(padded, length, HOP)[: speech.size]
    f0 = np.zeros(speech.size)
    nccf = np.zeros(speech.size)
    wanted = np.flatnonzero(speech[: frames.shape[0]])
    if wanted.size == 0:
        return f0, nccf

    window = np.hanning(length)
    window_ac = np.fft.irfft(np.abs(np.fft.rfft(window, 2 * length)) ** 2)[: length // 2]
    window_ac = window_ac / window_ac[0]
    low_lag = int(SR / F0_MAX)
    high_lag = min(int(SR / F0_MIN), window_ac.size - 2)

    block = frames[wanted] - frames[wanted].mean(axis=1, keepdims=True)
    spectrum = np.fft.rfft(block * window, 2 * length, axis=1)
    ac = np.fft.irfft(np.abs(spectrum) ** 2, axis=1)[:, : length // 2]
    energy = ac[:, 0:1]
    r = np.where(energy > 1e-12, ac / np.maximum(energy, 1e-12), 0.0) / window_ac
    r = r[:, : high_lag + 2]

    for row, frame in enumerate(wanted):
        c = r[row]
        peaks = np.flatnonzero((c[low_lag:-1] > c[low_lag - 1:-2]) & (c[low_lag:-1] >= c[low_lag + 1:])) + low_lag
        if peaks.size == 0:
            continue
        best = c[peaks].max()
        # The shortest lag that is nearly as strong: longer ones are its multiples.
        lag = peaks[np.argmax(c[peaks] >= 0.92 * best)]
        before, here, after = c[lag - 1], c[lag], c[lag + 1]
        bend = before - 2 * here + after
        exact = lag + (0.5 * (before - after) / bend if abs(bend) > 1e-9 else 0.0)
        nccf[frame] = min(1.0, here)
        if here >= VOICED_NCCF:
            f0[frame] = SR / exact
    return f0, nccf


def mel_filters(bands=40, nfft=512):
    def to_mel(hz):
        return 2595 * np.log10(1 + hz / 700)

    points = 700 * (10 ** (np.linspace(to_mel(60), to_mel(SR / 2), bands + 2) / 2595) - 1)
    bins = points / (SR / nfft)
    grid = np.arange(nfft // 2 + 1)
    filters = np.zeros((bands, grid.size))
    for i in range(bands):
        left, mid, right = bins[i], bins[i + 1], bins[i + 2]
        filters[i] = np.maximum(0, np.minimum((grid - left) / (mid - left), (right - grid) / (right - mid)))
    return filters


def mel_frames(x):
    """Log-mel spectra with the turn's average removed, each frame unit length."""
    window = np.hanning(WIN)
    power = np.abs(np.fft.rfft(frames_of(x, WIN, HOP) * window, 512, axis=1)) ** 2
    mel = np.log(power @ mel_filters().T + 1e-8)
    return mel


def normalized(mel, speech):
    centre = mel[speech].mean(axis=0) if speech.any() else mel.mean(axis=0)
    shifted = mel - centre
    return shifted / (np.linalg.norm(shifted, axis=1, keepdims=True) + 1e-8)


def smooth(curve, frames=3):
    if frames < 2:
        return curve
    kernel = np.ones(frames) / frames
    return np.convolve(np.pad(curve, frames, mode="edge"), kernel, mode="same")[frames:-frames]


def find_units(db, speech):
    """Syllable-like units: level peaks separated by a real dip."""
    curve = smooth(db)
    rising = (curve[1:-1] >= curve[:-2]) & (curve[1:-1] > curve[2:])
    tops = np.flatnonzero(rising) + 1
    peaks = []
    for i in tops:
        if not speech[i]:
            continue
        if peaks:
            dip = curve[peaks[-1] : i + 1].min()
            if dip > min(curve[peaks[-1]], curve[i]) - NUCLEUS_DIP_DB:
                if curve[i] > curve[peaks[-1]]:
                    peaks[-1] = int(i)
                continue
        peaks.append(int(i))

    units = []
    for k, peak in enumerate(peaks):
        left = peaks[k - 1] if k else 0
        right = peaks[k + 1] if k + 1 < len(peaks) else curve.size - 1
        left_edge = left + int(np.argmin(curve[left : peak + 1])) if k else max(0, peak - 60)
        right_edge = peak + int(np.argmin(curve[peak : right + 1]))
        start, end = peak, peak
        while start > left_edge and curve[start - 1] > curve[peak] - 15 and speech[start - 1]:
            start -= 1
        while end < right_edge and curve[end + 1] > curve[peak] - 15 and speech[end + 1]:
            end += 1
        units.append({"peak": peak, "start": start, "end": end + 1, "db": float(curve[peak])})
    return units


def similarity(a, b):
    """Cosine similarity along the best time alignment of two short stretches."""
    costs = 1 - a @ b.T
    n, m = costs.shape
    grid = np.full((n + 1, m + 1), np.inf)
    grid[0, 0] = 0
    for i in range(1, n + 1):
        for j in range(max(1, i - 6), min(m, i + 6) + 1):
            grid[i, j] = costs[i - 1, j - 1] + min(grid[i - 1, j], grid[i, j - 1], grid[i - 1, j - 1])
    return 1 - float(grid[n, m]) / (n + m)


def find_repetitions(units, mel):
    """Runs of short units that sound alike, which Whisper tends to tidy away."""
    def short(u):
        return UNIT_MIN_S <= (u["end"] - u["start"]) * FRAME_S <= UNIT_MAX_S

    def alike(a, b):
        la, lb = a["end"] - a["start"], b["end"] - b["start"]
        if not short(a) or (b["start"] - a["end"]) * FRAME_S > UNIT_GAP_MAX_S:
            return 0.0
        n = min(la, lb)
        if max(la, n) / max(n, 1) > REPEAT_DURATION_RATIO:
            return 0.0
        # The last unit may be the whole word: compare only its beginning.
        return similarity(mel[a["start"] : a["start"] + n], mel[b["start"] : b["start"] + n])

    found = []
    i = 0
    while i + 1 < len(units):
        scores = []
        j = i
        while j + 1 < len(units):
            score = alike(units[j], units[j + 1])
            if score < REPEAT_SIMILARITY:
                break
            scores.append(score)
            j += 1
        if scores:
            first, last = units[i], units[j]
            found.append({
                "start": round(frame_time(first["start"]), 3),
                "end": round(frame_time(last["start"]), 3),
                "times": len(scores) + 1,
                "unit_ms": round(1000 * float(np.median([(units[k]["end"] - units[k]["start"]) * FRAME_S for k in range(i, j)]))),
                "similarity": round(float(np.mean(scores)), 2),
            })
            i = j
        i += 1
    return found


def find_held(mel, db, speech, voiced, phrases):
    """Stretches where the sound stops changing."""
    held = []
    for phrase in phrases:
        a, end = phrase["frames"]
        while a < end:
            b = a + 1
            total = mel[a].copy()
            while b < end and speech[b]:
                centre = total / np.linalg.norm(total)
                if float(mel[b] @ centre) < PROLONG_SIMILARITY:
                    break
                if abs(db[b] - db[a:b].mean()) > PROLONG_LEVEL_DB:
                    break
                total += mel[b]
                b += 1
            seconds = (b - a) * FRAME_S
            if seconds >= PROLONG_MIN_S:
                held.append({
                    "start": round(frame_time(a), 3),
                    "end": round(frame_time(b), 3),
                    "duration": round(seconds, 2),
                    "voiced": bool(voiced[a:b].mean() > 0.5),
                    "final": bool(end - b < 15),
                })
                a = b
            else:
                a += max(1, (b - a) // 2)
    return held


def envelope(x, start_s, end_s):
    """20 ms Hann level at a 2 ms step, short enough to see an attack."""
    a = max(0, int(start_s * SR))
    b = min(x.size, int(end_s * SR))
    kernel = np.hanning(320)
    kernel = kernel / kernel.sum()
    power = np.convolve(x[a:b] ** 2, kernel, mode="same")
    return np.sqrt(power[::32]), a / SR


def harmonic_balance(x, t0, f0, floor_db):
    """Energy around the second harmonic against the fundamental, in dB, over time.

    A gentle onset starts with the fundamental in charge and brings the harmonics
    in within 50 to 100 ms. A hard one has them from the first cycle.
    """
    length = 512
    window = np.hanning(length)
    freqs = np.fft.rfftfreq(4096, 1 / SR)
    h1 = (freqs >= 0.5 * f0) & (freqs < 1.5 * f0)
    h2 = (freqs >= 1.5 * f0) & (freqs < 2.5 * f0)
    points = []
    for ms in range(0, 240, 10):
        at = int(t0 * SR) + int(ms * SR / 1000)
        chunk = x[at : at + length]
        if chunk.size < length:
            break
        if 10 * np.log10(np.mean(chunk**2) + 1e-10) < floor_db + 10:
            continue
        power = np.abs(np.fft.rfft((chunk - chunk.mean()) * window, 4096)) ** 2
        points.append((ms, 10 * np.log10((power[h2].sum() + 1e-12) / (power[h1].sum() + 1e-12))))
    early = [v for ms, v in points if ms <= 40]
    late = [v for ms, v in points if 90 <= ms <= 200]
    if not early or not late:
        return None, None
    return float(np.mean(early)), float(np.mean(late) - np.mean(early))


def measure_onset(x, start_s, floor_db, f0, nccf, db):
    """How one phrase began."""
    env, origin = envelope(x, start_s - 0.1, start_s + 0.5)
    if env.size < 20:
        return None
    from_start = int(0.1 / 0.002)
    search = env[from_start:]
    if search.size < 10 or search.max() <= 0:
        return None
    # The first strong peak, not the loudest moment in the phrase.
    strong = 0.7 * search.max()
    top = None
    for i in range(1, search.size - 1):
        if search[i] >= strong and search[i] >= search[i - 1] and search[i] >= search[i + 1]:
            top = i
            break
    top = from_start + (top if top is not None else int(np.argmax(search)))
    peak = env[top]
    noise = 10 ** (floor_db / 20)
    low = max(0.1 * peak, 1.5 * noise)
    # Walk forward from the silence. A consonant before the vowel is part of the
    # start of the phrase, even when the level dips between the two.
    rising = np.flatnonzero(env[: top + 1] > low)
    begin = max(0, int(rising[0]) - 1) if rising.size else 0
    above = np.flatnonzero(env[begin : top + 1] >= 0.9 * peak)
    rise_ms = (int(above[0]) if above.size else top - begin) * 2.0

    def at(ms):
        return 20 * np.log10(env[min(begin + ms // 2, env.size - 1)] + 1e-9)

    peak_db = 20 * np.log10(peak + 1e-9)
    t0 = origin + begin * 0.002

    first = int(round((t0 - WIN / (2 * SR)) / FRAME_S))
    first = max(0, min(first, f0.size - 1))
    opening = f0[first : first + 5]
    voiced_share = float(np.mean(opening > 0)) if opening.size else 0.0
    body = nccf[first : first + 20]
    pitch = f0[first : first + 25]
    pitch = pitch[pitch > 0]

    kind = "voiced"
    contact_db = None
    if voiced_share < 0.5:
        # It starts unvoiced. Either a short burst or sustained frication, and
        # the question for both is how much pressure went into it.
        voiced_at = np.flatnonzero(f0[first : first + 40] > 0)
        lead = (int(voiced_at[0]) if voiced_at.size else 40) * FRAME_S
        kind = "burst" if lead < 0.07 else "frication"
        vowel = first + (int(voiced_at[0]) if voiced_at.size else 0)
        consonant_db = float(db[first : max(first + 1, vowel)].max())
        vowel_db = float(db[vowel : vowel + 25].max()) if vowel + 1 < db.size else consonant_db
        contact_db = round(consonant_db - vowel_db, 1)

    start_balance, shift = (None, None)
    if kind == "voiced" and pitch.size >= 3:
        start_balance, shift = harmonic_balance(x, t0, float(np.median(pitch)), floor_db)

    return {
        "t": round(t0, 3),
        "kind": kind,
        "rise_ms": round(rise_ms),
        "early_db": round(float(peak_db - at(30)), 1),
        "by_100ms_db": round(float(peak_db - at(100)), 1),
        "h2h1_db": None if start_balance is None else round(start_balance, 1),
        "h2h1_shift_db": None if shift is None else round(shift, 1),
        "contact_db": contact_db,
        "periodicity": round(float(body.mean()), 2) if body.size else None,
    }


def measure_offset(x, end_s):
    """How one phrase ended: the time from 90% to 10% of its last peak."""
    env, origin = envelope(x, end_s - 0.4, end_s + 0.15)
    if env.size < 10 or env.max() <= 0:
        return None
    top = max(range(env.size), key=lambda i: (env[i] >= 0.7 * env.max(), i))
    while top + 1 < env.size and env[top + 1] >= env[top]:
        top += 1
    peak = env[top]
    tail = env[top:]
    high = np.flatnonzero(tail >= 0.9 * peak)
    low = np.flatnonzero(tail <= 0.1 * peak)
    if low.size == 0:
        return None
    return {"t": round(origin + (top + int(low[0])) * 0.002, 3), "fall_ms": round((int(low[0]) - int(high[-1] if high[-1] < low[0] else 0)) * 2.0)}


def measure_contour(units, a, b, voiced):
    """Loudness across the syllables of one phrase."""
    nuclei = [u for u in units if a <= u["peak"] < b and voiced[max(0, u["peak"] - 2) : u["peak"] + 3].any()]
    if len(nuclei) < 2:
        return {"nuclei": len(nuclei), "range_db": None, "spikes": [], "final_drop_db": None, "final_fade_db": None, "syllable_ms": None}
    levels = np.array([u["db"] for u in nuclei])
    centre = float(np.median(levels))
    spikes = []
    for k, u in enumerate(nuclei):
        others = np.delete(levels, k)
        over = u["db"] - float(np.median(others))
        if over >= 6:
            spikes.append({"t": round(frame_time(u["peak"]), 3), "over_db": round(over, 1)})
    spacing = np.diff([u["peak"] for u in nuclei]) * FRAME_S * 1000
    return {
        "nuclei": len(nuclei),
        "range_db": round(float(np.std(levels)), 1),
        "spikes": spikes,
        "final_drop_db": round(centre - float(levels[-1]), 1),
        # One weak last syllable is ordinary. A fade takes the last two down together.
        "final_fade_db": round(centre - float(np.mean(levels[-2:])), 1),
        "syllable_ms": round(float(np.median(spacing))),
    }


def find_pitch_breaks(f0, a, b):
    """Sudden pitch jumps inside voicing, a common sign of tension."""
    found = []
    i = a
    while i + 3 < b:
        here, then = f0[i], f0[i + 2]
        if here > 0 and then > 0 and f0[i + 1] > 0:
            step = 12 * abs(np.log2(then / here))
            after = f0[min(i + 4, b - 1)]
            stays = after > 0 and 12 * abs(np.log2(after / then)) < 2
            if PITCH_JUMP_ST <= step < OCTAVE_ERROR_ST and stays:
                found.append({"t": round(frame_time(i), 3), "semitones": round(float(step), 1)})
                i += 10
                continue
        i += 1
    return found


def analyze(audio):
    x = np.asarray(audio, dtype=np.float64)
    empty = {"quality": {"ok": False, "reason": "no_signal", "snr_db": 0.0, "clipped": 0.0, "speech_s": 0.0},
             "phrases": [], "gaps": [], "repetitions": [], "held": []}
    if x.size < WIN or np.max(np.abs(x)) < 1e-5:
        return empty

    db = level_db(x)
    floor, top, speech = gate(db)
    clipped = float(np.mean(np.abs(x) >= 0.995))
    speech_s = float(speech.sum()) * FRAME_S
    snr = top - floor if floor > -90 else 60.0

    reason = None
    if speech_s < MIN_SPEECH_S:
        reason = "too_short"
    elif snr < MIN_SNR_DB:
        reason = "noisy"
    elif clipped > MAX_CLIPPED:
        reason = "clipped"
    quality = {"ok": reason is None, "reason": reason, "snr_db": round(snr, 1), "clipped": round(clipped, 4), "speech_s": round(speech_s, 2)}
    if speech_s == 0:
        return {**empty, "quality": quality}

    f0, nccf = pitch_track(x, speech)
    voiced = f0 > 0
    mel = normalized(mel_frames(x), speech)
    units = find_units(db, speech)

    # Phrases are speech runs split by a real pause. Shorter dips stay inside
    # the phrase and are the voicing breaks.
    pause_frames = int(round(PAUSE_S / FRAME_S))
    spans = []
    for a, b in runs(speech):
        if spans and a - spans[-1][1] < pause_frames:
            spans[-1][1] = b
        else:
            spans.append([a, b])
    spans = [s for s in spans if (s[1] - s[0]) * FRAME_S >= MIN_PHRASE_S]

    phrases = []
    for a, b in spans:
        inside = speech[a:b]
        breaks = []
        for p, q in runs(~inside):
            seconds = (q - p) * FRAME_S
            if seconds >= BREAK_MIN_S:
                breaks.append({"t": round(frame_time(a + p), 3), "duration": round(seconds, 2)})
        start_s, end_s = frame_time(a), frame_time(b)
        phrases.append({
            "frames": (a, b),
            "start": round(start_s, 3),
            "end": round(end_s, 3),
            "voiced_share": round(float(voiced[a:b][inside].mean()), 2) if inside.any() else 0.0,
            # A recording that opens mid-word cut the onset off: there is nothing to judge.
            "onset": measure_onset(x, start_s, floor, f0, nccf, db) if a >= MIN_LEAD_FRAMES else None,
            "offset": measure_offset(x, end_s),
            "contour": measure_contour(units, a, b, voiced),
            "breaks": breaks,
            "pitch_breaks": find_pitch_breaks(f0, a, b),
        })

    gaps = []
    for left, right in zip(phrases, phrases[1:]):
        p, q = left["frames"][1], right["frames"][0]
        noise = db[p:q]
        gaps.append({
            "start": left["end"],
            "end": right["start"],
            "duration": round(right["start"] - left["end"], 2),
            "audible": bool(noise.size and np.mean(noise > floor + 6) > 0.4),
        })

    held = find_held(mel, db, speech, voiced, phrases)
    repetitions = find_repetitions(units, mel)
    for p in phrases:
        del p["frames"]
    return {"quality": quality, "phrases": phrases, "gaps": gaps, "repetitions": repetitions, "held": held}
