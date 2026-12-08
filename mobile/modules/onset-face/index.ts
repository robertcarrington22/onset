import { requireNativeModule } from "expo";

export type Permission = "granted" | "denied" | "undetermined";

// Blendshape rows: [seconds since start, tracked 1 or 0, ...one value per key].
export type FaceRows = { keys: string[]; rows: number[][] };

interface OnsetFaceModule {
  supported(): boolean;
  permission(): Promise<Permission>;
  requestPermission(): Promise<boolean>;
  start(): Promise<boolean>;
  stop(): Promise<FaceRows>;
  cancel(): Promise<void>;
}

export default requireNativeModule<OnsetFaceModule>("OnsetFace");
