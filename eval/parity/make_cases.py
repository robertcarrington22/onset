"""Writes what the TypeScript analyzer is held to: audio plus Python's own answers.

Each case in cases/ holds the exact float32 samples, analyze()'s result, and the
frame-level arrays behind it (level, pitch, mel, units), so a difference can be
found before rounding hides it. _tables.json checks numpy's and Python's helpers
one at a time, on inputs picked to be awkward.

    python make_cases.py

Audio is float32 because that's what production hands analyze() (stt_worker.py)
and what the phone has. Python and TypeScript both widen it to float64 from there.

While it runs, this checks two things about the cases themselves:
- round() in acoustics.py only ever sees plain floats. np.float64 has a different
  __round__ (round(np.float64(2.675), 2) is 2.68, round(2.675, 2) is 2.67), so the
  port's rounding is only right if that stays true.
- Which lines of acoustics.py no case reached, printed at the end.
"""

import base64
import dis
import glob
import json
import os
import shutil
import sys
import warnings

sys.dont_write_bytecode = True  # nothing lands in server/__pycache__
here = os.path.dirname(os.path.abspath(__file__))
onset = os.path.join(here, "..", "..")
sys.path.insert(0, os.path.join(onset, "server"))

import numpy as np
from scipy.io import wavfile
from scipy.signal import resample_poly

import acoustics as A
from test_acoustics import SR, gentle_vowel, noise, other_vowel, ramp, room, silence, voice

out_dir = os.path.join(here, "cases")
LONG_S = 60


def join(*parts):
    return np.concatenate(parts)


def tone(seconds, hz, level=0.5):
    return level * np.sin(2 * np.pi * hz * np.arange(int(seconds * SR)) / SR)


def syllables(gains):
    parts = []
    for k, g in enumerate(gains):
        parts += [ramp(voice(0.2, seed=k), 0.03, 0.04) * g, silence(0.07)]
    return join(silence(0.6), *parts, silence(0.6))


def phrase(vowel):
    return room(join(silence(0.6), vowel, silence(0.6)))


def from_test_acoustics():
    """Every signal in test_acoustics.py, built the same way."""
    a = ramp(voice(0.5), 0.03)
    n = int(1.0 * SR)
    track = np.where(np.arange(n) < n // 2, 120.0, 165.0)
    wobble = sum(np.sin(k * 2 * np.pi * np.cumsum(track) / SR) / k for k in range(1, 8))
    burst = ramp(noise(0.02, 0.5), 0.001, 0.005)
    hiss = ramp(noise(0.18, 0.12), 0.02, 0.02)
    unit = join(ramp(noise(0.03, 0.3, seed=3), 0.002, 0.01), ramp(voice(0.09), 0.01, 0.03))
    word = join(unit, ramp(voice(0.3), 0.01))
    b = ramp(voice(0.14), 0.01, 0.03)
    c = ramp(voice(0.14, spectrum=other_vowel), 0.01, 0.03)
    h = ramp(noise(0.14, 0.2, seed=9), 0.01, 0.03)
    return {
        "test_silence": silence(2),
        "test_noise_only": noise(3, 0.02),
        "test_clipping": room(join(silence(0.5), np.clip(voice(2) * 4, -1, 1), silence(0.5))) / 0.3,
        "test_clean_voice": room(join(silence(0.5), ramp(voice(1.5), 0.05), silence(0.5))),
        "test_onset_abrupt": phrase(ramp(voice(1.0), 0.004)),
        "test_onset_gentle": phrase(gentle_vowel()),
        "test_onset_quiet_mic": phrase(ramp(voice(1.0), 0.004) * 0.1),
        "test_onset_burst": phrase(join(burst, silence(0.01), ramp(voice(0.8), 0.02))),
        "test_onset_fricative": phrase(join(hiss, ramp(voice(0.8), 0.02))),
        "test_steady_syllables": room(syllables([0.5] * 7)),
        "test_loud_syllable": room(syllables([0.25, 0.25, 0.25, 0.9, 0.25, 0.25, 0.25])),
        "test_fading_end": room(syllables([0.6, 0.6, 0.6, 0.6, 0.6, 0.08])),
        "test_abrupt_end": room(join(silence(0.5), ramp(voice(0.8), 0.05, 0.003), silence(0.6))),
        "test_faded_end": room(join(silence(0.5), ramp(voice(0.8), 0.05, 0.2), silence(0.6))),
        "test_short_stop": room(join(silence(0.5), a, silence(0.18), a, silence(0.5))),
        "test_long_stop": room(join(silence(0.5), a, silence(1.2), a, silence(0.5))),
        "test_pitch_break": room(join(silence(0.5), ramp(wobble / 2, 0.03), silence(0.5))),
        "test_steady_pitch": room(join(silence(0.5), ramp(voice(1.0), 0.03), silence(0.5))),
        "test_repeated_units": room(join(silence(0.6), unit, silence(0.12), unit, silence(0.12), unit, silence(0.12), word, silence(0.6))),
        "test_different_sounds": room(join(silence(0.6), b, silence(0.1), h, silence(0.1), c, silence(0.1), h, silence(0.1), b, silence(0.6))),
        "test_held_sound": room(join(silence(0.5), ramp(voice(1.4), 0.03), ramp(voice(0.3, spectrum=other_vowel), 0.01), silence(0.5))),
        "test_held_hiss": room(join(silence(0.5), ramp(noise(1.0, 0.1), 0.03), ramp(voice(0.4), 0.02), silence(0.5))),
    }


def edges():
    """Sizes, levels and shapes aimed at each early return and clamp."""
    v = ramp(voice(0.5), 0.03)
    tick = silence(0.5)
    tick[4000] = 3e-5
    biphasic = np.zeros(int(1.5 * SR))
    cycle = np.sin(2 * np.pi * np.arange(260) / 260)
    for at in range(4000, 12000, 1500):
        biphasic[at : at + 260] = 0.4 * cycle
    biphasic = biphasic + 0.002 * np.random.default_rng(11).normal(0, 1, biphasic.size)
    clicks = silence(1.5)
    for at in range(3000, 21000, 3000):  # the autocorrelation is gone by lag 40, leaving rounding noise
        clicks[at : at + 3] = (0.8, -0.5, 0.3)
    balanced = silence(1.0)
    for at in range(2000, 14000, 2500):  # the rounding noise is flat enough that a peak has no bend
        balanced[at : at + 2] = (1, -1)
    spiked = 0.0005 * np.random.default_rng(1).normal(0, 1, int(1.6 * SR))
    spiked[SR // 2 + 1 :] += 0.02 * np.sin(2 * np.pi * 200 * np.arange(SR // 2 + 1, spiked.size) / SR)
    spiked[15847:15853] = 0.9  # just inside the 0.5 s search, so the envelope is still rising where it ends
    decay = tone(1.0, 200) * np.exp(-np.arange(SR) / (0.15 * SR))  # peaks before the search window opens
    plateau = join(1e-4 * noise(0.5), np.full(SR // 2, 0.3), 1e-4 * noise(0.5, seed=2))
    noisy = room(join(silence(0.5), v, silence(0.3), v, silence(0.5)))
    noisy = noisy + 0.05 * np.random.default_rng(4).normal(0, 1, noisy.size)
    return {
        "empty": np.zeros(0),
        "one_sample": np.array([0.5]),
        "win_minus_one": tone(399 / SR, 200),
        "exactly_win": tone(400 / SR, 200),
        "win_plus_one": tone(401 / SR, 200),
        "two_frames": tone(560 / SR, 200),
        "three_frames": tone(720 / SR, 200),
        "just_under_level": silence(1) + 0.99e-5 * np.sin(np.arange(SR)),
        "just_over_level": silence(1) + 1.01e-5 * np.sin(np.arange(SR)),
        "lone_tick_below_gate": tick,
        "steady_tone": tone(1.0, 150),
        "steady_hop_period_tone": tone(1.0, 100),
        "dc_offset": np.full(SR, 0.2),
        "dc_step": join(np.zeros(SR // 2), np.full(SR // 2, 0.3), np.zeros(SR // 2)),
        "dc_plateau_as_speech": plateau,
        "clicks_in_digital_silence": clicks,
        "balanced_clicks_in_digital_silence": balanced,
        "long_crescendo": room(join(silence(0.5), ramp(tone(1.6, 200), 1.4), silence(0.5))),
        "decay_from_clip_start": room(join(silence(0.05), decay, silence(0.5))),
        "spike_at_end_of_search": spiked,
        "full_scale_square": 0.999 * np.sign(tone(1.0, 120) + 1e-9),
        "over_full_scale": 3 * ramp(voice(1.0), 0.03),
        "digital_silence_around_voice": join(silence(0.5), v, silence(0.5)),
        "negative_autocorrelation": biphasic,
        "too_short_quiet_lead": room(join(silence(0.6), ramp(voice(0.3), 0.03), silence(0.6))),
        "dropped_blip": room(join(silence(0.6), ramp(voice(0.06), 0.005, 0.01), silence(0.8), v, silence(0.6))),
        "noisy_speech": noisy,
    }


def clamps():
    """Speech that touches the ends of the clip."""
    v = ramp(voice(1.0), 0.02)
    cases = {}
    for k in (0, 1, 2, 3, 4, 8, 12, 20):  # MIN_LEAD_FRAMES, and an origin clamped to 0
        cases[f"lead_{k}_frames"] = room(join(silence(k * 0.01), v, silence(0.5)))
    cases["voice_to_the_last_sample"] = room(join(silence(0.5), ramp(voice(1.0), 0.03, 0.001)))
    cases["cut_mid_vowel"] = room(join(silence(0.5), voice(0.8)))
    cases["short_voiced_at_end"] = room(join(silence(1.0), ramp(voice(0.15), 0.02, 0.001)))
    cases["voice_from_first_sample"] = room(join(voice(1.0), silence(0.5)))
    cases["voice_whole_clip"] = room(voice(2.0))
    cases["hiss_then_voice_at_very_end"] = room(join(silence(0.6), ramp(noise(0.3, 0.1, seed=5), 0.01, 0.005), voice(0.03)))
    cases["hiss_to_the_end"] = room(join(silence(0.6), noise(0.5, 0.1, seed=6)))
    return cases


def shapes():
    """Measures on and off: units, pauses, breaks, offsets, pitch."""
    v = ramp(voice(0.5), 0.03)
    cases = {}
    for gap in (0.05, 0.14, 0.15, 0.16, 0.24, 0.25, 0.26, 0.3):
        cases[f"gap_{int(gap * 1000)}ms"] = room(join(silence(0.5), v, silence(gap), v, silence(0.5)))
    loud_gap = join(silence(0.5), v, ramp(noise(0.7, 0.002, seed=8), 0.01), v, silence(0.5))
    cases["audible_gap"] = room(loud_gap)
    cases["one_phrase_three_gaps"] = room(join(silence(0.4), v, silence(0.6), v, silence(0.9), v, silence(0.4), v, silence(0.4)))
    tail = join(silence(0.5), ramp(voice(0.5), 0.03, 0.01))
    for gain in (0.3, 0.5, 0.62, 0.66, 0.69, 0.75):
        cases[f"second_bump_{int(gain * 100)}"] = room(join(tail, silence(0.05), gain * ramp(voice(0.12), 0.01, 0.01), silence(0.5)))
    for second in (0.07, 0.1, 0.13):
        n = int(0.9 * SR)
        track = np.where(np.arange(n) < n // 2, 120.0, 120.0 * 2 ** (second * 100 / 12))
        wave = sum(np.sin(k * 2 * np.pi * np.cumsum(track) / SR) / k for k in range(1, 8))
        cases[f"pitch_step_{int(second * 100)}st"] = room(join(silence(0.5), ramp(wave / 2, 0.03), silence(0.5)))
    n = int(1.2 * SR)
    track = 120 + 60 * (np.arange(n) // 800 % 2)
    wave = sum(np.sin(k * 2 * np.pi * np.cumsum(track) / SR) / k for k in range(1, 8))
    cases["pitch_flutter"] = room(join(silence(0.5), ramp(wave / 2, 0.03), silence(0.5)))
    cases["octave_jump"] = room(join(silence(0.5), ramp(voice(0.5, f0=120), 0.03), voice(0.5, f0=240), silence(0.5)))
    cases["high_voice"] = room(join(silence(0.5), ramp(voice(1.0, f0=390), 0.03), silence(0.5)))
    cases["low_voice"] = room(join(silence(0.5), ramp(voice(1.0, f0=72), 0.03), silence(0.5)))
    cases["held_short_final"] = room(join(silence(0.5), ramp(voice(0.7), 0.03), silence(0.5)))
    cases["held_long_with_level_step"] = room(join(silence(0.5), ramp(voice(0.8), 0.03), 0.2 * voice(0.8), silence(0.5)))
    cases["held_then_change_then_held"] = room(join(silence(0.5), ramp(voice(0.8), 0.03), voice(0.8, spectrum=other_vowel), silence(0.5)))
    cases["unit_too_long_for_repeat"] = room(join(silence(0.6), *[join(ramp(voice(0.5, seed=k), 0.01, 0.03), silence(0.15)) for k in range(4)], silence(0.5)))
    cases["units_far_apart"] = room(join(silence(0.6), *[join(ramp(voice(0.12), 0.01, 0.03), silence(0.7)) for k in range(4)], silence(0.5)))
    cases["unit_then_long_word"] = room(join(silence(0.6), ramp(voice(0.1), 0.01, 0.03), silence(0.12), ramp(voice(0.1), 0.01, 0.03), silence(0.12), ramp(voice(0.6), 0.01), silence(0.5)))
    cases["double_repetition"] = room(join(silence(0.6), *[join(ramp(voice(0.1), 0.01, 0.03), silence(0.12)) for k in range(4)], ramp(voice(0.4, spectrum=other_vowel), 0.01), silence(0.4), *[join(ramp(noise(0.1, 0.2, seed=2), 0.01, 0.03), silence(0.12)) for k in range(4)], ramp(voice(0.4), 0.01), silence(0.5)))
    rng = np.random.default_rng(5)
    for k in range(6):
        parts = [silence(0.4)]
        for _ in range(12):
            d = rng.uniform(0.04, 0.5)
            pick = rng.integers(4)
            piece = voice(d, f0=rng.uniform(80, 300), seed=int(rng.integers(9))) if pick == 0 else voice(d, spectrum=other_vowel) if pick == 1 else noise(d, rng.uniform(0.01, 0.3), seed=int(rng.integers(99))) if pick == 2 else tone(d, rng.uniform(90, 500))
            parts += [ramp(piece, rng.uniform(0.002, d / 2), rng.uniform(0.002, d / 2)) * rng.uniform(0.05, 1), silence(rng.choice([0.0, 0.03, 0.1, 0.2, 0.3, 0.6]))]
        cases[f"random_mix_{k}"] = room(join(*parts, silence(0.4)))
    return cases


def pure(seconds, hz):
    t = np.arange(int(seconds * SR)) / SR
    return sum(np.sin(2 * np.pi * h * t) / (i + 1) for i, h in enumerate(hz)) * 0.4


def jump_at_gate(level_db, tail_s):
    """A pitch jump just before a phrase ends, riding 1 dB or so over the gate."""
    n = int(1.2 * SR)
    at = int(0.8 * SR)
    track = np.where(np.arange(n) < at, 120.0, 120.0 * 2 ** (5 / 12))
    wave = sum(np.sin(k * 2 * np.pi * np.cumsum(track) / SR) / k for k in range(1, 8)) / 2
    gain = np.zeros(n)
    gain[: int(0.4 * SR)] = 1
    gain[int(0.4 * SR) : at + int(tail_s * SR)] = 10 ** (level_db / 20)
    bed = 1e-4 * np.random.default_rng(7).normal(0, 1, SR // 2)
    return join(bed, wave * gain, bed)


def boundaries():
    """One signal for each rule that only a signal built for it can reach.

    Each one was found by breaking a copy of the port at that rule and searching for
    audio that notices. Nothing else here tells these rules from their near misses.
    """
    # Energy above 0 and under 1e-12: a one-ulp ripple on a plateau.
    top = np.float32(0.3)
    plateau = np.full(SR // 2, top)
    plateau[np.arange(plateau.size) % 80 < 40] += np.nextafter(top, np.float32(1)) - top

    # Bit-identical peaks with a shallow dip between, then a second group to show which won.
    n = 16 * 160
    carrier = sum(np.sin(2 * np.pi * k * np.arange(n) / 80) / k for k in (1, 2, 3))
    one = 0.3 * carrier * (1 - 0.35 * np.sin(np.pi * np.arange(n) / n) ** 2)
    hum = 0.002 * carrier[:1600]

    # The later syllable lags the earlier one by the width of the alignment band.
    def syllable(a, b):
        return ramp(join(voice(a, seed=0), voice(b, spectrum=other_vowel, seed=0)), 0.005, 0.02)

    # A strong peak right where the search opens, which is 100 ms when the origin clamps.
    t = np.arange(int(1.2 * SR)) / SR
    opening = np.exp(-(((t - 0.1) / 0.012) ** 2)) + np.exp(-(((t - 0.32) / 0.02) ** 2)) + 0.03 * ((t > 0.04) & (t < 0.7))

    spike = 0.0005 * np.random.default_rng(1).normal(0, 1, int(1.6 * SR))
    spike[SR // 2 + 1 :] += 0.02 * np.sin(2 * np.pi * 200 * np.arange(SR // 2 + 1, spike.size) / SR)
    spike[15864:15870] = 0.9

    # 25 dB falling across a hold, slowly enough that only the level rule can stop it.
    slope = pure(1.6, (200, 400))
    slope *= 10 ** (-25 * np.arange(slope.size) / slope.size / 20)
    bed = 1e-4 * np.random.default_rng(7).normal(0, 1, 6 * SR)
    sloped = join(silence(0.5), ramp(slope, 0.02), ramp(pure(0.4, (530, 970)), 0.01), silence(0.5))

    # A clean hold dipping under the gate, with a long loud sound to pull the average
    # away from it. Without that, the dip breaks the similarity rule first.
    gain = np.full(int(1.6 * SR), 10 ** (-34 / 20))
    gain[: int(0.15 * SR)] = 1
    gain[int(0.85 * SR) : int(0.9 * SR)] *= 10 ** (-3 / 20)

    noisy = 0.05
    return {
        "energy_under_floor": join(1e-4 * noise(0.5), plateau.astype(np.float64), 1e-4 * noise(0.5, seed=2)),
        "tied_level_peaks": join(np.tile(hum, 6), np.tile(one, 3), hum, np.tile(0.6 * one, 2), np.tile(hum, 6)),
        "warped_repeat": room(join(silence(0.6), syllable(0.18, 0.1), silence(0.12), syllable(0.1, 0.18), silence(0.6))),
        "peak_where_search_opens": room(0.5 * np.sin(2 * np.pi * 200 * t) * opening),
        "last_envelope_point": spike[:15871],
        "balance_window_ends_clip": join(silence(0.5), ramp(voice(0.6), 0.02))[:9927],
        "lead_at_burst_limit": room(join(silence(0.5), ramp(noise(0.055, 0.2, seed=1), 0.003, 0.003), ramp(voice(0.6, seed=1), 0.005), silence(0.5))),
        "hold_ends_15_frames_out": room(join(silence(0.5), ramp(voice(0.8), 0.03), ramp(voice(0.0875, spectrum=other_vowel), 0.005, 0.02), silence(0.5))),
        "hold_near_half_voiced": room(join(silence(0.5), ramp(0.3 * voice(1.2, seed=2) + noise(1.2, 0.064, seed=2), 0.03), ramp(voice(0.5, spectrum=other_vowel), 0.01), silence(0.5))),
        "hold_stopped_by_level": sloped + bed[: sloped.size],
        "hold_across_dip": join(bed[: SR // 2], pure(1.6, (200,))[: gain.size] * gain, pure(2.5, (530, 970, 1700)), bed[: SR // 2]),
        "jump_on_last_frame": jump_at_gate(-37.75, 0.014),
        "jump_at_end_of_scan": jump_at_gate(-37.75, 0.02),
        "clipped_and_noisy": join(noise(0.5, noisy), ramp(voice(0.6), 0.03) + noise(0.6, noisy, seed=2), noise(0.2, noisy, seed=3))[: int(1.25 * SR)],
    }


def load_speech():
    """The only real recordings on disk: Kokoro samples, 24 kHz float WAV."""
    voices = {}
    for path in sorted(glob.glob(os.path.join(onset, "data", "voice-samples", "*.wav"))):
        rate, audio = wavfile.read(path)
        assert rate == 24000 and audio.dtype == np.float32
        voices[os.path.basename(path)[3:-4]] = resample_poly(audio.astype(np.float64), 2, 3)
    return voices


def speech_edits(voices):
    cases = {}
    rng = np.random.default_rng(9)
    for k, (name, x) in enumerate(voices.items()):
        db = A.level_db(x)
        _, _, gate = A.gate(db)
        units = A.find_units(db, gate)
        middle = units[len(units) // 2]["start"] * A.HOP
        base = room(join(silence(0.5), x, silence(0.5)))
        cases[f"speech_{name}"] = x
        cases[f"speech_{name}_room"] = base
        chunk = x[middle : middle + int(0.1 * SR)]
        cases[f"speech_{name}_repeat"] = room(join(silence(0.5), x[:middle], chunk, silence(0.09), chunk, silence(0.09), chunk, silence(0.09), x[middle:], silence(0.5)))
        period = x[middle : middle + 200]
        cases[f"speech_{name}_hold"] = room(join(silence(0.5), x[:middle], np.tile(period, 60), x[middle:], silence(0.5)))
        cases[f"speech_{name}_block"] = room(join(silence(0.5), x[:middle], silence(0.9), x[middle:], silence(0.5)))
        cases[f"speech_{name}_clipped"] = np.clip(x * 6, -1, 1)
        cases[f"speech_{name}_quiet"] = x * 0.003
        cases[f"speech_{name}_noisy"] = x + 0.03 * rng.normal(0, 1, x.size)
        cases[f"speech_{name}_mid_cut"] = x[middle:]
        cases[f"speech_{name}_cut_at_end"] = x[: middle + 3000]
    long = [silence(0.4)]
    size = long[0].size
    names = list(voices)
    k = 0
    while size < LONG_S * SR:
        x = voices[names[k % len(names)]]
        gap = silence(float(rng.choice([0.2, 0.35, 0.6, 1.1])))
        long += [x * rng.uniform(0.4, 1.0), gap]
        size += x.size + gap.size
        k += 1
    audio = room(join(*long))[: LONG_S * SR] / 0.3
    cases["speech_60s"] = audio
    cases["speech_60s_no_pauses"] = (room(join(*[voices[n] for n in names * 3]))[: LONG_S * SR] / 0.3)
    return cases


def b64(array, dtype):
    return base64.b64encode(np.asarray(array, dtype=dtype).tobytes()).decode("ascii")


def inside(audio, with_mel):
    """What analyze() built on the way to its answer."""
    x = np.asarray(audio, dtype=np.float64)
    if x.size < A.WIN or np.max(np.abs(x)) < 1e-5:
        return None
    db = A.level_db(x)
    floor, top, speech = A.gate(db)
    arrays = {"floor": floor, "top": top, "db": b64(db, "f8"), "speech": b64(speech, "u1")}
    if not speech.any():
        return arrays
    f0, nccf = A.pitch_track(x, speech)
    arrays.update({"f0": b64(f0, "f8"), "nccf": b64(nccf, "f8"), "units": A.find_units(db, speech)})
    if with_mel:
        arrays["mel"] = b64(A.normalized(A.mel_frames(x), speech), "f8")
    return arrays


def checked_round(value, *digits):
    # acoustics.py finds this before the builtin.
    assert type(value) is float or type(value) is int, f"round() saw {type(value).__name__}"
    round_types.add(type(value).__name__)
    return round(value, *digits)


round_types = set()
A.round = checked_round

source = A.analyze.__code__.co_filename
ran = set()
with open(source, encoding="utf-8") as f:
    choose_lag = next(i for i, line in enumerate(f, 1) if "lag = peaks[np.argmax" in line)
lags = {"checked": 0, "no_peak_reaches_92pct": 0}  # numpy's argmax of all-false picks the first peak


def trace(frame, event, arg):
    if frame.f_code.co_filename != source:
        return None
    if event == "line":
        ran.add(frame.f_lineno)
        if frame.f_lineno == choose_lag:
            found = frame.f_locals
            lags["checked"] += 1
            lags["no_peak_reaches_92pct"] += not np.any(found["c"][found["peaks"]] >= 0.92 * found["best"])
    return trace


def lines_of(code):
    found = {line for _, _, line in code.co_lines() if line}
    for const in code.co_consts:
        if hasattr(const, "co_lines"):
            found |= lines_of(const)
    return found


def tables():
    rng = np.random.default_rng(21)
    awkward = [0.125, 0.375, 0.625, 0.875, 2.5, 3.5, 0.5, 1.5, -0.5, -2.5, 2.675, 1.005, 0.285, 1.0049999999999999, 1.0050000000000001, 0.15, 0.25, 0.35, 0.45, 0.55, 12.34999999999999, 12.35, 12.350000000000001, -0.04, -0.004, 0.0, 1e-9, 0.00005, 0.00015, 0.00025, 123456.75, 99.95, 99.995, -99.95, 0.07, 0.0125, 0.0625, 0.3125, 1.0, 100.0, 1000.5, 1001.5]
    values = awkward + [float(v) for v in rng.uniform(-200, 200, 400)] + [float(round(v, 2)) + 0.005 for v in rng.uniform(-100, 100, 400)] + [k / 8 for k in range(-40, 40)] + [k / 16 for k in range(-40, 40)] + [k * 0.01 for k in range(1, 200)]
    rounded = [[v, n, round(v, n)] for v in values for n in (1, 2, 3, 4)]
    whole = [[v, round(v)] for v in values + [k + 0.5 for k in range(-20, 20)]]
    percentile = []
    for n in (1, 2, 3, 4, 5, 19, 20, 21, 22, 39, 40, 41, 100, 101, 257, 1000, 6000):
        v = np.sort(rng.normal(-40, 25, n))
        percentile.append({"values": b64(v, "f8"), "p5": float(np.percentile(v, 5)), "p95": float(np.percentile(v, 95))})
    medians = []
    for n in (1, 2, 3, 4, 5, 6, 9, 10, 33, 34):
        v = rng.normal(0, 30, n)
        medians.append({"values": b64(v, "f8"), "median": float(np.median(v))})
    spectra = []
    for size, nfft in ((400, 512), (512, 512), (512, 4096), (1, 512), (3, 512)):
        v = rng.normal(0, 0.3, size)
        spectra.append({"values": b64(v, "f8"), "nfft": nfft, "power": b64(np.abs(np.fft.rfft(v, nfft)) ** 2, "f8")})
    correlations = []
    for shape in ("noise", "hann", "tone"):
        v = {"noise": rng.normal(0, 0.3, 640), "hann": np.hanning(640), "tone": np.sin(np.arange(640) * 0.21) * np.hanning(640)}[shape]
        ac = np.fft.irfft(np.abs(np.fft.rfft(v, 1280)) ** 2)[:320]  # as pitch_track calls it
        correlations.append({"shape": shape, "values": b64(v, "f8"), "ac": b64(ac, "f8")})
    return {
        "constants": {k: getattr(A, k) for k in dir(A) if k.isupper()},
        "round": rounded,
        "round_int": whole,
        "percentile": percentile,
        "median": medians,
        "hanning": {str(m): b64(np.hanning(m), "f8") for m in (320, 400, 512, 640)},
        "mel_filters": b64(A.mel_filters(), "f8"),
        "rfft_power": spectra,
        "autocorrelation": correlations,
    }


def write_case(name, signal):
    # Mel is by far the largest array, so only these keep it. The rest still lean
    # on it, through the repetitions and held sounds they're compared on.
    with_mel = name.startswith("test_") or name == "speech_60s" or (name.startswith("speech_") and name.count("_") == 1)
    audio = np.asarray(signal, dtype=np.float32)
    assert np.all(np.isfinite(audio)), name
    expected = analyze_traced(audio)
    case = {"name": name, "seconds": audio.size / SR, "samples": b64(audio, "f4"), "expected": expected, "inside": inside(audio, with_mel)}
    with open(os.path.join(out_dir, name + ".json"), "w", encoding="utf-8") as f:
        json.dump(case, f, allow_nan=False)  # a NaN here should stop the run
    return case


def analyze_traced(audio):
    sys.settrace(trace)
    try:
        return A.analyze(audio)
    finally:
        sys.settrace(None)


def main():
    warnings.simplefilter("error")  # a numpy warning here would be a case the port hasn't thought about
    if os.path.isdir(out_dir):
        shutil.rmtree(out_dir)
    os.makedirs(out_dir)

    groups = [from_test_acoustics(), edges(), clamps(), shapes(), boundaries()]
    voices = load_speech()
    groups.append(speech_edits(voices))
    count = 0
    for group in groups:
        for name, signal in group.items():
            write_case(name, signal)
            count += 1
    with open(os.path.join(out_dir, "_tables.json"), "w", encoding="utf-8") as f:
        json.dump(tables(), f, allow_nan=False)

    with open(source, encoding="utf-8") as f:
        compiled = compile(f.read(), source, "exec")
    executable = set()
    for const in compiled.co_consts:
        if hasattr(const, "co_lines"):
            executable |= lines_of(const) - {const.co_firstlineno}  # "def" runs at import
    missed = sorted(executable - ran)
    with open(source, encoding="utf-8") as f:
        text = f.read().splitlines()
    print(f"{count} cases from {len(voices)} recordings in {out_dir}")
    print(f"round() argument types seen: {sorted(round_types)}")
    print(f"pitch frames: {lags}")
    print(f"acoustics.py lines inside functions: {len(executable)}, reached: {len(executable) - len(missed)}")
    for line in missed:
        print(f"  not reached {line}: {text[line - 1].strip()}")


if __name__ == "__main__":
    main()
