// The plan is ordinary code, so an SLP can read it and a model can't quietly
// invent a hard week. Claude only writes the words. See design/UX-SPEC.md, section 6.
import { initialSound, snapshot } from "@/engine/analysis";
import { BANKS, DEFAULT_LENGTH, fits, SOUND_GROUPS, type Length } from "@/lines";
import { madeFor } from "@/made-lines";
import type { Report, Rung, Standing, State } from "@/store";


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

// Claude's lines from the last session when they fit the chosen length, then
// lines of that length that open on this person's hot sounds, then a rotation
// through the bank by date. Lines in `skip` were already said this session.
export function todaysLines(s: State, count = s.sessionLines ?? 8, length: Length = s.lineLength ?? DEFAULT_LENGTH, skip: string[] = []): string[] {
  if (s.focus?.length) return focusedLines(s, count, length, skip);
  const bank = BANKS[length];
  const out = s.tomorrowLines.filter((l) => fits(l, length) && !skip.includes(l)).slice(0, count);
  const seed = new Date().getDate() + s.sessions.length;
  const rotated = [...bank.slice(seed % bank.length), ...bank.slice(0, seed % bank.length)];
  const hot = hotSounds(s);
  const opensOnHot = rotated.filter((l) => hot.includes(initialSound(l.split(" ")[0])));
  for (const line of [...opensOnHot, ...rotated]) {
    if (out.length >= count) break;
    if (!out.includes(line) && !skip.includes(line)) out.push(line);
  }
  return out;
}

// With sounds chosen: lines that open on one of them, in the day's rotation,
// then lines where they come up most often, then the rest so a session is
// never short. Claude's suggestions only make it in if they fit the focus.
function focusedLines(s: State, count: number, length: Length, skip: string[]): string[] {
  const focus = new Set(s.focus);
  const bank = BANKS[length];
  const seed = new Date().getDate() + s.sessions.length;
  const rotated = [...bank.slice(seed % bank.length), ...bank.slice(0, seed % bank.length)];
  // Lines written for exactly these sounds come first; the bank fills in.
  const pool = [...madeFor(s, length), ...s.tomorrowLines.filter((l) => fits(l, length)), ...rotated].filter((l, i, all) => all.indexOf(l) === i && !skip.includes(l));
  const share = (line: string) => {
    const words = line.split(/\s+/).filter(Boolean);
    return words.filter((w) => focus.has(initialSound(w))).length / words.length;
  };
  const opens = pool.filter((l) => focus.has(initialSound(l.split(/\s+/)[0])));
  const inside = pool
    .filter((l) => !opens.includes(l) && share(l) > 0)
    .sort((a, b) => share(b) - share(a));
  const rest = pool.filter((l) => !opens.includes(l) && !inside.includes(l));
  return [...opens, ...inside, ...rest].slice(0, count);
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

const wentLately = (reports: Report[]) => reports.slice(-2).filter((r) => r.went === "yes").length;

// Stretch, Hold, or Ease. The app suggests and the person decides.
export function suggestNextWeek(s: State, heldBack: number): "stretch" | "hold" | "ease" {
  const backedOut = s.reports.slice(-2).filter((r) => r.why === "backed").length;
  const before = s.checkIns[s.checkIns.length - 1]?.heldBack;
  const rose = before === undefined ? 0 : heldBack - before;
  if (rose >= 2 || heldBack >= 7 || backedOut >= 2) return "ease";
  if (wentLately(s.reports) === 2 && rose <= 0) return "stretch";
  return "hold";
}

export function checkInDue(s: State) {
  const last = s.checkIns[s.checkIns.length - 1];
  if (last && thisWeek(last.on)) return false;
  return new Date().getDay() === 0 || (s.sessions.length > 0 && !thisWeek(s.sessions[s.sessions.length - 1]));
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
