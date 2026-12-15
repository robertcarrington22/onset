import test from "node:test";
import assert from "node:assert/strict";
import { CALIB, FACE, faceDuring, learnFace, personalCutoffs, readFace, withFace } from "./face.mjs";
import { spokenFindings, withSound } from "./targets.mjs";

const KEYS = ["jawOpen", "mouthPressLeft", "mouthPressRight", "mouthRollLower", "mouthRollUpper", "mouthFunnel", "mouthPucker", "eyeSquintLeft", "eyeSquintRight", "browDownLeft", "browDownRight", "noseSneerLeft", "noseSneerRight"];

// 30 rows a second from 0 to `seconds`. `at(t)` returns readings for that moment.
function face(seconds, at, tracked = () => true) {
  const rows = [];
  for (let i = 0; i <= seconds * 30; i++) {
    const t = i / 30;
    const v = { jawOpen: 0.2 + 0.15 * Math.sin(t * 9), mouthFunnel: 0.1 + 0.1 * Math.sin(t * 7), mouthPucker: 0.1, ...at(t) };
    rows.push([t, tracked(t) ? 1 : 0, ...KEYS.map((k) => v[k] ?? 0.05)]);
  }
  return { keys: KEYS, rows };
}

const pressedHold = { jawOpen: 0.02, mouthFunnel: 0.02, mouthPucker: 0.02, mouthPressLeft: 0.6, mouthPressRight: 0.6, eyeSquintLeft: 0.5, eyeSquintRight: 0.5 };
const looseRest = (t) => ({ jawOpen: 0.08 + 0.06 * Math.sin(t * 11), mouthFunnel: 0.05 + 0.05 * Math.sin(t * 13) });

test("a held, pressed face in a silence reads as blocked", () => {
  const track = readFace(face(4, (t) => (t > 1 && t < 2 ? pressedHold : {})));
  const f = faceDuring(track, 1.05, 1.95);
  assert.equal(f.blocked, true);
  assert.equal(f.pressed, true);
  assert.equal(f.tense, true);
});

test("a loose, moving face in a silence reads as a pause", () => {
  const track = readFace(face(4, (t) => (t > 1 && t < 2 ? looseRest(t) : {})));
  const f = faceDuring(track, 1.05, 1.95);
  assert.equal(f.blocked, false);
  assert.equal(f.loose, true);
});

test("no call when the face was out of view", () => {
  const track = readFace(face(4, () => pressedHold, (t) => t < 1 || t > 1.8));
  assert.equal(faceDuring(track, 1.0, 2.0), null);
});

const quality = { ok: true, reason: null, snr_db: 40, clipped: 0, speech_s: 3 };
const voiced = { t: 0, kind: "voiced", rise_ms: 70, early_db: 5, h2h1_db: -9, h2h1_shift_db: 3, contact_db: null, periodicity: 0.9 };
const phrase = (start, end) => ({ start, end, voiced_share: 0.8, onset: { ...voiced, t: start }, offset: { t: end, fall_ms: 120 }, contour: { nuclei: 2, range_db: 3, spikes: [], final_drop_db: 1, final_fade_db: 1, syllable_ms: 220 }, breaks: [], pitch_breaks: [] });
const word = (index, raw, start, end) => ({ index, raw, word: raw.toLowerCase().replace(/[^a-z]/g, ""), start, end, gap: 0, phraseInitial: index === 0 || index === 2, sound: raw[0].toLowerCase(), cls: "other", syllables: 1 });
// "Thanks again. Please sit." with a 1.2 s silence at the sentence break, which
// the sound analysis treats as a pause to think.
const wordInfo = [word(0, "Thanks", 0.5, 0.9), word(1, "again.", 0.95, 1.4), word(2, "Please", 2.6, 3.0), word(3, "sit.", 3.05, 3.4)];
const analysis = { events: [], wordInfo, summary: { words: 4, events: 0, byType: {}, eventsPer100Words: 0 } };
const acoustic = { quality, phrases: [phrase(0.5, 1.4), phrase(2.6, 3.4)], gaps: [{ start: 1.4, end: 2.6, duration: 1.2, audible: false }], repetitions: [], held: [] };

test("the camera finds a block the mic heard as a sentence break", () => {
  const plain = withSound(analysis, acoustic);
  assert.equal(plain.events.filter((e) => e.type === "block").length, 0);

  const cam = face(4, (t) => (t > 1.45 && t < 2.55 ? pressedHold : {}));
  const seen = withSound(analysis, acoustic, { face: cam });
  const block = seen.events.find((e) => e.type === "block");
  assert.ok(block);
  assert.equal(block.word, "please");
  assert.equal(block.source, "face");
  assert.ok(block.confidence >= FACE.seenOnly);
  assert.match(seen.targets.say, /looked like a block before "please"\. Your lips pressed together and held\./);
});

test("a loose face leaves a sentence break alone", () => {
  const cam = face(4, (t) => (t > 1.45 && t < 2.55 ? looseRest(t) : {}));
  const seen = withSound(analysis, acoustic, { face: cam });
  assert.equal(seen.events.filter((e) => e.type === "block").length, 0);
});

test("the face moves a heard block's confidence both ways", () => {
  const heard = [{ type: "block", index: 2, word: "please", start: 1.4, end: 2.6, confidence: 0.6, source: "sound" }];
  const tag = () => ({ index: 2, word: "please" });
  const up = withFace(heard, face(4, (t) => (t > 1.45 && t < 2.55 ? pressedHold : {})), acoustic, tag);
  assert.equal(up[0].confidence, 0.75);
  assert.equal(up[0].seen, true);
  const down = withFace(heard, face(4, (t) => (t > 1.45 && t < 2.55 ? looseRest(t) : {})), acoustic, tag);
  assert.equal(down[0].confidence, 0.5);
  assert.equal(down[0].loose, true);
});

test("without a camera, nothing changes", () => {
  assert.deepEqual(withSound(analysis, acoustic, { face: null }), withSound(analysis, acoustic));
  assert.equal(spokenFindings([], { errors: [], onsets: { gentle: 0, hard: 0 }, skipped: null }), "Nothing to point out on that one.");
});

test("the camera keeps what it saw in every silence, flagged or not", () => {
  const cam = face(4, (t) => (t > 1.45 && t < 2.55 ? looseRest(t) : {}));
  const out = withSound(analysis, acoustic, { face: cam });
  const s = out.faceCheck.stretches.find((x) => x.word === "please");
  assert.ok(s);
  assert.equal(s.flagged, false);
  assert.ok(s.stats.motion > 0);
  assert.equal(typeof s.stats.pressedShare, "number");
});

test("a block the camera saw carries its readings", () => {
  const cam = face(4, (t) => (t > 1.45 && t < 2.55 ? pressedHold : {}));
  const out = withSound(analysis, acoustic, { face: cam });
  const block = out.events.find((e) => e.type === "block");
  assert.ok(block.face.pressedShare >= 0.5);
  assert.ok(block.face.held >= FACE.minHold);
  assert.equal(out.faceCheck.stretches.find((x) => x.word === "please").flagged, true);
});

test("no faceCheck without a camera", () => {
  assert.equal(withSound(analysis, acoustic).faceCheck, undefined);
});

// Someone who presses their lips a little and squints while they think.
const mildHold = { jawOpen: 0.02, mouthFunnel: 0.02, mouthPucker: 0.02, mouthPressLeft: 0.4, mouthPressRight: 0.4, eyeSquintLeft: 0.3, eyeSquintRight: 0.3 };
const during = (look) => face(4, (t) => (t > 1.45 && t < 2.55 ? look : {}));
const learned = (look, turns) => {
  let calib = null;
  for (let i = 0; i < turns; i++) calib = learnFace(calib, withSound(analysis, acoustic, { face: during(look), faceCalib: calib }));
  return calib;
};

test("the camera learns from a pause after a full stop, not the lead-in", () => {
  const calib = learnFace(null, withSound(analysis, acoustic, { face: during(looseRest(2)) }));
  assert.equal(calib.pauses.length, 1);
  assert.equal(calib.blocks.length, 0);
});

test("a block only the camera called is never learned from as a block", () => {
  const calib = learnFace(null, withSound(analysis, acoustic, { face: during(pressedHold) }));
  assert.equal(calib.blocks.length, 0);
});

test("a block the mic heard is learned from", () => {
  const heard = { ...analysis, events: [{ type: "block", index: 2, word: "please", start: 1.4, end: 2.6, confidence: 0.7, source: "sound" }] };
  const calib = learnFace(null, withSound(heard, acoustic, { face: during(pressedHold) }));
  assert.equal(calib.blocks.length, 1);
  assert.equal(calib.pauses.length, 0);
});

test("personal cutoffs wait for enough pauses", () => {
  assert.equal(personalCutoffs(learned(mildHold, CALIB.minPauses - 1)), null);
  const cut = personalCutoffs(learned(mildHold, CALIB.minPauses));
  assert.ok(cut.pressed > 0.4 && cut.tense > 0.25);
});

test("once learned, this person's thinking face is no longer called a block", () => {
  const before = withSound(analysis, acoustic, { face: during(mildHold) });
  assert.equal(before.events.filter((e) => e.type === "block").length, 1);
  const calib = learned(mildHold, CALIB.minPauses);
  const after = withSound(analysis, acoustic, { face: during(mildHold), faceCalib: calib });
  assert.equal(after.events.filter((e) => e.type === "block").length, 0);
  assert.equal(after.faceCheck.calibrated, true);
});

test("once learned, a block well outside their pauses is said plainly", () => {
  const calib = learned(mildHold, CALIB.minPauses);
  const out = withSound(analysis, acoustic, { face: during(pressedHold), faceCalib: calib });
  const block = out.events.find((e) => e.type === "block");
  assert.equal(block.sure, true);
  assert.ok(block.confidence >= FACE.sure);
  assert.match(out.targets.say, /^A block before "please"\. Your lips pressed together and held\./);
});

// What blocks look like beyond pressed lips. Keys from newer builds of the app.
const KEYS2 = [...KEYS, "eyeBlinkLeft", "eyeBlinkRight", "cheekSquintLeft", "cheekSquintRight", "mouthStretchLeft", "mouthStretchRight", "headYaw", "headPitch"];
function face2(seconds, at, tracked = () => true, fps = 60) {
  const rows = [];
  for (let i = 0; i <= seconds * fps; i++) {
    const t = i / fps;
    const v = { jawOpen: 0.2 + 0.15 * Math.sin(t * 9), mouthFunnel: 0.1 + 0.1 * Math.sin(t * 7), mouthPucker: 0.1, headYaw: 0, headPitch: 0, ...at(t) };
    rows.push([t, tracked(t) ? 1 : 0, ...KEYS2.map((k) => v[k] ?? 0.05)]);
  }
  return { keys: KEYS2, rows };
}
const still = { jawOpen: 0.03, mouthFunnel: 0.03, mouthPucker: 0.03 };

test("eyes shut and held through a silence reads as blocked", () => {
  const track = readFace(face2(4, (t) => (t > 1 && t < 2 ? { ...still, eyeBlinkLeft: 0.9, eyeBlinkRight: 0.9 } : {})));
  const f = faceDuring(track, 1.05, 1.95);
  assert.equal(f.blocked, true);
  assert.equal(f.eyes, true);
});

test("a blink is not a block", () => {
  const track = readFace(face2(4, (t) => (t > 1 && t < 2 ? { ...looseRest(t), ...(t > 1.4 && t < 1.55 ? { eyeBlinkLeft: 0.9, eyeBlinkRight: 0.9 } : {}) } : {})));
  const f = faceDuring(track, 1.05, 1.95);
  assert.equal(f.blocked, false);
});

test("pressed lips that shake still read as blocked", () => {
  // A 9 Hz shake in the jaw and lips on top of a pressed posture.
  const shaking = (t) => ({ ...pressedHold, jawOpen: 0.05 + 0.04 * Math.sin(2 * Math.PI * 9 * t), mouthPressLeft: 0.6 + 0.08 * Math.sin(2 * Math.PI * 9 * t), mouthPressRight: 0.6 + 0.08 * Math.sin(2 * Math.PI * 9 * t) });
  const track = readFace(face2(4, (t) => (t > 1 && t < 2 ? shaking(t) : {})));
  const f = faceDuring(track, 1.05, 1.95);
  assert.equal(f.blocked, true);
  assert.equal(f.tremor, true);
});

test("a short block inside a long silence is still found", () => {
  const track = readFace(face2(5, (t) => (t > 2.2 && t < 3.0 ? pressedHold : t > 0.5 && t < 4.5 ? looseRest(t) : {})));
  const f = faceDuring(track, 0.5, 4.5);
  assert.equal(f.blocked, true);
});

test("looking away alone is thinking, not a block", () => {
  const track = readFace(face2(4, (t) => (t > 1 && t < 2 ? { ...looseRest(t), headYaw: 0.5 } : {})));
  const f = faceDuring(track, 1.05, 1.95);
  assert.equal(f.away, true);
  assert.equal(f.blocked, false);
});

test("looking away with the face tight is a block", () => {
  const track = readFace(face2(4, (t) => (t > 1 && t < 2 ? { ...looseRest(t), headYaw: 0.5, eyeSquintLeft: 0.5, eyeSquintRight: 0.5, browDownLeft: 0.5, browDownRight: 0.5, cheekSquintLeft: 0.5, cheekSquintRight: 0.5 } : {})));
  const f = faceDuring(track, 1.05, 1.95);
  assert.equal(f.away, true);
  assert.equal(f.blocked, true);
});

test("a camera that starts late still reads what it saw", () => {
  const track = readFace(face2(4, (t) => (t > 1 && t < 2 ? pressedHold : {}), (t) => t > 1.2));
  const f = faceDuring(track, 0.3, 1.95);
  assert.equal(f.blocked, true);
});

test("the camera finds a block between two words with no pause the mic counted", () => {
  // "Please sit" said as one phrase, with a 0.5 s stuck gap inside it that the
  // mic heard as strain noise, not silence.
  const words = [word(0, "Please", 0.5, 0.9), word(1, "sit.", 1.5, 1.8)];
  const one = { ...acoustic, phrases: [phrase(0.5, 1.8)], gaps: [] };
  const a = { events: [], wordInfo: words, summary: { words: 2, events: 0, byType: {}, eventsPer100Words: 0 } };
  const cam = face(3, (t) => (t > 0.92 && t < 1.48 ? pressedHold : {}));
  const out = withSound(a, one, { face: cam });
  const block = out.events.find((e) => e.type === "block");
  assert.ok(block);
  assert.equal(block.word, "sit");
});

test("the camera says how much of the turn it saw", () => {
  const all = withSound(analysis, acoustic, { face: during(looseRest(2)) });
  assert.ok(all.faceCheck.seen > 0.9);
  const part = withSound(analysis, acoustic, { face: face(4, () => ({}), (t) => t < 1.0) });
  assert.ok(part.faceCheck.seen < FACE.seenTurn);
});

test("a shaking or eyes-shut stretch is never learned as a pause", () => {
  const calib = learnFace(null, withSound(analysis, acoustic, { face: face2(4, (t) => (t > 1.45 && t < 2.55 ? { ...still, eyeBlinkLeft: 0.9, eyeBlinkRight: 0.9 } : {})) }));
  assert.equal(calib?.pauses?.length ?? 0, 0);
});
