// Little wins. Every session leaves one, real things leave one, and they can add
// their own, because most of them happen away from the phone.
import { winBars } from "@/engine/shared/wins.mjs";
import { dayKey } from "@/plan";
import { update, type State, type Win } from "@/store";

const KEEP = 4000; // years of them

export const addWin = (text: string, from: Win["from"]) => update((s) => ({ wins: [...(s.wins ?? []), { on: dayKey(), text, from }].slice(-KEEP) }));

// How many on each day, the way the graph reads them.
export const winDays = (wins: Win[]) => wins.reduce<Record<string, number>>((days, w) => ({ ...days, [w.on]: (days[w.on] ?? 0) + 1 }), {});

export const winsThisWeek = (s: State): number => (winBars(winDays(s.wins), dayKey(), "week") as { n: number }[]).reduce((n, b) => n + b.n, 0);
export const winsToday = (s: State) => s.wins.filter((w) => w.on === dayKey());

const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];
export const inWords = (n: number) => WORDS[n] ?? String(n);

export function whenWas(on: string): string {
  const days = Math.round((new Date(`${dayKey()}T12:00:00`).getTime() - new Date(`${on}T12:00:00`).getTime()) / 864e5);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  const d = new Date(`${on}T12:00:00`);
  return days < 7 ? d.toLocaleDateString("en-US", { weekday: "long" }) : d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

// Ones that happen out in the world. First how they'd say it, then how it's kept.
export const OWN: [string, string][] = [
  ["Said my name", "You said your name"], ["Asked a question", "You asked a question"],
  ["Ordered for myself", "You ordered for yourself"], ["Made the call", "You made the call"],
  ["Stayed with a word", "You stayed with a word"], ["Let myself stutter", "You let yourself stutter"],
  ["Spoke up first", "You spoke up first"], ["Told someone I stutter", "You told someone you stutter"],
];
