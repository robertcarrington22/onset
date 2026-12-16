// What Onset says when someone did the thing. Always about something they did,
// with the word they did it on, and never about how fluent it was. Only said when
// the measurement is sure, because praise for something that didn't happen is
// worse than none. The lines and the rules are in design/concepts/praise.py.
import type { Result } from "@/engine/run";
import { getState, update } from "@/store";

export type Moment = "eased" | "stayed" | "kept" | "back" | "more" | "hard";

const BANK: Record<Moment, string[]> = {
  eased: ["Good job easing into {w}", "You let the air go first", "Nice start on {w}", "{w} came in easy", "That’s the start you were after"],
  stayed: ["Good job staying with {w}", "You gave {w} its time", "You stayed, and {w} came", "You held on to {w}"],
  kept: ["You kept the word you wanted", "That was the word you meant", "You didn’t trade {w} away", "Good job keeping {w}"],
  back: ["Good job going back for {w}", "You came back for {w}", "Good on you for going again"],
  more: ["Your longest line yet"],
  hard: ["That was a hard one, and you did it", "Good job being here today", "That’s plenty for today"],
};

const SURE = 0.75;
const bare = (word: string) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
const named = (word: string) => {
  const w = bare(word);
  return w && w[0].toUpperCase() + w.slice(1);
};

// The next line for a moment. Each comes back only after the others have had a turn.
export function say(moment: Moment, word = ""): string {
  const seen = getState().praised ?? {};
  const n = seen[moment] ?? 0;
  update({ praised: { ...seen, [moment]: n + 1 } });
  return BANK[moment][n % BANK[moment].length].replace("{w}", named(word));
}

// The one thing worth saying about a line, or null. Staying with a word that
// stuck comes before easing in: it is the harder thing, and the point of the app.
export function moment(r: Result, kept?: string): { what: Moment; word: string } | null {
  if (!r.analysis) return null;
  const { events, wordInfo, targets } = r.analysis;
  const word = (i: number) => wordInfo.find((w) => w.index === i)?.raw ?? "";
  if (r.again) return { what: "back", word: r.line ?? "" };
  if (kept && !r.swaps.length) return { what: "kept", word: kept };
  const planned = new Set((r.line ?? r.text).toLowerCase().split(/\s+/).map(bare));
  const held = events.find((e) => (e.type === "block" ? e.sure : (e.type === "sound_repetition" || e.type === "prolongation") && e.confidence >= SURE) && planned.has(bare(e.word).toLowerCase()));
  if (held && bare(word(held.index))) return { what: "stayed", word: word(held.index) };
  // The measurement counts eased starts without saying which, so a name goes on
  // one only when the line had a single start to judge.
  const o = targets?.onsets;
  if (o && o.gentle === 1 && o.checked === 1 && !targets.errors.length && word(0)) return { what: "eased", word: word(0) };
  return null;
}
