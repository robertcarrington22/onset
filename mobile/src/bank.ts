// The practice bank on the phone: thousands of lines by starting sound, length and
// where you'd say them, and a memory of which ones have been said. It's written and
// checked in server/bank, and works with no connection.
import { lineId, pickLines } from "@/engine/shared/pick.mjs";
import type { Length } from "@/lines";
import { update, type State } from "@/store";

type Bank = Record<string, string[][]>;
let loaded: Bank | null = null;
// Read on first use. It's large, and most screens never need it.
const bank = (): Bank => (loaded ??= require("@/engine/shared/bank.json") as Bank);

// Where a line is said, as the bank marks it.
export const PLACE = { order: "o", phone: "p", meet: "m", work: "w", shop: "s", help: "h", doctor: "d" } as const;

// Settled for the day: leaving a screen and coming back shows the same lines.
const daySeed = (s: State) => {
  const d = new Date();
  return (d.getFullYear() * 372 + d.getMonth() * 31 + d.getDate()) * 101 + s.sessions.length;
};

export function fromBank(s: State, want: { sounds: string[]; length: Length; count: number; place?: string; skip?: string[] }): { lines: string[]; left: number } {
  if (want.count <= 0) return { lines: [], left: 0 };
  // Lines passed over just now count as the most recently said, so they come back last.
  const said = want.skip?.length ? { ...s.said, ...Object.fromEntries(want.skip.map((l, i) => [lineId(l), 9e12 + i])) } : (s.said ?? {});
  return pickLines(bank(), { sounds: want.sounds, length: want.length, count: want.count, place: want.place ?? "", said, seed: daySeed(s) }) as { lines: string[]; left: number };
}

// Written into memory the moment it's said, whichever list it came from.
export const markSaidOnce = (line: string) => update((s) => ({ said: { ...s.said, [lineId(line)]: Date.now() } }));
