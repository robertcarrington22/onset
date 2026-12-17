// The end of a practice: what to write beside each line, and which part of the voice
// to light up. Only what was measured and sure. Getting stuck and finishing is
// written as plainly as easing in, and nothing is called wrong.
import type { Result } from "./engine/run";

export const POINTS = 174; // how many the drawing has, for a line of any length

/** How loud the voice was across the line, 0 to 1 of its own loudest. */
export function shapeOf(samples: Float32Array, points = POINTS): number[] {
  const out = new Array<number>(points).fill(0);
  if (!samples.length) return out;
  const size = samples.length / points;
  for (let i = 0; i < points; i++) {
    let top = 0;
    for (let k = Math.floor(i * size); k < Math.min(samples.length, (i + 1) * size); k += 2) top = Math.max(top, Math.abs(samples[k]));
    out[i] = top;
  }
  // One click of the table shouldn't flatten the rest.
  const usual = [...out].sort((a, b) => a - b)[Math.floor(points * 0.985)] || 1e-6;
  return out.map((v) => Math.min(1, v / usual));
}

const bare = (word: string) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
const SURE = 0.75;

export type Take = { note: string; from: number; to: number; stuck: boolean; word: string };

/** One line's note, with where it happened as a share of the line. */
export function takeOf(r: Pick<Result, "line" | "text" | "analysis" | "swaps" | "seconds" | "words">): Take {
  const none: Take = { note: "", from: 0, to: 0, stuck: false, word: bare((r.line ?? r.text).split(/\s+/)[0] ?? "") };
  if (!r.analysis || !r.seconds) return none;
  const { events, wordInfo, targets } = r.analysis;
  const raw = (i: number) => bare(wordInfo.find((w) => w.index === i)?.raw ?? "");
  const span = (from: number, to: number) => ({ from: Math.max(0, Math.min(1, from / r.seconds)), to: Math.max(0, Math.min(1, to / r.seconds)) });

  const held = events
    .filter((e) => (e.type === "block" ? e.sure || e.confidence >= SURE : (e.type === "sound_repetition" || e.type === "prolongation") && e.confidence >= SURE))
    .sort((a, b) => b.confidence - a.confidence)[0];
  if (held && raw(held.index)) {
    const w = r.words[held.index], word = raw(held.index);
    const before = held.type === "block" ? Math.max(held.gap ?? 0, 0.3) : 0.1;
    const end = r.swaps.length ? "then kept going" : "then finished it";
    const did = held.type === "block" ? `Stuck on “${word}”` : held.type === "prolongation" ? `Held the start of “${word}”` : `“${word}” repeated`;
    return { note: `${did}, ${end}`, word, stuck: true, ...(w ? span(w.start - before, w.end + 0.1) : { from: 0, to: 0 }) };
  }
  const o = targets?.onsets, w = r.words[0], one = raw(0);
  if (o && o.gentle && one) {
    const all = o.gentle === o.checked;
    const note = o.checked === 1 ? `Eased into “${one}”` : all ? (o.checked === 2 ? "Eased into both starts" : `Eased into all ${o.checked} starts`) : `Eased into ${o.gentle} of ${o.checked} starts`;
    return { note, word: one, stuck: false, ...(w ? span(w.start - 0.05, w.end) : { from: 0, to: 0 }) };
  }
  return none;
}

const COUNT = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen"];
const said = (n: number) => COUNT[n] ?? String(n);

/** The largest words on the page: one measured thing they did, or plainly what's certain. */
export function headline(results: Pick<Result, "line" | "text" | "analysis" | "swaps" | "seconds" | "words" | "again">[], wentBackFor = ""): string {
  if (wentBackFor) return `You went back for “${wentBackFor}”`;
  const first = results.filter((r) => !r.again);
  const gentle = first.reduce((n, r) => n + (r.analysis?.targets?.onsets.gentle ?? 0), 0);
  const starts = first.reduce((n, r) => n + (r.analysis?.targets?.onsets.checked ?? 0), 0);
  const stuck = first.map(takeOf).filter((t) => t.stuck);
  if (stuck.length && first.every((r) => !r.swaps.length)) return stuck.length === 1 ? `You stayed with “${stuck[0].word}”` : "You got stuck and finished every line";
  if (starts >= 2 && gentle * 2 >= starts) return gentle === starts ? (starts === 2 ? "You eased into both starts" : `You eased into all ${said(starts)} starts`) : `You eased into ${said(gentle)} of ${said(starts)} starts`;
  if (!first.length) return "It still counts";
  return first.length === 1 ? "You said it out loud" : first.length === 2 ? "You said both out loud" : `You said all ${said(first.length)} out loud`;
}

/** A line short enough to carry into the day, or "" when there isn't one. */
export function lineToUse(results: Pick<Result, "line">[]): string {
  const ok = results.map((r) => r.line ?? "").filter((l) => { const n = l.split(/\s+/).filter(Boolean).length; return n >= 2 && n <= 8; });
  return ok.sort((a, b) => a.length - b.length)[0] ?? "";
}
