import { requireNativeModule } from "expo";

export type Permission = "granted" | "denied" | "undetermined";

interface OnsetMicModule {
  permission(): Promise<Permission>;
  requestPermission(): Promise<boolean>;
  start(): Promise<string>;
  stop(): Promise<string | null>;
  cancel(): Promise<void>;
  play(uri: string): Promise<boolean>;
  stopPlaying(): Promise<void>;
}

export default requireNativeModule<OnsetMicModule>("OnsetMic");
