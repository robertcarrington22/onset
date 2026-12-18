// The voice line has one job: show how loud a voice really was, when it was.
// modules/onset-mic/ios/VoiceLineView.swift is the same maths in Swift.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { at, BUCKET, hear, height, makeLine, makePeaks, peaks, roll, USUAL_AT } from "../mobile/src/voice-line.ts";

// Seconds of a steady voice at one loudness, as the mic sends it.
const voice = (line, loud, seconds) => {
  for (let t = 0; t < seconds; t += BUCKET) hear(line, [loud, -loud]);
};
const settle = (line) => {
  for (let i = 0; i < 300; i++) roll(line, 1 / 60);
};
const last = (line) => Math.abs(at(line, line.wrote - 1));

test("twice as loud is twice as tall", () => {
  const line = makeLine(0.05);
  voice(line, 0.05, 3);
  settle(line);
  const usual = last(line);
  voice(line, 0.1 * 0.9, 0.2);
  roll(line, 1 / 60);
  assert.ok(Math.abs(last(line) / usual - 1.8) < 0.03, `${last(line) / usual}`);
  voice(line, 0.025, 0.2);
  roll(line, 1 / 60);
  assert.ok(Math.abs(last(line) / usual - 0.5) < 0.02);
});

test("a quiet speaker and a loud one both fill the line, and the scale then holds", () => {
  for (const loud of [0.008, 0.05, 0.3]) {
    const line = makeLine(0);
    voice(line, loud, 4);
    settle(line);
    assert.ok(Math.abs(last(line) - USUAL_AT) < 0.06, `${loud}: ${last(line)}`);
    const before = line.usual;
    voice(line, loud * 2, 1.5); // one loud sentence
    assert.ok(line.usual / before < 1.05);
  }
});

test("a sudden start stands up at once and an eased one climbs", () => {
  const line = makeLine(0.05);
  voice(line, 0.0004, 1);
  hear(line, [0.05, -0.05]);
  assert.ok(last(line) > 0.4);
  voice(line, 0.0004, 0.3);
  const climb = [];
  for (let i = 1; i <= 10; i++) {
    hear(line, [0.005 * i, -0.005 * i]);
    climb.push(last(line));
  }
  assert.ok(climb.every((h, i) => !i || h > climb[i - 1]));
});

test("silence is a still line, and a shout never clips flat", () => {
  const line = makeLine(0.05);
  voice(line, 0.0004, 1);
  assert.ok(last(line) < 0.01);
  assert.ok(height(3) < 1 && height(3) > height(1.2) && height(1.2) > height(0.9));
  assert.equal(height(-0.5), -0.5);
});

test("the line keeps up with the mic, even when sound arrives in lumps", () => {
  const line = makeLine(0.05);
  for (let f = 0; f < 600; f++) {
    if (f % 6 === 0) voice(line, 0.05, 0.1 - BUCKET / 2);
    const was = line.shown;
    roll(line, 1 / 60);
    if (f > 60) {
      assert.ok(line.shown >= was, "never runs backwards");
      assert.ok((line.wrote - line.shown) * (BUCKET / 2) < 0.2, "never far behind");
    }
  }
});

test("the Swift drawing uses the same numbers", () => {
  const swift = fs.readFileSync(new URL("../mobile/modules/onset-mic/ios/VoiceLineView.swift", import.meta.url), "utf-8");
  const wave = fs.readFileSync(new URL("../mobile/modules/onset-mic/ios/Waveform.swift", import.meta.url), "utf-8");
  const ts = fs.readFileSync(new URL("../mobile/src/voice-line.ts", import.meta.url), "utf-8");
  const num = (text, name) => Number(text.match(new RegExp(`${name}\\s*=\\s*([\\d.]+)`))[1]);
  assert.equal(num(wave, "bucket"), BUCKET);
  for (const [a, b] of [["keep", "KEEP"], ["lag", "LAG"], ["quietest", "QUIETEST"], ["usualAt", "USUAL_AT"]]) assert.equal(num(swift, `static let ${a}`), num(ts, `const ${b}`), b);
});

test("real speech: louder words are taller by as much as they were louder", () => {
  // Syllables with quiet gaps, one of them at double and one at half.
  const line = makeLine(0);
  const syllable = (loud) => {
    for (let i = 0; i < 14; i++) hear(line, [loud * Math.sin(((i + 1) / 15) * Math.PI), -loud * Math.sin(((i + 1) / 15) * Math.PI)]);
    const from = line.wrote;
    for (let i = 0; i < 6; i++) hear(line, [0.0003, -0.0003]);
    return () => Math.max(...Array.from({ length: 28 }, (_, i) => Math.abs(at(line, from - 1 - i))));
  };
  for (let i = 0; i < 12; i++) syllable(0.02);
  const [usual, double, half] = [syllable(0.02), syllable(0.036), syllable(0.01)];
  settle(line);
  assert.ok(Math.abs(double() / usual() - 1.8) < 0.15, `${double() / usual()}`);
  assert.ok(Math.abs(half() / usual() - 0.5) < 0.03);
  assert.ok(usual() > 0.35 && usual() < 0.6, `${usual()}`);
});

test("raw sound becomes one low and one high for each bucket, however it arrives", () => {
  const rate = 48000;
  const tone = Float32Array.from({ length: rate }, (_, i) => (i < rate / 2 ? 0.02 : 0.2) * Math.sin((2 * Math.PI * 200 * i) / rate));
  const whole = peaks(makePeaks(rate), tone);
  assert.equal(whole.length, 2 * Math.floor(1 / BUCKET));
  // Quiet half then loud half, ten times the height.
  const tall = (pair) => Math.max(Math.abs(whole[pair * 2]), Math.abs(whole[pair * 2 + 1]));
  assert.ok(Math.abs(tall(50) / tall(10) - 10) < 0.3, `${tall(50) / tall(10)}`);
  assert.ok(Math.abs(tall(50) - 0.2) < 0.02);
  // The same sound in uneven pieces gives the same points.
  const state = makePeaks(rate);
  const pieces = [];
  for (let i = 0; i < tone.length; ) {
    const n = 300 + ((i * 7) % 900);
    pieces.push(...peaks(state, tone.subarray(i, i + n)));
    i += n;
  }
  assert.deepEqual(pieces, whole);
  // A steady push on the mic with no sound in it draws nothing.
  const still = peaks(makePeaks(rate), new Float32Array(rate).fill(0.3));
  assert.ok(Math.abs(still.at(-1)) < 0.001);
});
