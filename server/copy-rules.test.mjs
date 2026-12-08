import test from "node:test";
import assert from "node:assert/strict";
import { breaksCopyRules, createSentenceFilter } from "./copy-rules.mjs";

function run(chunks) {
  const out = [];
  const filter = createSentenceFilter((s) => out.push(s));
  for (const c of chunks) filter.push(c);
  filter.flush();
  return out.join("");
}

test("the phrases people who stutter hear constantly are caught", () => {
  for (const line of [
    "Take your time.",
    "No rush at all.",
    "Maybe try to relax a little.",
    "Take a deep breath.",
    "Whenever you're ready.",
    "It’s okay.",
    "Don't worry about that.",
    "Are you still there?",
    "Did you mean coffee?",
    "You're doing great.",
    "Your speech sounds better today.",
  ]) {
    assert.equal(breaksCopyRules(line), true, line);
  }
});

test("ordinary conversation is left alone", () => {
  for (const line of [
    "What do you do to relax on the weekend?",
    "That sounds like a long day.",
    "How's the new job going?",
    "The Thursday one sounds better to me.",
  ]) {
    assert.equal(breaksCopyRules(line), false, line);
  }
});

test("only the offending sentence is dropped, however the stream is cut", () => {
  const reply = "That sounds rough. Take your time. What happened next?";
  assert.equal(run([reply]), "That sounds rough. What happened next?");
  assert.equal(run(reply.split("")), "That sounds rough. What happened next?");
});

test("a reply with no end punctuation still comes out", () => {
  assert.equal(run(["oh nice"]), "oh nice");
});
