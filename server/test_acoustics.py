"""Known-answer tests: signals built so the right measurement is not in doubt."""

import unittest

import numpy as np

from acoustics import SR, analyze


def voice(seconds, f0=120.0, spectrum=None, seed=0):
    """A vowel-like harmonic stack with a little natural pitch wander."""
    n = int(seconds * SR)
    t = np.arange(n) / SR
    wander = 1 + 0.01 * np.sin(2 * np.pi * 4.3 * t + seed)
    phase = 2 * np.pi * np.cumsum(f0 * wander) / SR
    out = np.zeros(n)
    for k in range(1, 30):
        if k * f0 > 7000:
            break
        gain = spectrum(k * f0) if spectrum else vowel_shape(k * f0)
        out += gain * np.sin(k * phase + seed * k)
    return out / np.max(np.abs(out))


def vowel_shape(hz, formants=((700, 110), (1200, 130), (2600, 180))):
    return 0.03 + sum(np.exp(-((hz - f) ** 2) / (2 * bw**2)) for f, bw in formants) / (1 + hz / 800)


def other_vowel(hz):
    return vowel_shape(hz, ((300, 80), (2300, 150), (3000, 200)))


def noise(seconds, level=1.0, seed=1):
    return level * np.random.default_rng(seed).normal(0, 1, int(seconds * SR))


def silence(seconds):
    return np.zeros(int(seconds * SR))


def ramp(signal, attack_s, release_s=0.06):
    env = np.ones(signal.size)
    a = max(1, int(attack_s * SR))
    r = max(1, int(release_s * SR))
    env[:a] = np.linspace(0, 1, a)
    env[-r:] *= np.linspace(1, 0, r)
    return signal * env


def room(signal, db=-65):
    return signal * 0.3 + 10 ** (db / 20) * np.random.default_rng(7).normal(0, 1, signal.size)


def gentle_vowel(seconds=1.0, attack=0.22):
    """Starts as nearly the fundamental alone; the harmonics arrive over 200 ms."""
    plain = voice(seconds)
    pure = voice(seconds, spectrum=lambda hz: 1.0 if hz < 200 else 0.0)
    blend = np.clip(np.arange(plain.size) / (0.2 * SR), 0, 1)
    return ramp((1 - blend) * pure * 0.5 + blend * plain, attack)


def first(result):
    return result["phrases"][0]


class Quality(unittest.TestCase):
    def test_silence_is_no_signal_and_never_crashes(self):
        result = analyze(silence(2))
        self.assertEqual(result["quality"]["reason"], "no_signal")
        self.assertEqual(result["phrases"], [])

    def test_noise_only_is_not_trusted(self):
        result = analyze(noise(3, 0.02))
        self.assertFalse(result["quality"]["ok"])

    def test_clipping_is_caught(self):
        clipped = np.clip(voice(2) * 4, -1, 1)
        signal = np.concatenate((silence(0.5), clipped, silence(0.5)))
        self.assertEqual(analyze(room(signal) / 0.3)["quality"]["reason"], "clipped")

    def test_clean_voice_passes(self):
        signal = np.concatenate((silence(0.5), ramp(voice(1.5), 0.05), silence(0.5)))
        self.assertTrue(analyze(room(signal))["quality"]["ok"])


class Onsets(unittest.TestCase):
    def phrase(self, vowel):
        return first(analyze(room(np.concatenate((silence(0.6), vowel, silence(0.6))))))["onset"]

    def test_abrupt_start_is_fast_and_harmonic_from_the_first_cycle(self):
        onset = self.phrase(ramp(voice(1.0), 0.004))
        self.assertEqual(onset["kind"], "voiced")
        self.assertLess(onset["rise_ms"], 45)
        self.assertLess(onset["early_db"], 3)
        self.assertLess(abs(onset["h2h1_shift_db"]), 6)

    def test_gentle_start_is_slow_and_fundamental_first(self):
        onset = self.phrase(gentle_vowel())
        self.assertGreater(onset["rise_ms"], 110)
        self.assertGreater(onset["early_db"], 6)
        self.assertGreater(onset["h2h1_shift_db"], 8)

    def test_quiet_mic_changes_nothing(self):
        near = self.phrase(ramp(voice(1.0), 0.004))
        far = self.phrase(ramp(voice(1.0), 0.004) * 0.1)
        self.assertLess(abs(near["rise_ms"] - far["rise_ms"]), 20)

    def test_burst_is_told_from_voicing(self):
        burst = ramp(noise(0.02, 0.5), 0.001, 0.005)
        word = np.concatenate((burst, silence(0.01), ramp(voice(0.8), 0.02)))
        onset = self.phrase(word)
        self.assertEqual(onset["kind"], "burst")
        self.assertIsNotNone(onset["contact_db"])

    def test_fricative_is_told_from_voicing(self):
        hiss = ramp(noise(0.18, 0.12), 0.02, 0.02)
        onset = self.phrase(np.concatenate((hiss, ramp(voice(0.8), 0.02))))
        self.assertEqual(onset["kind"], "frication")


class Amplitude(unittest.TestCase):
    def syllables(self, gains):
        parts = []
        for k, g in enumerate(gains):
            parts += [ramp(voice(0.2, seed=k), 0.03, 0.04) * g, silence(0.07)]
        return np.concatenate([silence(0.6)] + parts + [silence(0.6)])

    def test_steady_syllables_have_no_spike(self):
        contour = first(analyze(room(self.syllables([0.5] * 7))))["contour"]
        self.assertEqual(contour["spikes"], [])
        self.assertGreaterEqual(contour["nuclei"], 6)

    def test_one_loud_syllable_is_a_spike(self):
        contour = first(analyze(room(self.syllables([0.25, 0.25, 0.25, 0.9, 0.25, 0.25, 0.25]))))["contour"]
        self.assertEqual(len(contour["spikes"]), 1)
        self.assertGreater(contour["spikes"][0]["over_db"], 8)

    def test_fading_end_is_measured(self):
        contour = first(analyze(room(self.syllables([0.6, 0.6, 0.6, 0.6, 0.6, 0.08]))))["contour"]
        self.assertGreater(contour["final_drop_db"], 12)

    def test_abrupt_end_falls_fast(self):
        cut = np.concatenate((silence(0.5), ramp(voice(0.8), 0.05, 0.003), silence(0.6)))
        fade = np.concatenate((silence(0.5), ramp(voice(0.8), 0.05, 0.2), silence(0.6)))
        self.assertLess(first(analyze(room(cut)))["offset"]["fall_ms"], 45)
        self.assertGreater(first(analyze(room(fade)))["offset"]["fall_ms"], 90)


class Phonation(unittest.TestCase):
    def test_a_short_stop_is_a_voicing_break_inside_one_phrase(self):
        a = ramp(voice(0.5), 0.03)
        signal = np.concatenate((silence(0.5), a, silence(0.18), a, silence(0.5)))
        result = analyze(room(signal))
        self.assertEqual(len(result["phrases"]), 1)
        self.assertEqual(len(first(result)["breaks"]), 1)

    def test_a_long_stop_splits_phrases(self):
        a = ramp(voice(0.5), 0.03)
        signal = np.concatenate((silence(0.5), a, silence(1.2), a, silence(0.5)))
        result = analyze(room(signal))
        self.assertEqual(len(result["phrases"]), 2)
        self.assertAlmostEqual(result["gaps"][0]["duration"], 1.2, delta=0.1)

    def test_a_pitch_break_is_found(self):
        n = int(1.0 * SR)
        track = np.where(np.arange(n) < n // 2, 120.0, 165.0)
        phase = 2 * np.pi * np.cumsum(track) / SR
        tone = sum(np.sin(k * phase) / k for k in range(1, 8))
        signal = np.concatenate((silence(0.5), ramp(tone / 2, 0.03), silence(0.5)))
        self.assertTrue(first(analyze(room(signal)))["pitch_breaks"])

    def test_steady_pitch_has_no_break(self):
        signal = np.concatenate((silence(0.5), ramp(voice(1.0), 0.03), silence(0.5)))
        self.assertEqual(first(analyze(room(signal)))["pitch_breaks"], [])


class StutterShapes(unittest.TestCase):
    def test_repeated_units_are_counted(self):
        unit = np.concatenate((ramp(noise(0.03, 0.3, seed=3), 0.002, 0.01), ramp(voice(0.09), 0.01, 0.03)))
        word = np.concatenate((unit, ramp(voice(0.3), 0.01)))
        signal = np.concatenate((silence(0.6), unit, silence(0.12), unit, silence(0.12), unit, silence(0.12), word, silence(0.6)))
        result = analyze(room(signal))
        self.assertEqual(len(result["repetitions"]), 1)
        self.assertGreaterEqual(result["repetitions"][0]["times"], 3)

    def test_different_sounds_are_not_repetitions(self):
        a = ramp(voice(0.14), 0.01, 0.03)
        b = ramp(voice(0.14, spectrum=other_vowel), 0.01, 0.03)
        h = ramp(noise(0.14, 0.2, seed=9), 0.01, 0.03)
        signal = np.concatenate((silence(0.6), a, silence(0.1), h, silence(0.1), b, silence(0.1), h, silence(0.1), a, silence(0.6)))
        self.assertEqual(analyze(room(signal))["repetitions"], [])

    def test_a_held_sound_is_found_with_its_length(self):
        signal = np.concatenate((silence(0.5), ramp(voice(1.4), 0.03), ramp(voice(0.3, spectrum=other_vowel), 0.01), silence(0.5)))
        held = analyze(room(signal))["held"]
        self.assertEqual(len(held), 1)
        self.assertAlmostEqual(held[0]["duration"], 1.4, delta=0.2)
        self.assertTrue(held[0]["voiced"])

    def test_a_held_hiss_is_found_unvoiced(self):
        signal = np.concatenate((silence(0.5), ramp(noise(1.0, 0.1), 0.03), ramp(voice(0.4), 0.02), silence(0.5)))
        held = analyze(room(signal))["held"]
        self.assertEqual(len(held), 1)
        self.assertFalse(held[0]["voiced"])


if __name__ == "__main__":
    unittest.main()
