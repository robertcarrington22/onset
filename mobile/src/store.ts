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
};

export type Kept = { line: string; on: string };

export type CheckIn = { on: string; heldBack: number; rating: number; days: number; next: string };

// One row per day with Practice in it. Lines counts every line said out loud;
// the onset and target counts come only from turns on the record.
export type DayLog = { day: string; lines: number; checked: number; gentle: number; hard: number; errors: Record<string, number> };

// What the Progress tab shows, chosen by the person. Order is fixed.
export type CardKey = "week" | "milestones" | "targets" | "done" | "real" | "heldBack" | "sounds" | "kept";

// Lifetime effort counts. They only go up, and none of them count fluency.
export type Totals = { lines: number; gentle: number; onPurpose: number; lengths: number[] };

// What a Practice turn shows under the spoken note.
// Parts of the screen after each line. The person hides what they don't want.
export type AfterKey = "say" | "marked" | "labels" | "tip";

// A line they say in real life: their name, their order, how they answer the phone.
export type MyLine = { id: string; text: string; on: string };

export type State = {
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
  checkIns: CheckIn[];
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
  milestonesSeen: string[]; // milestone ids already shown at a session end
  sessionLines: number; // lines in a planned session, 4 to 16
  cards: CardKey[];
  hideAfter: AfterKey[]; // parts of the after-line screen turned off
  faceCalib: FaceCalib | null; // what the camera has learned about this face, as numbers
  myLines: MyLine[]; // their own lines, newest first
  mixMine: boolean; // two of their lines close out a planned session
  focus: string[]; // starting sounds they chose to practice, empty for the everyday mix
  madeLines: Record<string, string[]>; // lines Claude wrote for a set of sounds at a length, not yet said
  madeUsed: string[]; // the last written lines they said, so new ones don't repeat them
  hardSounds: string[]; // starting sounds they marked as hard for them
  reduceMotion: boolean;
  appearance: "" | "light" | "dark";
};

const KEY = "onset.state";

const blank = (): State => ({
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
  milestonesSeen: [],
  sessionLines: 8,
  cards: ["week", "milestones", "targets", "done", "real", "heldBack"],
  hideAfter: [],
  faceCalib: null,
  myLines: [],
  mixMine: true,
  focus: [],
  madeLines: {},
  madeUsed: [],
  hardSounds: [],
  reduceMotion: false,
  appearance: "",
});

function load(): State {
  try {
    const saved = readValue(KEY);
    if (saved) return { ...blank(), ...(JSON.parse(saved) as Partial<State>) };
  } catch {
    // an unreadable document starts over rather than stopping the app
  }
  return blank();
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
  removeValue(KEY);
  state = blank();
  listeners.forEach((l) => l());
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
