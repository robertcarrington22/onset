import { requireNativeModule } from "expo";

export type Permission = "granted" | "denied" | "undetermined";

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
  play(uri: string): Promise<boolean>;
  stopPlaying(): Promise<void>;
}

export default requireNativeModule<OnsetMicModule>("OnsetMic");
