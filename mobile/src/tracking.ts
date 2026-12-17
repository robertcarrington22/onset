// The numbers behind Progress. Each comes from the person's own
// Practice, kept on the phone. Events per 100 words are left out on purpose:
// they rise when someone takes on harder situations (UX-SPEC, section 1).
import type { Analysis } from "@/engine/analysis";
import { dayKey } from "@/plan";
import type { AfterKey, DayLog, State, Totals } from "@/store";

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

// Lifetime counts. `length` is the line length used, or null in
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

export const AFTER: { key: AfterKey; title: string; sub: string }[] = [
  { key: "say", title: "What I heard, in a sentence", sub: "The clearest thing in that line" },
  { key: "marked", title: "Your words, marked", sub: "Underlines where something showed up" },
  { key: "labels", title: "What showed up", sub: "Names for each thing, like hard onset" },
  { key: "tip", title: "Try this", sub: "One thing to try on the next line" },
];

export const shows = (s: Pick<State, "hideAfter">, key: AfterKey) => !(s.hideAfter ?? []).includes(key);
