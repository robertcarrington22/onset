// Canned answers so every screen can be checked in a browser. The phone build
// never loads this file.
import type { Analysis, Coach, SessionSummary, Snapshot, Word } from "./analysis";
import type { SceneAsk } from "./scene";

export type Message = { role: "user" | "assistant"; content: string };
export type ChatEvent = { type: string; text?: string; error?: string };

const later = (ms: number) => new Promise((done) => setTimeout(done, ms));

const SAMPLE: [string, number, number][] = [
  ["Could", 0.5, 0.8], ["you", 0.85, 1.0], ["check", 3.1, 3.5], ["if", 3.55, 3.7], ["my", 3.75, 3.9],
  ["card", 3.95, 4.3], ["went", 4.35, 4.6], ["through?", 4.65, 5.1],
];

export const readRecording = async (_uri: string) => new Uint8Array(0);
export const removeFile = (_uri: string) => {};
export const saveVoice = (_bytes: Uint8Array) => "sample://voice";

// `localStorage.offline = 1` in the browser shows what a dropped connection does.
export async function transcribe(_wav: Uint8Array): Promise<{ text: string; words: Word[] }> {
  await later(600);
  if (globalThis.localStorage?.getItem("offline")) throw new Error("Network request failed");
  const words = SAMPLE.map(([text, start, end]) => ({ text, start, end }));
  return { text: words.map((w) => w.text).join(" "), words };
}

export async function speak(_text: string, _voice: string, _signal: AbortSignal) {
  await later(200);
  return new Uint8Array(0);
}

export async function* chat(messages: Message[], _final: boolean, _signal: AbortSignal, scene?: SceneAsk): AsyncGenerator<ChatEvent> {
  await later(700);
  const reply = !scene ? ["Huh. ", "How did ", "that start?"] : messages.length ? ["Sure. ", "What's the name on it?"] : ["Come on in. ", "What's up?"];
  for (const text of reply) {
    await later(150);
    yield { type: "delta", text };
  }
}

export async function coach(_body: { analysis: Analysis; snapshot: Snapshot; transcript: string; session?: SessionSummary }): Promise<Coach> {
  await later(600);
  return {
    noticed: "You said the whole line as it was written, and your longest stop was before \"check\".",
    pattern: "",
    drill: {
      title: "Starts on k",
      why: "That's where it stopped today.",
      technique: "none",
      minutes: 2,
      instructions: "Say each line once.",
      lines: ["Can I get a dark roast to go?", "Could you check my order?", "Call me after the game.", "Keep the change, thanks."],
    },
    caution: "",
  };
}

// The browser stands in for the writer with bank lines of any length that pass
// the same check, last first, so a written line is easy to tell from the rotation.
export async function makeLines(body: { sounds: string[]; length: number; count: number; avoid: string[] }): Promise<string[]> {
  await later(900);
  const { BANKS } = await import("@/lines");
  const { keepGood } = await import("./shared/lines.mjs");
  const all = Object.values(BANKS).flat().reverse();
  return (keepGood(all, { sounds: body.sounds, length: body.length, avoid: body.avoid }) as string[]).slice(0, body.count);
}
