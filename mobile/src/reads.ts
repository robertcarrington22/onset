// What only the person can report: whether they said what they meant, and which
// words they stepped around. Avoidance is the thing Onset is for (UX-SPEC,
// section 1), so a changed word isn't filed away, it comes back to be said.
import { dayKey } from "@/plan";
import { update, type Changed, type Read, type State } from "@/store";
import { addWin } from "@/wins";

const KEEP_READS = 200;
const KEEP_CHANGED = 20;
const AT_ONCE = 2; // lines that come back in one session

export const saveRead = (read: Omit<Read, "on">) => update((s) => ({ reads: [...(s.reads ?? []), { on: dayKey(), ...read }].slice(-KEEP_READS) }));

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

// "I changed it" keeps the line; tapping "You misheard" after that lets it go.
export const markChanged = (line: string, word: string) =>
  update((s) => ({ changed: [...(s.changed ?? []).filter((c) => !same(c.line, line)), { line, word, on: dayKey() }].slice(-KEEP_CHANGED) }));
export const unmarkChanged = (line: string) => update((s) => ({ changed: (s.changed ?? []).filter((c) => !same(c.line, line)) }));

// Said with the word in it: theirs again. It's kept, and it's a little win.
export const reclaim = (line: string, word: string) => {
  unmarkChanged(line);
  update((s) => ({ reclaimed: [...(s.reclaimed ?? []).filter((w) => !same(w, word)), word] }));
  addWin(`You said “${word}”, a word you used to swap`, "practice");
};

export const waitingFor = (s: State, line: string | null): Changed | null => (line ? ((s.changed ?? []).find((c) => same(c.line, line)) ?? null) : null);

// Up to two lines from earlier days, placed second and fourth so a session
// never opens on them.
export function withChanged(s: State, lines: string[], today = dayKey()): string[] {
  const back = (s.changed ?? []).filter((c) => c.on < today).slice(0, AT_ONCE).map((c) => c.line);
  if (!back.length || lines.length < 4) return lines;
  const out = lines.filter((l) => !back.some((b) => same(b, l)));
  back.forEach((line, i) => out.splice(1 + i * 2, 0, line));
  return out.slice(0, lines.length);
}

const WEEKS = 4;

// The last few weeks of answers, and whether there are enough to show.
export function meantIt(s: State) {
  const from = new Date();
  from.setDate(from.getDate() - WEEKS * 7);
  const recent = (s.reads ?? []).filter((r) => r.on >= dayKey(from));
  return { asked: recent.length, meant: recent.filter((r) => r.meant === "yes").length, waiting: s.changed ?? [] };
}
