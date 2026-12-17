// From the mic to words. Whether a turn is measured is decided here, so a Talk
// turn has no path to the acoustic code at all.
import OnsetMic from "../../modules/onset-mic";
import { analyzeGently } from "./acoustics";
import type { Word } from "./analysis";
import { readRecording, removeFile, transcribe } from "./api";
import { shapeOf } from "../takes";
import { samplesFrom } from "./wav";

export type Heard = { text: string; words: Word[]; acoustic: unknown; shape: number[]; seconds: number };

// Asked at the first tap if setup skipped it, never before.
export async function micReady(): Promise<boolean> {
  const now = await OnsetMic.permission();
  if (now === "undetermined") return OnsetMic.requestPermission();
  return now === "granted";
}

// Ends the recording and hands over the file. Whoever takes it has to drop it.
export const stopMic = (): Promise<string | null> => OnsetMic.stop();

export const drop = (uri: string | null | undefined) => {
  if (uri) removeFile(uri);
};

// Reads a recording without using it up, so a turn that couldn't reach the
// service can be sent again without being said again.
export async function understand(uri: string, measure: boolean): Promise<Heard> {
  const bytes = await readRecording(uri);
  const { text, words } = await transcribe(bytes);
  const samples = samplesFrom(bytes);
  const drawn = { shape: shapeOf(samples), seconds: samples.length / 16000 };
  if (!measure || !words.length) return { text, words, acoustic: null, ...drawn };
  return { text, words, acoustic: await analyzeGently(samples), ...drawn };
}
