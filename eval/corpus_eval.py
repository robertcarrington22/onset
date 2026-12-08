"""Real speech check. Fluent lines measure false alarms; controlled edits of the
same lines have a known answer, so they measure detection."""
import glob, json, os, sys, wave
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "server"))
import numpy as np
import av
import acoustics as A

here = os.path.dirname(os.path.abspath(__file__))
SR = A.SR
rng = np.random.default_rng(3)


def load(path):
    r = av.AudioResampler(format="s16", layout="mono", rate=SR)
    out = []
    with av.open(path) as c:
        st = c.streams.audio[0]
        for f in c.decode(st):
            for o in r.resample(f):
                out.append(o.to_ndarray().reshape(-1))
        for o in r.resample(None):
            out.append(o.to_ndarray().reshape(-1))
    return np.concatenate(out).astype(np.float64) / 32768


def trim(x):
    db = A.level_db(x)
    on = np.flatnonzero(db > db.max() - 40)
    return x[max(0, on[0] * A.HOP - 160): on[-1] * A.HOP + A.WIN + 800]


def room(x):
    x = x / np.max(np.abs(x)) * 0.5
    pad = np.zeros(int(0.5 * SR))
    y = np.concatenate((pad, x, pad))
    return y + 10 ** (-62 / 20) * rng.normal(0, 1, y.size)


files = sorted(glob.glob(here + "/corpus/*.wav"))
lines = {os.path.basename(f): trim(load(f)) for f in files}
VOWEL_LINES = {"00", "01", "02", "03", "10", "12" if False else "14", "15", "17"}  # lines that open on a vowel


def unit_list(x):
    db = A.level_db(x)
    _, _, sp = A.gate(db)
    return A.find_units(db, sp)


def mid_unit(x):
    us = [u for u in unit_list(x) if 0.25 * x.size < u["start"] * A.HOP < 0.75 * x.size and (u["end"] - u["start"]) > 8]
    return us[len(us) // 2] if us else None


def edit_repeat(x, times=3):
    u = mid_unit(x)
    if u is None:
        return None
    a, b = u["start"] * A.HOP, u["start"] * A.HOP + int(0.11 * SR)
    piece = x[a:b] * np.hanning(b - a) ** 0.25
    gap = np.zeros(int(0.1 * SR))
    return np.concatenate([x[:a]] + [piece, gap] * times + [x[a:]])


def edit_hold(x, seconds=0.9):
    """Loops a few pitch periods at the middle of a voiced nucleus, with natural wobble."""
    u = mid_unit(x)
    if u is None:
        return None
    c = u["peak"] * A.HOP + A.WIN // 2
    seg = x[c - 400: c + 400]
    f0, nc = A.pitch_track(seg, np.ones(1 + (seg.size - A.WIN) // A.HOP, dtype=bool))
    p = np.median(f0[f0 > 0]) if (f0 > 0).any() else 0
    if not p:
        return None
    period = int(round(SR / p))
    cycle = x[c: c + period]
    n = int(seconds * SR / period)
    gains = 1 + 0.06 * np.sin(np.arange(n) * 0.09) + 0.03 * rng.normal(0, 1, n)
    held = np.concatenate([cycle * g for g in gains])
    return np.concatenate((x[:c], held, x[c + period:]))


def edit_block(x, seconds=1.2):
    u = mid_unit(x)
    if u is None:
        return None
    a = u["start"] * A.HOP
    return np.concatenate((x[:a], np.zeros(int(seconds * SR)), x[a:]))


def edit_spike(x, db=12):
    u = mid_unit(x)
    if u is None:
        return None
    y = x.copy()
    a, b = u["start"] * A.HOP, u["end"] * A.HOP + A.WIN
    gain = np.ones(y.size)
    gain[a:b] = 10 ** (db / 20)
    return y * np.convolve(gain, np.ones(160) / 160, "same")


def edit_trail(x, db=24):
    y = x.copy()
    n = int(0.55 * SR)
    y[-n:] *= 10 ** (np.linspace(0, -db, n) / 20)
    return y


def edit_gentle(x):
    """Fades the voice in over 220 ms and keeps only the fundamental region at first."""
    n = int(0.25 * SR)
    spec = np.fft.rfft(x)
    freqs = np.fft.rfftfreq(x.size, 1 / SR)
    low = np.fft.irfft(spec * (freqs < 260), x.size)
    t = np.clip(np.arange(x.size) / n, 0, 1)
    mix = (1 - t) * low + t * x
    return mix * np.clip(np.arange(x.size) / (0.22 * SR), 0, 1)


def edit_hard(x):
    """Removes the natural rise so the voice arrives at full level."""
    env = np.abs(x[: int(0.3 * SR)])
    start = int(np.argmax(env >= 0.5 * env.max()))
    out = x[start:].copy()
    out[:16] *= np.linspace(0, 1, 16)
    return out


edits = {
    "fluent": lambda x: x, "repeat": edit_repeat, "hold": edit_hold, "block": edit_block,
    "spike": edit_spike, "trail": edit_trail, "gentle": edit_gentle, "hard": edit_hard,
}
out = {}
for name, fn in edits.items():
    out[name] = []
    for fname, x in lines.items():
        vowel = fname[-6:-4] in VOWEL_LINES
        if name in ("gentle", "hard") and not vowel:
            continue
        y = fn(x)
        if y is None:
            continue
        r = A.analyze(room(y))
        r["file"] = fname
        r["vowel"] = vowel
        out[name].append(r)
    print(name, len(out[name]), flush=True)
json.dump(out, open(here + "/corpus-results.json", "w"))
