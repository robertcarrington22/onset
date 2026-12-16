// The one or two words worth going back to after a run. Found by plain code from
// what was measured, and only where the measurement is sure enough to say aloud.
import type { SessionSummary } from "@/engine/analysis";
import type { Result } from "@/engine/run";

export type Pick = { id: number; line: string; word: string; type: string; sub: string; tip: string };

// What happened, then one thing to try. Nothing here says the word was wrong.
const LOOK: Record<string, [string, string]> = {
  hard_onset: ["Started without easing in", "Let air move first"],
  pressed_contact: ["The first sound was pressed", "Touch it lightly"],
  loudness_spike: ["Your voice jumped louder here", "Keep it level through here"],
  trail_off: ["Your voice faded here", "Carry it to the last word"],
  cut_off: ["It ended all at once", "Let the last sound fade"],
  voicing_break: ["Your voice stopped before this", "Keep it moving into this word"],
  rushed: ["You sped up from here", "Give each syllable its time"],
  block: ["It sounded stuck here", "Go back to the start and ease in"],
  prolongation: ["You held the first sound", "Stretch it on purpose this time"],
  sound_repetition: ["The first sound repeated", "Stretch it once, then move on"],
  word_repetition: ["This came out more than once", "Stretch the start once"],
};
const SURE = 0.6;
const tidy = (word: string) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");

export function picks(results: Result[], most: number): Pick[] {
  const all: (Pick & { weight: number })[] = [];
  for (const r of results) {
    if (!r.analysis || r.again) continue;
    const { events, targets, wordInfo } = r.analysis;
    const add = (type: string, index: number | null, confidence: number, sure = false) => {
      const word = tidy(wordInfo.find((w) => w.index === index)?.raw ?? "");
      if (!word || !LOOK[type] || confidence < SURE) return;
      const [sub, tip] = LOOK[type];
      // Starts come first: they are what the practice is for.
      const start = type === "hard_onset" || type === "pressed_contact" ? 0.15 : 0;
      all.push({ id: r.id, line: r.line ?? r.text, word: word[0].toUpperCase() + word.slice(1), type, sub: type === "block" && sure ? "It stuck here" : sub, tip, weight: confidence + start });
    };
    for (const e of targets?.errors ?? []) add(e.type, e.index, e.confidence);
    for (const e of events) add(e.type, e.index, e.confidence, e.sure);
  }
  const out: Pick[] = [];
  for (const { weight: _w, ...p } of all.sort((a, b) => b.weight - a.weight)) {
    if (out.length >= most) break;
    if (!out.some((x) => x.word === p.word)) out.push(p);
  }
  return out;
}

// The whole run in a few numbers and words, for the closing note. A line with
// nothing on it is "clear", and going back for one counts as "again".
export function sessionSummary(results: Result[], kept: string[], changed: string[]): SessionSummary {
  const found: Record<string, number> = {};
  const out = { lines: results.length, clear: 0, again: results.filter((r) => r.again).length, gentle: 0, starts: 0, found, changed, kept };
  for (const r of results) {
    if (!r.analysis) continue;
    const here = [...r.analysis.events, ...(r.analysis.targets?.errors ?? [])];
    if (!here.length) out.clear += 1;
    for (const e of here) found[e.type] = (found[e.type] ?? 0) + 1;
    out.gentle += r.analysis.targets?.onsets.gentle ?? 0;
    out.starts += r.analysis.targets?.onsets.checked ?? 0;
  }
  return out;
}
