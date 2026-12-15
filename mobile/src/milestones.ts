// Milestones reward doing the work, never how fluent it sounded. Rewarding
// stutter-free lines would teach hiding: swapping words and avoiding sounds,
// which is the habit Onset is built to undo. So every track counts effort, and
// every count only goes up. Nothing expires, resets, or can be lost, and there
// is no daily track, since a day-in-a-row count is a streak by another name.
import { tried } from "@/report-math";
import { linesSaid } from "@/tracking";
import type { State } from "@/store";

export type Track = {
  key: string;
  unit: (n: number) => string;
  steps: number[];
  value: (s: State) => number;
};

const plural = (one: string, many: string) => (n: number) => (n === 1 ? one : many);

export const TRACKS: Track[] = [
  {
    key: "lines",
    unit: plural("line out loud", "lines out loud"),
    steps: [10, 25, 50, 100, 250, 500, 1000, 2500, 5000],
    value: (s) => Math.max(s.totals?.lines ?? 0, linesSaid(s.log ?? [])),
  },
  {
    key: "days",
    unit: plural("day practiced", "days practiced"),
    steps: [3, 7, 15, 30, 50, 75, 100, 150, 200, 300],
    value: (s) => new Set(s.sessions).size,
  },
  {
    key: "gentle",
    unit: plural("gentle start", "gentle starts"),
    steps: [10, 50, 150, 400, 1000, 2500],
    value: (s) => Math.max(s.totals?.gentle ?? 0, (s.log ?? []).reduce((n, d) => n + d.gentle, 0)),
  },
  {
    key: "onPurpose",
    unit: plural("line stuttered on purpose", "lines stuttered on purpose"),
    steps: [1, 5, 15, 40, 100],
    value: (s) => s.totals?.onPurpose ?? 0,
  },
  {
    key: "rehearsals",
    unit: plural("conversation rehearsed", "conversations rehearsed"),
    steps: [1, 3, 10, 25, 50, 100],
    value: (s) => s.rehearsals ?? 0,
  },
  {
    key: "real",
    unit: plural("real thing tried", "real things tried"),
    steps: [1, 3, 5, 10, 20, 40],
    value: (s) => tried(s.reports),
  },
  {
    key: "lengths",
    unit: plural("line length tried", "line lengths tried"),
    steps: [2, 3, 5],
    value: (s) => (s.totals?.lengths ?? []).filter((n) => n > 0).length,
  },
];

export type Milestone = { id: string; key: string; step: number; title: string };

const title = (t: Track, n: number) => (t.key === "lengths" && n === 5 ? "Every line length tried" : `${n.toLocaleString()} ${t.unit(n)}`);

export function earned(s: State): Milestone[] {
  return TRACKS.flatMap((t) => {
    const v = t.value(s);
    return t.steps.filter((n) => v >= n).map((n) => ({ id: `${t.key}:${n}`, key: t.key, step: n, title: title(t, n) }));
  });
}

// The next step on each track, with how far along it is. Tracks already at
// their top step drop out.
export function nextUp(s: State) {
  return TRACKS.flatMap((t) => {
    const v = t.value(s);
    const step = t.steps.find((n) => v < n);
    if (step === undefined) return [];
    const from = [...t.steps].reverse().find((n) => n <= v) ?? 0;
    return [{ key: t.key, value: v, step, from, title: title(t, step), share: (v - from) / (step - from) }];
  });
}

// The top step reached on each track, biggest tracks first. What a person has
// built up, without listing every small step on the way.
export const best = (s: State) => topEach(earned(s));

export const topEach = (list: Milestone[]) => TRACKS.flatMap((t) => list.filter((m) => m.key === t.key).slice(-1));

// The step closest to done, for the end of a session.
export const closest = (s: State) => [...nextUp(s)].sort((a, b) => b.share - a.share)[0] ?? null;

export const fresh = (s: State) => earned(s).filter((m) => !(s.milestonesSeen ?? []).includes(m.id));
