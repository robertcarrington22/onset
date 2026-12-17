// The plan is ordinary code, so an SLP can read it and a model can't quietly
// invent a hard week. Claude only writes the words. See design/UX-SPEC.md, section 6.
import { initialSound, snapshot } from "@/engine/analysis";
import { fromBank } from "@/bank";
import { DEFAULT_LENGTH, fits, SOUND_GROUPS, type Length } from "@/lines";
import { madeFor } from "@/made-lines";
import type { Rung, Standing, State } from "@/store";


export const dayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// Monday is the first day of the week, so a check-in on Sunday closes it.
export function weekStart(d = new Date()) {
  const start = new Date(d);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  return start;
}

const thisWeek = (day: string) => new Date(`${day}T12:00:00`) >= weekStart();

export const daysThisWeek = (s: State) => new Set(s.sessions.filter(thisWeek)).size;

export const practicedToday = (s: State) => s.sessions.includes(dayKey());

// Finishing any session, however small. A gap of a week or more counts as
// coming back, which is a number that only goes up.
export function sessionPatch(s: State): Partial<State> {
  const today = dayKey();
  const last = s.sessions[s.sessions.length - 1];
  const gap = last ? (Date.now() - new Date(`${last}T12:00:00`).getTime()) / 864e5 : 0;
  return {
    sessions: [...s.sessions, today],
    comebacks: gap >= 7 ? s.comebacks + 1 : s.comebacks,
  };
}

export function daysSoFar(n: number) {
  if (n === 0) return "A new week.";
  const words = ["", "One day", "Two days", "Three days", "Four days", "Five days", "Six days", "Seven days"];
  return `${words[n]} so far this week.`;
}

export function hotSounds(s: State): string[] {
  return snapshot(s.profile).hotSounds.slice(0, 2).map((h) => h.key);
}

const UNITS = ["single words", "short phrases", "lines", "long sentences", "short paragraphs"];

export const COUNT = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen"];

const listed = (items: string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`);

// "plosives and s": whole groups by name, odd sounds by themselves.
export function focusLabel(focus: string[]) {
  const on = new Set(focus);
  const parts: string[] = [];
  for (const g of SOUND_GROUPS) {
    const picked = g.sounds.filter((x) => on.has(x));
    if (!picked.length) continue;
    if (picked.length === g.sounds.length) parts.push(g.name.toLowerCase());
    else parts.push(...picked);
  }
  return listed(parts);
}

export function warmUpLabel(s: State) {
  const hot = hotSounds(s);
  const unit = UNITS[s.lineLength ?? DEFAULT_LENGTH];
  const n = COUNT[s.sessionLines ?? 8] ?? String(s.sessionLines);
  const mine = mixesMine(s) ? `, ${Math.min(2, s.myLines.length) === 1 ? "one" : "two"} of them yours` : "";
  if (s.focus?.length) return `${n} ${unit} on ${focusLabel(s.focus)}${mine}`;
  if (hot.length === 2) return `${n} ${unit} with your ${hot[0]} and ${hot[1]} starts${mine}`;
  if (hot.length === 1) return `${n} ${unit} with your ${hot[0]} starts${mine}`;
  return `${n} everyday ${unit}${mine}`;
}

const mixesMine = (s: State) => s.mixMine !== false && (s.myLines ?? []).length > 0 && (s.sessionLines ?? 8) >= 4;

// Up to two of their own lines close out a planned session, rotating by day, so
// practice ends on words they actually say. They aren't fitted to the line
// length: their line is their line.
export function withMine(s: State, lines: string[]): string[] {
  if (!mixesMine(s)) return lines;
  const mine = s.myLines.map((l) => l.text).filter((l) => !lines.includes(l));
  if (!mine.length) return lines;
  const seed = (new Date().getDate() + s.sessions.length) % mine.length;
  const pick = [...mine.slice(seed), ...mine.slice(0, seed)].slice(0, 2);
  return [...lines.slice(0, lines.length - pick.length), ...pick];
}

// What to say next, always something they haven't said. Claude's lines from the last
// session come first when they fit, then the bank: the sounds they picked, or a mix
// that leans on the ones that show up for them. Written lines wait until the bank
// runs low. Lines in `skip` were already said or passed over this session.
export function todaysLines(s: State, count = s.sessionLines ?? 8, length: Length = s.lineLength ?? DEFAULT_LENGTH, skip: string[] = []): string[] {
  const picked = s.focus?.length ? s.focus : null;
  const on = new Set(picked ?? []);
  const opens = (l: string) => !picked || on.has(initialSound(l.split(/\s+/)[0]));
  const out = s.tomorrowLines.filter((l) => fits(l, length) && opens(l) && !skip.includes(l)).slice(0, Math.min(2, count));
  const { lines, left } = fromBank(s, { sounds: picked ?? mixFor(s), length, count: count - out.length, skip: [...skip, ...out] });
  const made = left < count ? madeFor(s, length).filter((l) => !skip.includes(l)).slice(0, count - out.length) : [];
  return [...out, ...made, ...lines].slice(0, count);
}

// Six sounds for the day: up to two that show up for them, then whoever's turn it is.
function mixFor(s: State): string[] {
  const hot = hotSounds(s);
  const all = SOUND_GROUPS.flatMap((g) => g.sounds).filter((x) => !hot.includes(x) && x !== "z");
  const from = (new Date().getDate() * 7 + s.sessions.length * 5) % all.length;
  return [...hot, ...Array.from({ length: 6 - hot.length }, (_, i) => all[(from + i * 5) % all.length])];
}

const RANK: Record<Standing, number> = { Avoid: 0, Hard: 1, Fine: 2 };

// Only what they rated goes on, so nothing they skipped gets suggested. If they
// skipped the lot, they still get a ladder to edit.
export function seedLadder(situations: string[], standing: Record<string, Standing>): Rung[] {
  const rated = situations.some((title) => standing[title]);
  return situations
    .map((title, i) => ({ title, i, st: standing[title] }))
    .filter(({ st }) => st || !rated)
    .sort((a, b) => (a.st ? RANK[a.st] : 1.5) - (b.st ? RANK[b.st] : 1.5) || a.i - b.i)
    .map(({ title, i, st }) => ({ id: `s${i}`, title, avoid: st === "Avoid", tries: 0 }));
}

export function rungStatus(r: Rung, s: State) {
  if (s.real?.rungId === r.id) return "This week";
  if (r.tries >= 5) return "Regular";
  if (r.tries === 1) return "Tried once";
  if (r.tries > 1) return `Tried ${r.tries} times`;
  return "Not yet";
}

// A week is the agreed sessions plus one real thing. Starts in the easier half;
// a rung marked Avoid isn't suggested in the first two weeks.
export function suggestRung(s: State): Rung | null {
  const firstUse = s.sessions[0] ? new Date(`${s.sessions[0]}T12:00:00`).getTime() : Date.now();
  const earlyWeeks = Date.now() - firstUse < 14 * 864e5;
  const easierHalf = s.ladder.slice(Math.floor(s.ladder.length / 2)).reverse();
  return easierHalf.find((r) => r.tries === 0 && !(earlyWeeks && r.avoid)) ?? easierHalf[0] ?? null;
}

// Due a week after the last one, once they've practiced at all. Never a red dot.
export function checkInDue(s: State) {
  const last = s.checks[s.checks.length - 1];
  if (!last) return s.sessions.length >= 3;
  return Date.now() - new Date(`${last.on}T12:00:00`).getTime() >= 6.5 * 864e5;
}

// "have my coffee" becomes "Coffee, then five minutes." It's what the lock
// screen shows, so it says nothing about what the app is for.
export function reminderFrom(cue: string) {
  const skip = new Set(["have", "get", "finish", "make", "drink", "eat", "pour", "brush", "take", "my", "the", "a", "an", "off", "done", "with"]);
  const words = cue.trim().replace(/[.,]+$/, "").split(/\s+/).filter(Boolean);
  while (words.length > 1 && skip.has(words[0].toLowerCase())) words.shift();
  if (!words.length) return "Five minutes.";
  const start = words.join(" ");
  return `${start[0].toUpperCase()}${start.slice(1)}, then five minutes.`;
}
