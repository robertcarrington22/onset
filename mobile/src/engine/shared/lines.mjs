// Copied from server/lines.mjs by scripts/sync-engine.mjs. Edit it there.
// Practice lines written for the sounds someone chose: one word up to a short
// paragraph, loaded with words that start on those sounds, in everyday speech.
//
// Claude writes them; this file decides what counts. Every line is checked the
// same way on the Worker and again on the phone, with the same initialSound()
// the analysis uses, so "phone" is an f line here exactly as it is in Progress.
// A line that misses is dropped, never patched.

import { initialSound } from "./analyze.mjs";
import { breaksCopyRules } from "./copy-rules.mjs";

// Word counts per length, 0 (one word) to 4 (a short paragraph). The phone's
// lines.ts uses the same ranges.
export const LENGTH_WORDS = [
  [1, 1],
  [2, 3],
  [4, 8],
  [9, 15],
  [16, 60],
];

const LENGTH_ASK = [
  "single everyday words, each one a word an adult says often (a name for a food, a place, a thing at work)",
  "phrases of 2 or 3 words, like an order at a counter or a quick reply",
  "sentences of 4 to 8 words",
  "sentences of 9 to 15 words",
  "short paragraphs of 2 to 4 sentences, 25 to 55 words in all, like something said to a coworker or friend",
];

// What initialSound() hears for each sound, written as spelling, so the model
// aims at the same thing the checker measures.
export const SPELLINGS = {
  p: "p", b: "b", t: "t (not th)", d: "d", k: "k, hard c (ca, co, cu, cl, cr), qu", g: "g (not gn)",
  f: "f, ph", v: "v", s: "s (not sh), soft c (ce, ci, cy), ps", z: "z, x", sh: "sh", th: "th", h: "h",
  m: "m", n: "n, kn, gn", a: "a", e: "e", i: "i", o: "o", u: "u",
  l: "l", r: "r, wr", w: "w, wh", y: "y", ch: "ch", j: "j (not a soft g)",
};
export const SOUNDS = Object.keys(SPELLINGS);

export const LINES_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["lines"],
  properties: { lines: { type: "array", items: { type: "string" } } },
};

export const LINES_SYSTEM = `You write practice lines for Onset, an app used by adults who stutter. They read each line aloud to practice the starting sounds they chose. Practicing toward a hard sound, not around it, is the point.

Rules
- Every line starts with a word whose first sound is one of the chosen sounds. The app checks this by spelling, using the table it gives you. Follow the table exactly: "phone" counts as f, "city" as s, "know" as n, "think" as th and not t.
- Load each line with words that start on the chosen sounds, at least a third of the words, but keep it natural. These are things a real adult says: ordering, phone calls, work updates, introductions, plans, opinions, small talk, a short story about their day. No tongue twisters, no alliteration for its own sake, nothing childish.
- Spread the chosen sounds across the set, and vary the kind of line: questions, requests, statements, replies.
- Never mention stuttering, speech, fluency, nerves, or practice. Never use these words: just, fix, cure, smooth, brave, journey, overcome, fight.
- Plain punctuation. No numbering, no quotation marks around a line, no emoji.
- Do not repeat or lightly reword any line in the AVOID list.`;

export function linesUserMessage({ sounds, length, count, avoid = [], situations = [] }) {
  return [
    `SOUNDS: ${sounds.join(", ")}`,
    "SPELLING TABLE (what counts as each sound at the start of a word):",
    ...sounds.map((s) => `  ${s}: ${SPELLINGS[s]}`),
    `WRITE: ${count} ${LENGTH_ASK[length]}.`,
    situations.length ? `THEIR REAL SITUATIONS (lean on these when it fits): ${situations.join("; ")}` : "",
    avoid.length ? `AVOID:\n${avoid.map((l) => `- ${l}`).join("\n")}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

const words = (line) => line.trim().split(/\s+/).filter(Boolean);
const OFF_TOPIC = /\b(stutter\w*|stammer\w*|fluen\w*|speech therap\w*)\b/i;
// Words the prompt rules out, enforced here because a prompt alone leaks.
const RULED_OUT = /\b(just|fix\w*|cure\w*|smooth(?!ie)\w*|brave\w*|journey\w*|overcome|fight\w*)\b/i;
// The fewest words on a chosen sound, by length: the opener alone for one
// word or a short phrase, more as lines get longer.
const MIN_LOADED = [1, 1, 2, 3, 5];

export function loadedCount(line, sounds) {
  const on = new Set(sounds);
  return words(line).filter((w) => on.has(initialSound(w).sound)).length;
}

// Why a line can't be used, or "" when it can.
/** @param {string} line @param {string[]} sounds @param {number} length @returns {string} */
export function lineProblem(line, sounds, length) {
  if (typeof line !== "string" || !line.trim()) return "empty";
  if (line.length > 400) return "too long";
  const ws = words(line);
  const [lo, hi] = LENGTH_WORDS[length];
  if (ws.length < lo || ws.length > hi) return "length";
  if (!sounds.includes(initialSound(ws[0]).sound)) return "opener";
  if (OFF_TOPIC.test(line) || RULED_OUT.test(line) || breaksCopyRules(line)) return "copy";
  if (loadedCount(line, sounds) < MIN_LOADED[length]) return "thin";
  return "";
}

const tidy = (line) => line.trim().replace(/^["“”'‘’\-•\d.)\s]+(?=\S)/, "").replace(/["“”]+$/, "").replace(/\s+/g, " ");

// The usable lines, tidied, deduplicated, and never one from `avoid`.
/** @param {unknown} lines @param {{ sounds: string[], length: number, avoid?: string[] }} opts @returns {string[]} */
export function keepGood(lines, { sounds, length, avoid = [] }) {
  const seen = new Set(avoid.map((l) => l.toLowerCase()));
  const out = [];
  for (const raw of Array.isArray(lines) ? lines : []) {
    if (typeof raw !== "string") continue;
    const line = tidy(raw);
    const key = line.toLowerCase();
    if (seen.has(key) || lineProblem(line, sounds, length)) continue;
    seen.add(key);
    out.push(line);
  }
  return out;
}

// A request from a client, cut down to what's allowed. Null if nothing usable.
export function cleanLinesRequest(body) {
  const sounds = [...new Set(Array.isArray(body?.sounds) ? body.sounds : [])].filter((s) => SOUNDS.includes(s)).slice(0, SOUNDS.length);
  const length = Number.isInteger(body?.length) && body.length >= 0 && body.length <= 4 ? body.length : null;
  if (!sounds.length || length === null) return null;
  const count = Math.max(1, Math.min(16, Number.isInteger(body?.count) ? body.count : 8));
  const strings = (xs, n, max) => (Array.isArray(xs) ? xs : []).filter((x) => typeof x === "string").map((x) => x.slice(0, max)).slice(0, n);
  return { sounds, length, count, avoid: strings(body?.avoid, 40, 400), situations: strings(body?.situations, 6, 80) };
}
