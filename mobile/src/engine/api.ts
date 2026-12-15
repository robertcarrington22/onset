// The hosted side: listening, the voice, and Claude, all behind one Worker that
// stores nothing. The Anthropic key is a secret on that Worker, not in this app.
import { File, Paths } from "expo-file-system";
import { fetch } from "expo/fetch";
import { deviceId } from "@/store";
import type { Analysis, Coach, SessionSummary, Snapshot, Word } from "./analysis";
import type { SceneAsk } from "./scene";

const BASE = process.env.EXPO_PUBLIC_ONSET_API_URL ?? "";
const KEY = process.env.EXPO_PUBLIC_ONSET_APP_KEY ?? "";

export type Message = { role: "user" | "assistant"; content: string };
export type ChatEvent = { type: string; text?: string; error?: string };

const headers = (type: string) => ({
  "Content-Type": type,
  "x-onset-key": KEY,
  "x-onset-device": deviceId(),
});

export async function readRecording(uri: string): Promise<Uint8Array> {
  return new Uint8Array(await new File(uri).arrayBuffer());
}

export function removeFile(uri: string) {
  try {
    new File(uri).delete();
  } catch {
    // the system clears its temporary folder anyway
  }
}

export function saveVoice(bytes: Uint8Array): string {
  const file = new File(Paths.cache, `voice-${Date.now()}-${Math.random().toString(36).slice(2)}.mp3`);
  file.write(bytes);
  return file.uri;
}

// Long enough for several minutes of audio on a slow connection. Without it a
// dead connection would leave someone on "Listening back" for good.
const PATIENCE = 60_000;

async function sendAudio(wav: Uint8Array): Promise<{ text: string; words: Word[] }> {
  const aborter = new AbortController();
  const timer = setTimeout(() => aborter.abort(), PATIENCE);
  try {
    const r = await fetch(`${BASE}/api/transcribe`, { method: "POST", headers: headers("audio/wav"), body: wav as unknown as BodyInit, signal: aborter.signal });
    if (!r.ok) throw new Error(`transcribe ${r.status}`);
    return (await r.json()) as { text: string; words: Word[] };
  } catch (err) {
    throw aborter.signal.aborted ? new Error("transcribe timed out") : err;
  } finally {
    clearTimeout(timer);
  }
}

// One quiet second try for a dropped connection or a hiccup on the service.
// A refusal (a 4xx) would only be refused again.
export async function transcribe(wav: Uint8Array): Promise<{ text: string; words: Word[] }> {
  try {
    return await sendAudio(wav);
  } catch (err) {
    if (/transcribe (4\d\d|timed)/.test(String(err))) throw err;
    await new Promise((done) => setTimeout(done, 900));
    return sendAudio(wav);
  }
}

export async function speak(text: string, voice: string, signal: AbortSignal): Promise<Uint8Array> {
  const r = await fetch(`${BASE}/api/speak`, {
    method: "POST",
    headers: headers("application/json"),
    body: JSON.stringify({ text, voice }),
    signal,
  });
  if (!r.ok) throw new Error(`speak ${r.status}`);
  return new Uint8Array(await r.arrayBuffer());
}

export async function* chat(messages: Message[], final: boolean, signal: AbortSignal, scene?: SceneAsk): AsyncGenerator<ChatEvent> {
  const r = await fetch(`${BASE}/api/chat`, {
    method: "POST",
    headers: headers("application/json"),
    body: JSON.stringify({ messages, final, scene }),
    signal,
  });
  if (!r.ok || !r.body) throw new Error(`chat ${r.status}`);
  const reader = r.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    buffer += decoder.decode(value, { stream: true });
    for (let i = buffer.indexOf("\n"); i >= 0; i = buffer.indexOf("\n")) {
      const line = buffer.slice(0, i).trim();
      buffer = buffer.slice(i + 1);
      if (line) yield JSON.parse(line) as ChatEvent;
    }
  }
}

// Practice lines written for chosen sounds. Empty when the engine can't be reached.
export async function makeLines(body: { sounds: string[]; length: number; count: number; avoid: string[]; situations: string[] }): Promise<string[]> {
  const r = await fetch(`${BASE}/api/lines`, { method: "POST", headers: headers("application/json"), body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`lines ${r.status}`);
  return ((await r.json()) as { lines?: string[] }).lines ?? [];
}

export async function coach(body: { analysis: Analysis; snapshot: Snapshot; transcript: string; session?: SessionSummary }): Promise<Coach> {
  const r = await fetch(`${BASE}/api/coach`, {
    method: "POST",
    headers: headers("application/json"),
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`coach ${r.status}`);
  return (await r.json()) as Coach;
}
