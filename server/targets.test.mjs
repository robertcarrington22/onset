import test from "node:test";
import assert from "node:assert/strict";
import { profileSnapshot, updateProfile } from "./profile.mjs";
import { ERROR_NAMES, LIMITS, joinAcoustic, judgeAcoustics, judgeOnset, mergeEvents, spokenFindings, withSound } from "./targets.mjs";

const quality = { ok: true, reason: null, snr_db: 40, clipped: 0, speech_s: 3 };
const voiced = (over = {}) => ({ t: 0.5, kind: "voiced", rise_ms: 70, early_db: 5, h2h1_db: -9, h2h1_shift_db: 3, contact_db: null, periodicity: 0.9, ...over });
const hard = voiced({ rise_ms: 18, early_db: 0.2, h2h1_db: -4, h2h1_shift_db: -2 });
const gentle = voiced({ rise_ms: 180, early_db: 12, h2h1_db: -15, h2h1_shift_db: 9 });
const contour = (over = {}) => ({ nuclei: 6, range_db: 3, spikes: [], final_drop_db: 1, final_fade_db: 1, syllable_ms: 220, ...over });
const phrase = (over = {}) => ({ start: 0.5, end: 2.5, voiced_share: 0.8, onset: voiced(), offset: { t: 2.5, fall_ms: 120 }, contour: contour(), breaks: [], pitch_breaks: [], ...over });
const acoustic = (over = {}) => ({ quality, phrases: [phrase()], gaps: [], repetitions: [], held: [], ...over });

const word = (index, text, start, end, over = {}) => ({ index, raw: text, word: text.toLowerCase().replace(/[^a-z]/g, ""), start, end, gap: 0, phraseInitial: index === 0, sound: text[0].toLowerCase(), cls: "other", syllables: 1, ...over });
const words = [word(0, "Apple", 0.5, 1.0, { syllables: 2 }), word(1, "pie", 1.1, 1.5), word(2, "tastes", 1.6, 2.0), word(3, "good", 2.1, 2.5)];
const analysis = { events: [], wordInfo: words, summary: { words: 4, events: 0, byType: {}, eventsPer100Words: 0 } };

test("a hard onset needs the rise and the harmonics to agree", () => {
  assert.equal(judgeOnset(hard).verdict, "hard");
  assert.equal(judgeOnset(hard).confidence, 0.7);
  // Fast rise but the harmonics arrive late: eased in, so not called with confidence.
  assert.notEqual(judgeOnset({ ...hard, h2h1_shift_db: 9 }).verdict, "hard");
  // Loudness alone never decides it.
  assert.equal(judgeOnset(voiced({ h2h1_db: 0 })).verdict, "between");
});

test("a gentle onset is called on a slow rise", () => {
  assert.equal(judgeOnset(gentle).verdict, "gentle");
  assert.equal(judgeOnset(gentle).confidence, 0.75);
});

test("a recording that opens mid-word has no onset to judge", () => {
  assert.equal(judgeOnset(null).verdict, "unknown");
  const j = judgeAcoustics(acoustic({ phrases: [phrase({ onset: null })] }), words);
  assert.equal(j.onsets.checked, 0);
  assert.equal(j.errors.length, 0);
});

test("a pressed consonant is called only above what fluent speech reaches", () => {
  const burst = (contact_db) => ({ kind: "burst", rise_ms: 5, early_db: 0, h2h1_db: null, h2h1_shift_db: null, contact_db });
  assert.equal(judgeOnset(burst(LIMITS.contact.pressedDb + 1)).verdict, "pressed");
  assert.equal(judgeOnset(burst(-1)).verdict, "unknown");
});

test("no audio means no target findings and no invented praise", () => {
  const j = judgeAcoustics(null, words);
  assert.equal(j.skipped, "no_audio");
  assert.equal(spokenFindings([], j), "Nothing to point out on that one.");
});

test("a poor recording keeps stutter shapes but drops target errors", () => {
  const j = judgeAcoustics(
    acoustic({
      quality: { ...quality, ok: false, reason: "noisy" },
      phrases: [phrase({ onset: hard })],
      held: [{ start: 1.2, end: 2.2, duration: 1, voiced: true, final: false }],
    }),
    words,
  );
  assert.equal(j.skipped, "noisy");
  assert.equal(j.errors.length, 0);
  assert.equal(j.events[0].type, "prolongation");
  assert.match(spokenFindings([], j), /noisy/);
});

test("stretching on purpose is not a prolongation", () => {
  const held = [{ start: 1.2, end: 2.2, duration: 1, voiced: true, final: false }];
  assert.equal(judgeAcoustics(acoustic({ held }), words).events.length, 1);
  assert.equal(judgeAcoustics(acoustic({ held }), words, { stretching: true }).events.length, 0);
});

test("a short lengthening at a phrase end is ordinary", () => {
  const held = [{ start: 2.0, end: 2.6, duration: 0.6, voiced: true, final: true }];
  assert.equal(judgeAcoustics(acoustic({ held }), words).events.length, 0);
});

test("a long silence mid-sentence is a probable block; after a sentence it is not", () => {
  const gaps = [{ start: 1.0, end: 2.0, duration: 1, audible: false }];
  const two = [phrase({ end: 1.0 }), phrase({ start: 2.0 })];
  const j = judgeAcoustics(acoustic({ gaps, phrases: two }), words);
  assert.equal(j.events[0].type, "block");
  const sentence = words.map((w) => (w.index === 1 ? { ...w, raw: "pie." } : w));
  assert.equal(judgeAcoustics(acoustic({ gaps, phrases: two }), sentence).events.length, 0);
});

test("a short pause is left alone", () => {
  const gaps = [{ start: 1.0, end: 1.3, duration: 0.3, audible: false }];
  assert.equal(judgeAcoustics(acoustic({ gaps, phrases: [phrase(), phrase()] }), words).events.length, 0);
});

test("loudness findings use their limits", () => {
  const spiky = contour({ spikes: [{ t: 1.3, over_db: LIMITS.amplitude.spikeDb + 1 }] });
  const j = judgeAcoustics(acoustic({ phrases: [phrase({ contour: spiky })] }), words);
  assert.equal(j.errors[0].type, "loudness_spike");
  assert.equal(j.errors[0].word, "pie");
  const mild = contour({ spikes: [{ t: 1.3, over_db: LIMITS.amplitude.spikeDb - 1 }] });
  assert.equal(judgeAcoustics(acoustic({ phrases: [phrase({ contour: mild })] }), words).errors.length, 0);
});

test("one weak last syllable is ordinary; a fade across two is trailing off", () => {
  const weakLast = contour({ final_drop_db: 15, final_fade_db: 6 });
  assert.equal(judgeAcoustics(acoustic({ phrases: [phrase({ contour: weakLast })] }), words).errors.length, 0);
  const fade = contour({ final_drop_db: 15, final_fade_db: LIMITS.amplitude.trailDb + 1 });
  assert.equal(judgeAcoustics(acoustic({ phrases: [phrase({ contour: fade })] }), words).errors[0].type, "trail_off");
});

test("short voiced gaps are stop closures, not voicing breaks", () => {
  const breaks = (duration) => [phrase({ breaks: [{ t: 1.2, duration }] })];
  assert.equal(judgeAcoustics(acoustic({ phrases: breaks(0.24) }), words).errors.length, 0);
  assert.equal(judgeAcoustics(acoustic({ phrases: breaks(0.3) }), words).errors[0].type, "voicing_break");
});

test("pitch jumps are measured but never judged", () => {
  const p = phrase({ pitch_breaks: [{ t: 1.2, semitones: 8 }] });
  assert.equal(judgeAcoustics(acoustic({ phrases: [p] }), words).errors.length, 0);
  assert.equal("pitch_break" in ERROR_NAMES, false);
});

test("similar neighbouring syllables that the words account for are not a repetition", () => {
  // Three units across two different words: ordinary speech, however alike they sound.
  const repetitions = [{ start: 1.1, end: 1.5, times: 3, unit_ms: 120, similarity: 0.85 }];
  const wide = [word(0, "Whether", 0.5, 1.1, { syllables: 2 }), word(1, "the", 1.1, 1.3), word(2, "pie", 1.3, 1.7)];
  assert.equal(judgeAcoustics(acoustic({ repetitions }), wide).events.length, 0);
});

test("more sound units than the word has syllables is a repetition, even when the words hide it", () => {
  // Whisper heard "ball" and stretched it across three tries at the first sound.
  const repetitions = [{ start: 1.0, end: 1.6, times: 4, unit_ms: 110, similarity: 0.8 }];
  const hidden = [word(0, "The", 0.6, 0.8), word(1, "ball", 0.9, 2.0)];
  const j = judgeAcoustics(acoustic({ repetitions }), hidden);
  assert.equal(j.events.length, 1);
  assert.equal(j.events[0].type, "sound_repetition");
  assert.equal(j.events[0].word, "ball");
});

test("nothing is called a repetition without words to check it against", () => {
  const repetitions = [{ start: 1.0, end: 1.6, times: 4, unit_ms: 110, similarity: 0.8 }];
  assert.equal(judgeAcoustics(acoustic({ repetitions }), []).events.length, 0);
});

test("the spoken line names the word and the sensation, never a number", () => {
  const events = [{ type: "block", word: "pie", confidence: 0.8 }];
  const j = judgeAcoustics(acoustic({ phrases: [phrase({ onset: hard })] }), words);
  const line = spokenFindings(events, j);
  assert.match(line, /block before "pie"/);
  assert.match(line, /You started "apple" without easing in/);
  assert.doesNotMatch(line, /\d|ms\b|dB|percent|score/);
});

test("at most one moment and one error are spoken", () => {
  const events = [
    { type: "block", word: "pie", confidence: 0.8 },
    { type: "block", word: "tastes", confidence: 0.7 },
  ];
  const spiky = contour({ spikes: [{ t: 1.3, over_db: 12 }, { t: 2, over_db: 12 }] });
  const j = judgeAcoustics(acoustic({ phrases: [phrase({ onset: hard, contour: spiky })] }), words);
  assert.equal(spokenFindings(events, j).split(/(?<=\.) /).filter((s) => /\.$/.test(s) && !/^Try/.test(s)).length, 2);
});

test("low confidence goes in the record but is not said aloud", () => {
  const j = { errors: [{ type: "cut_off", word: "good", confidence: 0.5 }], onsets: { gentle: 0, hard: 0, between: 0, checked: 0 }, skipped: null };
  assert.equal(spokenFindings([], j), "Nothing to point out on that one.");
});

test("gentle onsets get said back when nothing else was caught", () => {
  const j = judgeAcoustics(acoustic({ phrases: [phrase({ onset: gentle })] }), words);
  assert.match(spokenFindings([], j), /gentle/);
});

test("the same moment found twice is one event, more sure of itself", () => {
  const fromWords = [{ type: "block", index: 2, start: 1.5, end: 1.6, confidence: 0.6 }];
  const fromSound = [{ type: "block", index: 2, start: 1.0, end: 1.6, confidence: 0.6, audible: true }];
  const merged = mergeEvents(fromWords, fromSound);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].confirmedBySound, true);
  assert.equal(merged[0].audible, true);
  assert.ok(Math.abs(merged[0].confidence - 0.7) < 1e-9);
});

test("a turn in pieces moves onto one clock", () => {
  const joined = joinAcoustic([
    { acoustic: acoustic(), shift: 0 },
    { acoustic: acoustic(), shift: 10 },
  ]);
  assert.equal(joined.phrases.length, 2);
  assert.equal(joined.phrases[1].start, 10.5);
  assert.equal(joined.phrases[1].onset.t, 10.5);
  // The join itself is padded with an empty gap, so it can never read as a block.
  assert.equal(joined.gaps.length, 1);
  assert.equal(joined.gaps[0].duration, 0);
  assert.equal(joinAcoustic([]), null);
  assert.equal(joinAcoustic(undefined), null);
});

test("withSound folds findings into the summary and works with no audio", () => {
  const held = [{ start: 1.2, end: 2.2, duration: 1, voiced: true, final: false }];
  const a = withSound(analysis, acoustic({ held, phrases: [phrase({ onset: hard })] }));
  assert.equal(a.summary.events, 1);
  assert.equal(a.summary.byType.prolongation, 1);
  assert.equal(a.targets.errors[0].type, "hard_onset");
  assert.deepEqual(a.targets.opened, [{ sound: "a", cls: "other", verdict: "hard" }]);
  assert.match(a.targets.say, /held the start of "pie"/);
  const none = withSound(analysis, null);
  assert.equal(none.targets.skipped, "no_audio");
  assert.equal(none.summary.events, 0);
});

test("the profile learns target errors, including on a profile saved before they existed", () => {
  const old = { version: 1, turns: 0, updatedAt: null, bySound: {}, byClass: {}, byType: {}, byPosition: { "phrase-initial": { exposures: 0, events: 0 }, mid: { exposures: 0, events: 0 } }, emaEventsPer100: null, recent: [] };
  assert.deepEqual(profileSnapshot(old).targets, []);
  const turn = withSound(analysis, acoustic({ phrases: [phrase({ onset: hard })] }));
  let p = old;
  for (let i = 0; i < 6; i++) p = updateProfile(p, turn);
  const snap = profileSnapshot(p);
  assert.equal(snap.targets[0].key, "hard_onset");
  assert.equal(snap.hardOnsetSounds[0].key, "a");
});

test("a recording too poor to judge teaches the profile nothing about targets", () => {
  const poor = withSound(analysis, acoustic({ quality: { ...quality, ok: false, reason: "noisy" }, phrases: [phrase({ onset: hard })] }));
  const p = updateProfile({ version: 1, turns: 0, updatedAt: null, bySound: {}, byClass: {}, byType: {}, byPosition: { "phrase-initial": { exposures: 0, events: 0 }, mid: { exposures: 0, events: 0 } }, emaEventsPer100: null, recent: [] }, poor);
  assert.deepEqual(p.byTarget, {});
});

test("a word that only looks held needs the sound to agree", () => {
  const timed = [{ type: "prolongation", index: 1, word: "had", start: 1, end: 2.3, confidence: 0.7 }];
  assert.equal(mergeEvents(timed, [], { heard: true }).length, 0);
  assert.equal(mergeEvents(timed, []).length, 1);
  const agreed = [{ type: "prolongation", index: 1, word: "had", start: 1.1, end: 2, source: "sound", confidence: 0.75 }];
  const merged = mergeEvents(timed, agreed, { heard: true });
  assert.equal(merged.length, 1);
  assert.equal(merged[0].confirmedBySound, true);
  const pause = [{ type: "block", index: 1, word: "had", start: 2, end: 2.3, gap: 0.9, confidence: 0.55 }];
  assert.equal(mergeEvents(pause, [], { heard: true }).length, 0);
});

test("pauses between repeats are part of the repeat, not blocks", () => {
  const rep = [{ type: "word_repetition", index: 2, word: "i", times: 3, start: 3, end: 3.5, confidence: 0.9 }];
  const gap = (index, start) => ({ type: "block", index, word: "x", start, end: start + 1, source: "sound", confidence: 0.6 });
  const merged = mergeEvents(rep, [gap(1, 1), gap(2, 2), gap(3, 4)]);
  assert.deepEqual(merged.map((e) => `${e.type}:${e.index}`), ["word_repetition:2", "block:3"]);
});

test("a fade into a block mid-sentence is not trailing off", () => {
  const fading = phrase({ start: 0, end: 2, contour: { nuclei: 5, spikes: [], final_fade_db: 12 } });
  const midway = [{ index: 0, raw: "order", word: "order", start: 0, end: 1 }, { index: 1, raw: "a", word: "a", start: 1, end: 2 }, { index: 2, raw: "coffee", word: "coffee", start: 5, end: 6 }];
  const atEnd = midway.map((w, i) => (i === 1 ? { ...w, raw: "a." } : w));
  const trails = (w) => judgeAcoustics(acoustic({ phrases: [fading] }), w).errors.filter((e) => e.type === "trail_off").length;
  assert.equal(trails(midway), 0);
  assert.equal(trails(atEnd), 1);
});

// Dec 2026 sensitivity pass.
test("a hard start after a short silence inside a phrase is called", () => {
  const p = phrase({ restarts: [{ ...hard, t: 1.6 }] });
  const j = judgeAcoustics(acoustic({ phrases: [p] }), words);
  const e = j.errors.find((x) => x.type === "hard_onset");
  assert.ok(e);
  assert.equal(e.word, "tastes");
  assert.equal(e.measure.restart, true);
  assert.equal(j.onsets.checked, 1); // the gentle count stays about phrase starts
});

test("a fast start the harmonics don't confirm counts, but isn't called out", () => {
  const unsure = voiced({ rise_ms: 18, early_db: 0.2, h2h1_db: -9, h2h1_shift_db: 0 });
  const j = judgeAcoustics(acoustic({ phrases: [phrase({ onset: unsure })] }), words);
  assert.equal(j.onsets.hard, 1);
  assert.equal(j.errors.length, 0);
});

test("a short silence with strain in it and a sharp stop and release is a block", () => {
  const left = phrase({ start: 0.5, end: 1.5, offset: { t: 1.5, fall_ms: 20 } });
  const right = phrase({ start: 1.85, end: 2.5, onset: voiced({ t: 1.85, rise_ms: 20 }) });
  const gaps = [{ start: 1.5, end: 1.85, duration: 0.35, audible: true }];
  const w = [word(0, "Apple", 0.5, 1.0, { syllables: 2 }), word(1, "pie", 1.1, 1.5), word(2, "tastes", 1.85, 2.2), word(3, "good", 2.25, 2.5)];
  const j = judgeAcoustics(acoustic({ phrases: [left, right], gaps }), w);
  const b = j.events.find((e) => e.type === "block");
  assert.ok(b);
  assert.equal(b.word, "tastes");
  assert.ok(b.confidence >= LIMITS.speak.minConfidence);
  // The same silence with no strain in it is ordinary phrasing to the mic.
  const quiet = gaps.map((g) => ({ ...g, audible: false }));
  assert.equal(judgeAcoustics(acoustic({ phrases: [left, right], gaps: quiet }), w).events.length, 0);
});

test("a short silence that eases out and in is phrasing, not a block", () => {
  const left = phrase({ start: 0.5, end: 1.5, offset: { t: 1.5, fall_ms: 120 } });
  const right = phrase({ start: 1.85, end: 2.5, onset: voiced({ t: 1.85, rise_ms: 90 }) });
  const gaps = [{ start: 1.5, end: 1.85, duration: 0.35, audible: false }];
  const w = [word(0, "Apple", 0.5, 1.0, { syllables: 2 }), word(1, "pie", 1.1, 1.5), word(2, "tastes", 1.85, 2.2), word(3, "good", 2.25, 2.5)];
  assert.equal(judgeAcoustics(acoustic({ phrases: [left, right], gaps }), w).events.length, 0);
});

test("a short silence after a comma is never a block", () => {
  const left = phrase({ start: 0.5, end: 1.5, offset: { t: 1.5, fall_ms: 20 } });
  const right = phrase({ start: 1.85, end: 2.5, onset: voiced({ t: 1.85, rise_ms: 20 }) });
  const gaps = [{ start: 1.5, end: 1.85, duration: 0.35, audible: false }];
  const w = [word(0, "Apple", 0.5, 1.0, { syllables: 2 }), word(1, "pie,", 1.1, 1.5), word(2, "tastes", 1.85, 2.2), word(3, "good", 2.25, 2.5)];
  assert.equal(judgeAcoustics(acoustic({ phrases: [left, right], gaps }), w).events.length, 0);
});

test("a sound heard twice is ordinary speech", () => {
  const repetitions = [{ start: 1.6, end: 2.0, times: 2, unit_ms: 110, similarity: 0.85 }];
  const one = [word(0, "Apple", 0.5, 1.0, { syllables: 2 }), word(1, "pie", 1.1, 1.5), word(2, "tastes", 1.6, 2.6), word(3, "good", 2.65, 2.9)];
  assert.equal(judgeAcoustics(acoustic({ repetitions }), one).events.length, 0);
});

test("a fast phrase is called rushed", () => {
  const fast = phrase({ contour: contour({ syllable_ms: 130 }) });
  const out = withSound(analysis, acoustic({ phrases: [fast] }));
  const e = out.targets.errors.find((x) => x.type === "rushed");
  assert.ok(e);
  assert.equal(out.targets.pace.sps, 7.7);
});

test("an ordinary pace is not rushed", () => {
  const out = withSound(analysis, acoustic());
  assert.equal(out.targets.errors.filter((x) => x.type === "rushed").length, 0);
  assert.equal(out.targets.pace.sps, 4.5);
});

test("speeding up right after a stuck moment is rushing out of it", () => {
  const a = phrase({ start: 0.5, end: 1.5, contour: contour({ syllable_ms: 250 }) });
  const b = phrase({ start: 2.2, end: 3.2, contour: contour({ syllable_ms: 170 }) });
  const c = phrase({ start: 3.6, end: 4.6, contour: contour({ syllable_ms: 250 }) });
  const heard = { ...analysis, events: [{ type: "block", index: 2, word: "tastes", start: 1.5, end: 2.2, confidence: 0.8, source: "sound" }] };
  const out = withSound(heard, acoustic({ phrases: [a, b, c], gaps: [{ start: 1.5, end: 2.2, duration: 0.7, audible: true }, { start: 3.2, end: 3.6, duration: 0.4, audible: false }] }));
  const e = out.targets.errors.find((x) => x.type === "rushed");
  assert.ok(e);
  assert.equal(e.measure.after_stuck, true);
  assert.ok(e.confidence >= LIMITS.speak.minConfidence);
});

test("stretching on purpose is never called rushed or slow", () => {
  const fast = phrase({ contour: contour({ syllable_ms: 130 }) });
  const out = withSound(analysis, acoustic({ phrases: [fast] }), { stretching: true });
  assert.equal(out.targets.errors.filter((x) => x.type === "rushed").length, 0);
});

test("restarts move with their piece when a turn is joined", () => {
  const p = phrase({ restarts: [{ ...hard, t: 0.4 }] });
  const out = joinAcoustic([{ acoustic: acoustic({ phrases: [p] }), shift: 0 }, { acoustic: acoustic({ phrases: [p] }), shift: 5 }]);
  assert.equal(out.phrases[1].restarts[0].t, 5.4);
});
