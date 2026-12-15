// The numbers behind the Progress tab. Each comes from the person's own
// Practice, kept on the phone. Events per 100 words are left out on purpose:
// they rise when someone takes on harder situations (UX-SPEC, section 1).
import type { Analysis } from "@/engine/analysis";
import { dayKey, weekStart } from "@/plan";
import type { AfterKey, CardKey, DayLog, State, Totals } from "@/store";

const KEEP_DAYS = 180;

// Which counting the gentle share uses. Days counted another way aren't
// comparable, so the chart leaves them out. Raise it whenever what counts as a
// start, or as gentle, changes. From Dec 10 to 15, 2026 starts inside a phrase
// were counted too (2), which pulled the share down by itself.
const METER = 1;
const meterOf = (d: DayLog) => d.meter ?? (d.day >= "2026-12-10" ? 2 : 1);
const comparable = (d: DayLog) => meterOf(d) === METER;

export function logTurn(log: DayLog[], analysis: Analysis | null, day = dayKey()): DayLog[] {
  const out = log.filter((d) => d.day !== day);
  const row: DayLog = log.find((d) => d.day === day) ?? { day, lines: 0, checked: 0, gentle: 0, hard: 0, errors: {} };
  const old = row.lines > 0 && !comparable(row) ? { checked: 0, gentle: 0, hard: 0, errors: {} } : {};
  const next: DayLog = { ...row, ...old, errors: { ...(old.errors ?? row.errors) }, lines: row.lines + 1, meter: METER };
  const onsets = analysis?.targets?.onsets;
  if (onsets) {
    next.checked += onsets.checked;
    next.gentle += onsets.gentle;
    next.hard += onsets.hard;
  }
  for (const e of analysis?.targets?.errors ?? []) next.errors[e.type] = (next.errors[e.type] ?? 0) + 1;
  return [...out, next].sort((a, b) => a.day.localeCompare(b.day)).slice(-KEEP_DAYS);
}

// Lifetime counts for milestones. `length` is the line length used, or null in
// Say anything. The log above trims to 180 days, so these live apart from it.
export function addTurn(totals: Totals | undefined, analysis: Analysis | null, length: number | null, onPurpose: boolean): Totals {
  const t = totals ?? { lines: 0, gentle: 0, onPurpose: 0, lengths: [0, 0, 0, 0, 0] };
  const lengths = [...(t.lengths ?? [0, 0, 0, 0, 0])];
  if (length !== null && length >= 0 && length < lengths.length) lengths[length] += 1;
  return {
    lines: t.lines + 1,
    gentle: t.gentle + (analysis?.targets?.onsets?.gentle ?? 0),
    onPurpose: t.onPurpose + (onPurpose ? 1 : 0),
    lengths,
  };
}

export const CARDS: { key: CardKey; title: string; sub: string }[] = [
  { key: "week", title: "This week", sub: "Your practice days filling up your plan" },
  { key: "milestones", title: "Milestones", sub: "What you've built up, and what's next. None of it can be lost." },
  { key: "targets", title: "Your targets", sub: "How many starts were gentle, and what showed up most" },
  { key: "done", title: "What you've done", sub: "Days practiced and lines said out loud" },
  { key: "real", title: "Real things", sub: "What you tried out in the world" },
  { key: "said", title: "Saying what you meant", sub: "Your own answers, and words you've taken back" },
  { key: "heldBack", title: "How much you held back", sub: "Your weekly check-in number" },
  { key: "sounds", title: "Sounds to aim at", sub: "The starts that come up most in Practice" },
  { key: "kept", title: "Things that turned out different", sub: "Lines you kept from real things" },
];

export function targetsThisWeek(log: DayLog[]) {
  const from = dayKey(weekStart());
  const week = log.filter((d) => d.day >= from && comparable(d));
  const errors: Record<string, number> = {};
  for (const d of week) for (const [k, n] of Object.entries(d.errors)) errors[k] = (errors[k] ?? 0) + n;
  const top = Object.entries(errors).sort((a, b) => b[1] - a[1])[0] ?? null;
  return {
    checked: week.reduce((n, d) => n + d.checked, 0),
    gentle: week.reduce((n, d) => n + d.gentle, 0),
    top,
  };
}

// The last few Practice days where starts could be judged, oldest first.
export function gentleDays(log: DayLog[], n = 8) {
  return log
    .filter((d) => d.checked > 0 && comparable(d))
    .slice(-n)
    .map((d) => ({ day: d.day, gentle: d.gentle, checked: d.checked, share: d.gentle / d.checked }));
}

export const linesSaid = (log: DayLog[]) => log.reduce((n, d) => n + d.lines, 0);

export function shortDate(day: string) {
  const d = new Date(`${day}T12:00:00`);
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

// "11/24", for chart labels where a month name won't fit.
export function tinyDate(day: string) {
  const d = new Date(`${day}T12:00:00`);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

export const AFTER: { key: AfterKey; title: string; sub: string }[] = [
  { key: "say", title: "What I heard, in a sentence", sub: "Read out loud too, if voice is on" },
  { key: "marked", title: "Your words, marked", sub: "Underlines where something showed up" },
  { key: "labels", title: "What showed up", sub: "Names for each thing, like hard onset" },
  { key: "tip", title: "Try this", sub: "One thing to try on the next line" },
];

export const shows = (s: Pick<State, "hideAfter">, key: AfterKey) => !(s.hideAfter ?? []).includes(key);
