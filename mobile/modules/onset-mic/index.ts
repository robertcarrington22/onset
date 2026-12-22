import { requireNativeModule } from "expo";

export type Permission = "granted" | "denied" | "undetermined";

export type LineStatus = { source: "wave" | "meter" | "none"; tries: number; trouble: string };

interface OnsetMicModule {
  permission(): Promise<Permission>;
  requestPermission(): Promise<boolean>;
  start(): Promise<string>;
  // Closes this line's file and opens the next with the mic still on. Gives back
  // the file that ended.
  next(): Promise<string | null>;
  stop(): Promise<string | null>;
  cancel(): Promise<void>;
  // Lets the voice line hear the mic. Only does anything while recording.
  showLine(): Promise<void>;
  // What the line followed on its last run: the live feed ("wave"), the recorder's
  // loudness ("meter") or nothing. Not in builds before 6, so call it with `?.`.
  lineStatus?(): Promise<LineStatus>;
  play(uri: string): Promise<boolean>;
  stopPlaying(): Promise<void>;
}

export default requireNativeModule<OnsetMicModule>("OnsetMic");
