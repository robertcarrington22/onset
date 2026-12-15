// The recorder behind Settings, used to teach the detector what real hard
// starts, blocks and pauses look like. Each take is one line in a file on this
// phone, with the sound, the face numbers and what the app made of it. It goes
// nowhere until it's shared by hand. eval/real-score.mjs reads it.
import { File, Paths } from "expo-file-system";
import OnsetMic from "../../modules/onset-mic";
import { analyze } from "./acoustics";
import { readRecording, transcribe } from "./api";
import { faceWanted, startFace, stopFace, cancelFace } from "./face";
import { drop, micReady, stopMic } from "./listen";
import { samplesFrom } from "./wav";

const file = () => new File(Paths.document, "onset-lab.jsonl");

let camera: Promise<boolean> | null = null;

export async function startTake(): Promise<boolean> {
  if (!(await micReady())) return false;
  await OnsetMic.start();
  camera = faceWanted() ? startFace() : null;
  return true;
}

export async function dropTake() {
  await OnsetMic.cancel();
  const pending = camera;
  camera = null;
  cancelFace();
  void pending?.then(cancelFace);
}

// Saves one take. The words are fetched if there's a connection, and the file
// is worth keeping without them.
export async function saveTake(kind: string, line: string): Promise<"saved" | "saved without words" | "nothing"> {
  const pending = camera;
  camera = null;
  const face = pending && (await pending) ? await stopFace() : null;
  const uri = await stopMic();
  if (!uri) return "nothing";
  try {
    const bytes = await readRecording(uri);
    const heard = await transcribe(bytes).catch(() => null);
    const acoustic = analyze(samplesFrom(bytes));
    const row = { kind, line, at: new Date().toISOString(), text: heard?.text ?? null, words: heard?.words ?? null, acoustic, face, wav: await new File(uri).base64() };
    const out = file();
    if (!out.exists) out.create();
    out.write(`${JSON.stringify(row)}\n`, { append: true });
    return heard ? "saved" : "saved without words";
  } finally {
    drop(uri);
  }
}

export const labFile = () => (file().exists ? file().uri : null);

export const clearLab = () => {
  if (file().exists) file().delete();
};
