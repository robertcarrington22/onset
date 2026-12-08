import test from "node:test";
import assert from "node:assert/strict";
import { createReplyGate, WAIT_TOKEN } from "./reply.mjs";

function run(chunks) {
  const gate = createReplyGate();
  let text = "";
  for (const c of chunks) {
    const r = gate.push(c);
    if (r.wait) return { text, wait: true };
    text += r.text;
  }
  return { text: text + gate.flush(), wait: false };
}

test("a held reply never reaches the voice, however the token is split", () => {
  for (let cut = 1; cut < WAIT_TOKEN.length; cut++) {
    const out = run([WAIT_TOKEN.slice(0, cut), WAIT_TOKEN.slice(cut)]);
    assert.deepEqual(out, { text: "", wait: true });
  }
});

test("leading whitespace does not hide the token", () => {
  assert.equal(run(["\n ", WAIT_TOKEN]).wait, true);
});

test("an ordinary reply passes through whole", () => {
  assert.deepEqual(run(["Oh, ", "that sounds ", "rough."]), { text: "Oh, that sounds rough.", wait: false });
});

test("a reply that merely starts with a bracket is not swallowed", () => {
  assert.deepEqual(run(["[", "laughs] okay"]), { text: "[laughs] okay", wait: false });
});

test("a reply shorter than the token still comes out", () => {
  assert.deepEqual(run(["["]), { text: "[", wait: false });
});
