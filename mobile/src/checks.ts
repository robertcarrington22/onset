// The check-in's scores, as the screens need them. The scoring is server/checkin.mjs.
import { ASKS, checkIn } from "@/engine/shared/checkin.mjs";
import type { Check } from "@/store";

export type Ask = { ask: string; when: string; low: string; high: string };
export const QUESTIONS = ASKS as Ask[];
export type Half = { score: number | null; change: number | null; says: string };

/** One half's latest score, and every earlier one for its line, oldest first. */
export function half(checks: Check[], which: "speech" | "mind"): { now: Half | null; past: number[]; since: string } {
  const all = checks.map((one, i) => ({ on: one.on, ...(checkIn(one.answers, checks.slice(0, i).map((x) => x.answers)) as Record<"speech" | "mind", Half>)[which] })).filter((r) => r.score !== null);
  const shown = all.slice(-10);
  return { now: all[all.length - 1] ?? null, past: shown.map((r) => r.score!), since: shown[0]?.on ?? "" };
}

/** A soft line through scores. At least 40 points tall, so a wobble looks like one. */
export function trace(past: number[], w: number, h: number, pad: number): { d: string; y: number } {
  const top = Math.max(...past), low = Math.min(...past), span = Math.max(40, top - low + 8), from = (top + low - span) / 2;
  const at = past.map((v, i) => [pad + ((w - 2 * pad) * i) / Math.max(1, past.length - 1), h - pad - ((h - 2 * pad) * (v - from)) / span]);
  return { d: at.map(([x, y], i) => (i ? `C${(at[i - 1][0] + x) / 2} ${at[i - 1][1]} ${(at[i - 1][0] + x) / 2} ${y} ${x} ${y}` : `M${x} ${y}`)).join(" "), y: at[at.length - 1][1] };
}
