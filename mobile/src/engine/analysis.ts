// A typed door onto the shared engine in ./shared, which is plain JavaScript
// copied from server/ by scripts/sync-engine.mjs.
import "./polyfill";
import { alignWords, analyzeTurn, initialSound as soundOf } from "./shared/analyze.mjs";
import { joinAcoustic, withSound } from "./shared/targets.mjs";
import { learnFace as learnFaceFrom } from "./shared/face.mjs";
import { emptyProfile as blankProfile, profileSnapshot, soundRecord as recordOf, updateProfile } from "./shared/profile.mjs";
import { practicePlan } from "./shared/advice.mjs";

export type Word = { text: string; start: number; end: number; prob?: number };

export type StutterEvent = {
  type: "block" | "prolongation" | "sound_repetition" | "word_repetition" | "interjection";
  index: number;
  word: string;
  sound: string;
  cls: string;
  position: string;
  confidence: number;
  gap?: number;
  duration?: number;
  times?: number;
  phrase?: string; // a few words said again, for a phrase repetition
  source?: "sound" | "face";
  seen?: boolean; // the camera saw a held, pressed or tense face here
  sure?: boolean; // the camera was sure enough to call it a block plainly
  pressed?: boolean;
  tense?: boolean;
  eyes?: boolean; // eyes shut and held
  tremor?: boolean; // lips or jaw shook
  away?: boolean; // head or eyes turned away
  loose?: boolean; // the camera saw a loose face, so it was likelier a pause
  face?: FaceStats; // what the camera read in this stretch
};

// The camera's readings for one stretch, from server/face.mjs.
export type FaceStats = { held: number; motion: number; pressedShare: number; tenseShare: number; pressedPeak: number; tensePeak: number; covered: number };

export type FaceStretch = { index: number; word: string; start: number; end: number; flagged: boolean; stats: FaceStats; leadIn?: boolean };

// What the camera has learned about this person's face, from server/face.mjs.
export type FaceReading = { motion: number; pressed: number; tense: number };
export type FaceCalib = { pauses: FaceReading[]; blocks: FaceReading[] };

export type WordInfo = { index: number; raw: string; word: string; sound: string; cls: string; phraseInitial: boolean };

export type TargetError = { type: string; t: number; confidence: number; index: number | null; word: string | null };

export type Targets = {
  errors: TargetError[];
  onsets: { gentle: number; hard: number; between: number; checked: number };
  phrases: number;
  skipped: string | null;
  pace?: { sps: number | null; phrases: { start: number; end: number; sps: number }[] }; // syllables a second
  say: string;
};

export type Analysis = {
  events: StutterEvent[];
  wordInfo: WordInfo[];
  summary: {
    words: number;
    wordsPerMinute: number;
    longestPause: number;
    events: number;
    eventsPer100Words: number;
    byType: Record<string, number>;
  };
  targets?: Targets;
  faceCheck?: { stretches: FaceStretch[]; calibrated: boolean; seen?: number }; // only when the camera was on; seen is the share of speaking time the face was in view
};

export type Ranked = { key: string; rate: number; exposures: number };

export type Snapshot = {
  turns: number;
  emaEventsPer100: number | null;
  trend: string;
  hotSounds: Ranked[];
  hotClasses: Ranked[];
  byPosition: Ranked[];
  byType: Record<string, number>;
  targets: Ranked[];
  hardOnsetSounds: Ranked[];
};

export type Coach = {
  noticed: string;
  pattern: string;
  drill: { title: string; why: string; technique: string; minutes: number; instructions: string; lines: string[] };
  caution: string;
};

// The whole session for the closing note, so it isn't only about the hardest line.
export type SessionSummary = { lines: number; clear: number; again: number; gentle: number; starts: number; found: Record<string, number>; changed: string[]; kept: string[] };

export type Profile = Record<string, unknown>;

export const emptyProfile = (): Profile => blankProfile();

export const snapshot = (profile: Profile): Snapshot => profileSnapshot(profile);

export const initialSound = (word: string): string => soundOf(word).sound;

// Every starting sound heard so far: lifetime words and events, and the recent rate.
export type SoundRow = { key: string; words: number; events: number; now: number | null };
export const soundRecord = (profile: Profile): SoundRow[] => recordOf(profile);

// Which sounds to work on and one technique to try, from the record and their marks.
export type Plan = { sounds: string[]; technique: string; name: string; how: string; why: string; because: string };
export const planFor = (profile: Profile, marked: string[]): Plan | null => practicePlan(profileSnapshot(profile), marked);

export const learnFrom = (profile: Profile, analysis: Analysis): Profile => updateProfile(profile, analysis);

// One Practice turn, measured here on the phone.
export function judge(text: string, words: Word[], acoustic: unknown, stretching: boolean, face: unknown = null, faceCalib: FaceCalib | null = null): Analysis {
  const fromWords = analyzeTurn({ text, words: alignWords(words, acoustic as never) as never[], recordingStart: 0 });
  return withSound(fromWords, joinAcoustic([{ acoustic, shift: 0 }]), { stretching, face, faceCalib });
}

// Folds a turn into what the camera knows about this person's pauses and
// blocks. Turns stretched on purpose teach it nothing.
export const learnFace = (calib: FaceCalib | null, analysis: Analysis, stretching: boolean): FaceCalib | null =>
  analysis.faceCheck && !stretching ? (learnFaceFrom(calib, analysis) as FaceCalib) : calib;
