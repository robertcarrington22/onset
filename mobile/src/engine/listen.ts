// From the mic to words. Whether a turn is measured is decided here, so a Talk
// turn has no path to the acoustic code at all.
import OnsetMic from "../../modules/onset-mic";
import { analyze } from "./acoustics";
import type { Word } from "./analysis";
import { readRecording, removeFile, transcribe } from "./api";
import { samplesFrom } from "./wav";

export type Heard = { text: string; words: Word[]; acoustic: unknown };

// Asked at the first tap if setup skipped it, never before.
export async function micReady(): Promise<boolean> {
  const now = await OnsetMic.permission();
  if (now === "undetermined") return OnsetMic.requestPermission();
  return now === "granted";
}

const nextFrame = () => new Promise((done) => setTimeout(done, 30));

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
  if (!measure || !words.length) return { text, words, acoustic: null };
  await nextFrame(); // lets the Thinking state draw before the measuring starts
  return { text, words, acoustic: analyze(samplesFrom(bytes)) };
}
