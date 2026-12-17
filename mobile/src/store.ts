// Everything Onset remembers lives in one document on the phone. Nothing here
// leaves the device, and erasing it is one call.
import { useSyncExternalStore } from "react";
import { readValue, removeValue, writeValue } from "@/kv";
import { emptyProfile, type FaceCalib, type Profile } from "@/engine/analysis";
import { DEFAULT_LENGTH, type Length } from "@/lines";

export type Standing = "Fine" | "Hard" | "Avoid";

export type Rung = { id: string; title: string; avoid: boolean; tries: number };

export type RealThing = {
  rungId: string | null;
  what: string;
  where: string;
  when: string;
  predicted: string;
  sure: string;
  how: string;
  setOn: string;
};

export type Report = {
  on: string;
  what: string;
  rungId: string | null;
  went: "yes" | "part" | "no";
  happened?: "no" | "some" | "fine" | "hard";
  meant?: "yes" | "swap" | "other";
  why?: string;
  predicted?: string; // what they thought would happen, from before
  sure?: string; // how sure they were of it
  how?: string; // how they meant to do it
};

export type Kept = { line: string; on: string };

export type CheckIn = { on: string; heldBack: number; rating: number; days: number; next: string };

// One row per day with Practice in it. Lines counts every line said out loud;
// the onset and target counts come only from turns on the record.
// `meter` is which version of the onset measure counted them (tracking.ts).
export type DayLog = { day: string; lines: number; checked: number; gentle: number; hard: number; errors: Record<string, number>; meter?: number };

// Their own read at the end of a session or a rehearsal. The app can't hear a
// word that was swapped or left out, so this is the only record of it.
export type Read = { on: string; from: "practice" | "rehearsal"; meant: "yes" | "most" | "swap"; self?: "yes" | "part" | "no" };

// A line whose word they told us they changed. It comes back in a later session
// until they've said it with the word in it.
export type Changed = { line: string; word: string; on: string };

// How many words to look at again after a run: two, one, or none. The numbers are
// from when this was how often a line got a note, so nobody's choice changed.
export type NoteEvery = 1 | 3 | 0;


// Lifetime effort counts. They only go up, and none of them count fluency.
export type Totals = { lines: number; gentle: number; onPurpose: number; lengths: number[] };

// What a Practice turn shows under the spoken note.
// Parts of the screen after each line. The person hides what they don't want.
export type AfterKey = "say" | "marked" | "labels" | "tip";

// A line they say in real life: their name, their order, how they answer the phone.
export type MyLine = { id: string; text: string; on: string };

// How a run was, in their words. It sets how long tomorrow's lines are.

// A little win: something they did, in plain words. Never about how it sounded.
export type Win = { on: string; text: string; from: "practice" | "added" | "real" | "checkin" };

// One check-in: eight answers from 0 to 10, null for one they skipped (server/checkin.mjs).
export type Check = { on: string; answers: (number | null)[] };

export type State = {
  schema: number; // bumped when saved data needs bringing up to date, in load()
  setupDone: boolean;
  word: "stutter" | "stammer" | "none" | "";
  background: string[];
  since: string;
  situations: Record<string, Standing>;
  goal: string;
  cue: string;
  place: string;
  days: number;
  remindMinute: number; // minutes after midnight
  remindersOn: boolean;
  reminderLine: string;
  badWeekNote: string;
  quietPlan: "less" | "same" | "off";
  ladder: Rung[];
  real: RealThing | null;
  reports: Report[];
  sessions: string[]; // one date per finished session
  comebacks: number;
  kept: Kept[];
  checkIns: CheckIn[]; // the weekly one from before 1.4, kept but no longer shown
  profile: Profile;
  tomorrowLines: string[];
  deviceId: string;
  voice: string;
  voiceOn: boolean;
  offRecord: boolean;
  lineLength: Length; // Practice line length, 0 one word to 4 a few sentences
  faceOn: boolean; // camera in Practice, off until they turn it on
  log: DayLog[];
  totals: Totals;
  sessionLines: number; // lines in a planned session, 4 to 16
  hideAfter: AfterKey[]; // parts of the after-line screen turned off
  faceCalib: FaceCalib | null; // what the camera has learned about this face, as numbers
  myLines: MyLine[]; // their own lines, newest first
  mixMine: boolean; // two of their lines close out a planned session
  focus: string[]; // starting sounds they chose to practice, empty for the everyday mix
  madeLines: Record<string, string[]>; // lines Claude wrote for a set of sounds at a length, not yet said
  madeUsed: string[]; // the last written lines they said, so new ones don't repeat them
  hardSounds: string[]; // starting sounds they marked as hard for them
  reads: Read[];
  changed: Changed[];
  noteEvery: NoteEvery;
  fadeOffered: boolean; // the one offer to hear less often has been made
  rehearsals: number; // rehearsed conversations finished
  reduceMotion: boolean;
  appearance: "" | "light" | "dark";
  praised: Record<string, number>; // how many times each kind of praise has been said, so lines rotate
  wins: Win[]; // oldest first
  checks: Check[]; // oldest first
  said: Record<string, number>; // bank lines already said, by id, and when
  use: { line: string; on: string } | null; // a line from practice to say for real today
  reclaimed: string[]; // words they used to swap and then said
  stayed: number; // times they got stuck and finished it
  wentBack: number; // times they went back for a word
  lastShape: number[]; // the last line they said, as their voice drew it
  name: string; // what they call themselves, for the lines that need it
  voiceUsual: number; // how loud their voice usually reaches the mic, for the scale of the voice line
};

const KEY = "onset.state";
const COPY = "onset.state.copy"; // yesterday's document, or the last good one
const COPY_DAY = "onset.state.copy.day";
const BROKEN = "onset.state.broken"; // a document that couldn't be read, kept for a fix
const SCHEMA = 3;

const blank = (): State => ({
  schema: SCHEMA,
  setupDone: false,
  word: "",
  background: [],
  since: "",
  situations: {},
  goal: "",
  cue: "",
  place: "",
  days: 4,
  remindMinute: 7 * 60 + 40,
  remindersOn: true,
  reminderLine: "",
  badWeekNote: "",
  quietPlan: "less",
  ladder: [],
  real: null,
  reports: [],
  sessions: [],
  comebacks: 0,
  kept: [],
  checkIns: [],
  profile: emptyProfile(),
  tomorrowLines: [],
  deviceId: "",
  voice: "luna",
  voiceOn: true,
  offRecord: false,
  lineLength: DEFAULT_LENGTH,
  faceOn: false,
  log: [],
  totals: { lines: 0, gentle: 0, onPurpose: 0, lengths: [0, 0, 0, 0, 0] },
  sessionLines: 8,
  hideAfter: [],
  faceCalib: null,
  myLines: [],
  mixMine: true,
  focus: [],
  madeLines: {},
  madeUsed: [],
  hardSounds: [],
  reads: [],
  changed: [],
  noteEvery: 1,
  fadeOffered: false,
  rehearsals: 0,
  reduceMotion: false,
  appearance: "",
  praised: {},
  wins: [],
  checks: [],
  said: {},
  use: null,
  reclaimed: [],
  stayed: 0,
  wentBack: 0,
  lastShape: [],
  name: "",
  voiceUsual: 0,
});

const peek = (key: string) => {
  try {
    return readValue(key);
  } catch {
    return null;
  }
};
const keep = (key: string, value: string) => {
  try {
    writeValue(key, value);
  } catch {
    // a copy that can't be written must never stop the app
  }
};

// A saved document brought up to date, or null when it isn't one.
function read(text: string | null): State | null {
  if (!text) return null;
  try {
    const saved = JSON.parse(text) as Partial<State> | null;
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) return null;
    const s: State = { ...blank(), ...saved };
    // A list that came back as something else would break every screen that maps it.
    const fresh = blank();
    for (const k of Object.keys(fresh) as (keyof State)[]) {
      if (Array.isArray(fresh[k]) && !Array.isArray(s[k])) Object.assign(s, { [k]: fresh[k] });
    }
    // Win count starts from what they had already done, not from zero.
    if ((saved.schema ?? 1) < 3 && !s.wins.length) {
      s.wins = [
        ...s.sessions.map((on): Win => ({ on, text: "You practiced", from: "practice" })),
        ...s.reports.filter((r) => r.went !== "no").map((r): Win => ({ on: r.on, text: `You did it: ${r.what}`, from: "real" })),
      ].sort((a, b) => (a.on < b.on ? -1 : 1));
    }
    s.schema = SCHEMA;
    return s;
  } catch {
    return null;
  }
}

const today = () => new Date().toDateString();

// The day's first good read is copied aside, so a document that gets damaged
// later costs a day at most. One that can't be read is set aside, never written
// over, and the copy takes its place.
function load(): State {
  const text = peek(KEY);
  const now = read(text);
  if (now) {
    if (now.setupDone && peek(COPY_DAY) !== today()) {
      keep(COPY, text!);
      keep(COPY_DAY, today());
    }
    return now;
  }
  if (text) keep(BROKEN, text);
  return read(peek(COPY)) ?? blank();
}

let state = load();
const listeners = new Set<() => void>();

export const getState = () => state;

export function update(change: Partial<State> | ((s: State) => Partial<State>)) {
  const patch = typeof change === "function" ? change(state) : change;
  state = { ...state, ...patch };
  writeValue(KEY, JSON.stringify(state));
  listeners.forEach((l) => l());
}

export function eraseEverything() {
  for (const key of [KEY, COPY, COPY_DAY, BROKEN]) removeValue(key);
  state = blank();
  listeners.forEach((l) => l());
}

// Everything worth moving to another phone, as text. The id that counts
// requests stays behind, so each phone has its own.
export function copyOut(): string {
  const { profile, deviceId: _id, madeLines: _made, ...rest } = state;
  return JSON.stringify({ ...rest, pattern: profile });
}

// Brings a saved copy back. False when the text isn't one of ours, and then
// nothing on the phone has changed.
export function copyIn(text: string): boolean {
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
  } catch {
    return false;
  }
  if (!raw || raw.setupDone !== true || !Array.isArray(raw.sessions) || !Array.isArray(raw.ladder)) return false;
  const { pattern, ...rest } = raw;
  const next = read(JSON.stringify({ ...rest, ...(pattern && typeof pattern === "object" ? { profile: pattern } : {}) }));
  if (!next) return false;
  state = { ...next, deviceId: state.deviceId };
  writeValue(KEY, JSON.stringify(state));
  listeners.forEach((l) => l());
  return true;
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

export function useStore<T>(pick: (s: State) => T): T {
  return useSyncExternalStore(subscribe, () => pick(state));
}

export function deviceId(): string {
  if (!state.deviceId) {
    update({ deviceId: `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}` });
  }
  return state.deviceId;
}
