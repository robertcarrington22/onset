// The camera half of a Practice turn. It runs only when the person turned it on
// in Settings, only in Practice, and never off the record. Talk has no path here.
import OnsetFace, { type FaceRows } from "../../modules/onset-face";
import { getState } from "@/store";

export const faceSupported = () => {
  try {
    return OnsetFace.supported();
  } catch {
    return false;
  }
};

// Asked when they turn the camera on, never before.
export async function faceAllowed(): Promise<boolean> {
  const now = await OnsetFace.permission();
  if (now === "undetermined") return OnsetFace.requestPermission();
  return now === "granted";
}

export const faceWanted = () => {
  const s = getState();
  return s.faceOn && !s.offRecord && faceSupported();
};

// A camera that won't start leaves the turn on the mic alone.
export async function startFace(): Promise<boolean> {
  try {
    return await OnsetFace.start();
  } catch {
    return false;
  }
}

export async function stopFace(): Promise<FaceRows | null> {
  try {
    const got = await OnsetFace.stop();
    return got.rows.length ? got : null;
  } catch {
    return null;
  }
}

// One line ends and the next begins without the camera stopping.
export async function nextFace(): Promise<FaceRows | null> {
  try {
    const got = await OnsetFace.next();
    return got.rows.length ? got : null;
  } catch {
    return null;
  }
}

export const cancelFace = () => {
  void OnsetFace.cancel().catch(() => {});
};
