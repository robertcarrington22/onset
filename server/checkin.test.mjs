import { test } from "node:test";
import assert from "node:assert/strict";
import { ASKS, checkIn } from "./checkin.mjs";

const same = (n) => Array(8).fill(n);
const seeded = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

test("the score is the average of four answers, times ten", () => {
  const r = checkIn([5, 8, 6, 7, 7, 7, 7, 6]);
  assert.equal(r.speech.score, 65);
  assert.equal(r.mind.score, 68);
  assert.equal(checkIn(same(0)).speech.score, 0);
  assert.equal(checkIn(same(10)).mind.score, 100);
});

test("a better answer never lowers a score, and each half only hears its own four", () => {
  for (let k = 0; k < 8; k++) {
    const more = same(5);
    more[k] = 9;
    const r = checkIn(more), mine = k < 4 ? "speech" : "mind", other = k < 4 ? "mind" : "speech";
    assert.equal(r[mine].score, 60);
    assert.equal(r[other].score, 50);
  }
});

test("a week of staying quiet scores below a week of hard talking", () => {
  // Quiet: loose because little was said, words swapped, most of it unsaid, calls still dreaded.
  const quiet = checkIn([9, 5, 4, 2, 3, 4, 4, 5]);
  // Trying: tense and stuck often, but they stayed and said it.
  const tried = checkIn([3, 8, 9, 9, 7, 6, 6, 6]);
  assert.ok(tried.speech.score >= quiet.speech.score + 10, JSON.stringify([quiet, tried]));
  assert.ok(tried.mind.score >= quiet.mind.score + 10);
});

test("the first check-in is a starting point, with nothing to compare", () => {
  assert.deepEqual(checkIn(same(6)).speech, { score: 60, change: null, says: "Your starting point" });
});

test("it compares with the last three, not older ones", () => {
  const r = checkIn(same(7), [same(0), same(5), same(6), same(7)]);
  assert.equal(r.speech.change, 10);
});

test("the line it needs to cross is 10 points, or 12 with one earlier check-in", () => {
  const up = (n) => [5 + n, 5, 5, 5, 5, 5, 5, 5];
  assert.equal(checkIn(up(4), [same(5), same(5)]).speech.change, 10);
  assert.equal(checkIn(up(3), [same(5), same(5)]).speech.change, 0);
  assert.equal(checkIn(up(4), [same(5)]).speech.change, 0);
  assert.equal(checkIn(up(5), [same(5)]).speech.change, 13);
});

test("it names the answer that moved most, in the direction the score went", () => {
  const before = [same(5), same(5), same(5)];
  assert.equal(checkIn([4, 10, 5, 6, 5, 5, 5, 5], before).speech.says, `Up 13. ${ASKS[1].up}`);
  assert.equal(checkIn([5, 5, 5, 5, 0, 7, 3, 2], before).mind.says, `Down 20. ${ASKS[4].down}`);
});

test("skipping a question can't move the score", () => {
  const before = [[2, 8, 8, 8, 5, 5, 5, 5], [2, 8, 8, 8, 5, 5, 5, 5]];
  const r = checkIn([null, 8, 8, 8, 5, 5, 5, 5], before).speech;
  assert.equal(r.score, 65);
  assert.equal(r.change, 0);
  assert.equal(checkIn([null, 8, 8, 8, 5, 5, 5, 5]).speech.score, 80);  // nothing to stand in with yet
});

test("two skips is no score, and a thin check-in is never the usual", () => {
  assert.equal(checkIn([null, null, 8, 8, 5, 5, 5, 5]).speech.score, null);
  assert.equal(checkIn(same(5), [[9, null, null, 9, 5, 5, 5, 5]]).speech.says, "Your starting point");
});

test("when nothing changed it rarely claims a change, and it catches a real one", () => {
  const rand = seeded(11);
  const normal = () => Math.sqrt(-2 * Math.log(rand())) * Math.cos(2 * Math.PI * rand());
  const say = (truth) => truth.map((x) => Math.max(0, Math.min(10, Math.round(x + normal()))));
  let wrong = 0, caught = 0;
  const N = 6000;
  for (let i = 0; i < N; i++) {
    const truth = same(0).map(() => 3 + 4 * rand()), before = [say(truth), say(truth), say(truth)];
    if (checkIn(say(truth), before).speech.change !== 0) wrong++;
    if (checkIn(say(truth.map((x) => x + 2)), before).speech.change > 0) caught++;
  }
  console.log(`wrong ${(100 * wrong / N).toFixed(0)}%, a real 20-point rise caught ${(100 * caught / N).toFixed(0)}%`);
  assert.ok(wrong / N < 0.15 && caught / N > 0.9);
});
