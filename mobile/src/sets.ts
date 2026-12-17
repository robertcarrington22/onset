// What Practice offers besides sounds. Each set says what it is in one line, shows
// its lines before the mic is on, and leaves a little win named for it.
import { fromBank, PLACE } from "@/bank";
import { lineId } from "@/engine/shared/pick.mjs";
import { SOUND_GROUPS } from "@/lines";
import type { State } from "@/store";

export const ALL_SOUNDS = SOUND_GROUPS.flatMap((g) => g.sounds);
export type SetKey = keyof typeof PLACE | "name" | "swap" | "open" | "onpurpose" | "telling" | "mix";
// own: said in their own words, so nothing is compared with what's on screen.
// unmeasured: stuttering on purpose is never listened to for stuttering.
export type PracticeSet = { title: string; note: string; lines: string[]; win: string; own?: boolean; unmeasured?: boolean };

export const EVERYDAY: { key: keyof typeof PLACE; title: string; note: string; win: string }[] = [
  { key: "order", title: "Ordering", note: "Counters, cafés, restaurants", win: "You practiced ordering" },
  { key: "phone", title: "On the phone", note: "Start before you feel ready", win: "You practiced picking up the phone" },
  { key: "meet", title: "Meeting people", note: "Hellos and small talk", win: "You practiced saying hello" },
  { key: "work", title: "At work", note: "Meetings, updates, asking", win: "You practiced for work" },
  { key: "shop", title: "Shops and returns", note: "Finding things, sending them back", win: "You practiced for the shops" },
  { key: "help", title: "Asking for help", note: "Directions, favors, questions", win: "You practiced asking for help" },
  { key: "doctor", title: "Doctors", note: "Appointments and answers", win: "You practiced for the doctor" },
];

const QUESTIONS = [
  "What did you do this weekend", "What are you good at", "Where did you grow up", "What’s annoying you lately", "What’s the best meal you’ve had", "Who do you call first with good news",
  "What would you do with a free week", "What’s a place you’d go back to", "What did you want to be as a kid", "What’s your morning like", "What’s something you changed your mind about", "What are you looking forward to",
  "What’s the last thing you made", "What’s your neighborhood like", "What would you teach someone", "What’s a small thing that made today better", "What’s a movie you’d watch again", "What’s the story behind your name",
  "What’s the hardest part of your job", "Who taught you something that stuck", "What’s a rule you’d get rid of", "What do people get wrong about you", "What’s the best advice you ignored", "What’s on your list for tomorrow",
];
const TELLING = [
  "Give me a second, I stutter", "Keep going, I stutter but I’m listening", "Heads up, I stutter", "I stutter, and I’ll get there", "I stutter, so this might take me longer", "You’ll hear me stutter, that’s normal for me",
  "I stutter, you don’t need to finish my words", "Before I start, I stutter", "That was a stutter, not a bad line", "I stutter more on the phone", "I have a stutter, ask me anything", "My stutter’s loud today, bear with me",
];

// The ones not said yet, then the ones said longest ago. Settled until one is said.
const freshest = (s: State, all: string[], n: number) => [...all].sort((a, b) => (s.said[lineId(a)] ?? 0) - (s.said[lineId(b)] ?? 0)).slice(0, n);

export function practiceSet(s: State, key: SetKey): PracticeSet {
  const place = EVERYDAY.find((e) => e.key === key);
  if (place) return { title: place.title, note: place.note, win: place.win, lines: fromBank(s, { sounds: ALL_SOUNDS, length: 2, count: 6, place: PLACE[place.key] }).lines };
  const me = s.name.trim();
  if (key === "name") {
    const d = me[0]?.toUpperCase() ?? "";
    return { title: "Your name", note: "The one word you can’t swap", win: "You said your name", lines: me ? [me, `Hi, I’m ${me}`, `${me}, with ${"AEFHILMNORSX".includes(d) ? "an" : "a"} ${d}`, `It’s under ${me}`, `${me}, nice to meet you`] : [] };
  }
  if (key === "swap") {
    return { title: "Words you swap", note: "Say it in a line and it’s yours again", win: "You said a word you used to swap", lines: s.changed.map((x) => x.line).slice(0, 8) };
  }
  if (key === "open") return { title: "Questions", note: "No script. Say whatever comes", win: "You answered without a script", own: true, lines: freshest(s, QUESTIONS, 4) };
  if (key === "telling") return { title: "Telling people", note: "Say it plainly. No sorry", win: "You practiced telling someone you stutter", lines: freshest(s, TELLING, 4) };
  if (key === "onpurpose") {
    const words = [...(me ? [me] : []), ...fromBank(s, { sounds: s.focus.length ? s.focus : ["p", "s", "m", "k"], length: 0, count: 4 }).lines].slice(0, 4);
    const ask = [(w: string) => `Repeat the start of ${w}`, (w: string) => `Hold the start of ${w}`, (w: string) => `Stop before ${w}, then go`, (w: string) => `${w}, any way you like`];
    return { title: "On purpose", note: "Make it sound like yours", win: "You stuttered on purpose", own: true, unmeasured: true, lines: words.map((w, i) => ask[i](w)) };
  }
  return { title: "Mix it up", note: "A bit of everything", win: "You practiced a mix", lines: fromBank(s, { sounds: ALL_SOUNDS, length: s.lineLength, count: s.sessionLines }).lines };
}
