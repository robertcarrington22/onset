// Server-side speech-to-text. The client records the whole turn and posts it
// here, so the person's speech is handled by an engine we control: verbatim
// where possible, no auto-cut-off, word timestamps for the stutter analysis.
//
// Local Whisper on this machine (server/stt_worker.py) is the default, and it
// stays the default when other keys are present. The app promises that audio
// stays here, so sending it to a cloud service must be an explicit choice:
//
//   ONSET_STT=assemblyai + ASSEMBLYAI_API_KEY  → AssemblyAI (disfluencies, word timings)
//   ONSET_STT=openai + OPENAI_API_KEY          → OpenAI whisper-1
//
// All return { text, words: [{ text, start, end }] } with times in seconds. Local
// listening also returns `acoustic`, the waveform measurements behind hard
// onsets and amplitude errors. The cloud engines can't, so Practice falls back
// to what the words show.
// The browser recognizer is the last fallback, used when none of these runs.

import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";

const ASSEMBLY_KEY = process.env.ASSEMBLYAI_API_KEY;
const OPENAI_KEY = process.env.OPENAI_API_KEY;

export function sttProvider() {
  const choice = process.env.ONSET_STT;
  if (choice === "assemblyai" && ASSEMBLY_KEY) return "assemblyai";
  if (choice === "openai" && OPENAI_KEY) return "openai";
  return worker.state === "off" ? null : "local";
}

export async function transcribe(audio, mime, { measure = false } = {}) {
  const provider = sttProvider();
  if (provider === "assemblyai") return assemblyAI(audio);
  if (provider === "openai") return openAI(audio, mime);
  if (provider === "local") return local(audio, mime, measure);
  throw new Error("No speech-to-text provider configured.");
}

// ————— Local Whisper —————
// A long-lived Python worker keeps the model in memory. Each turn is written to
// a temp file for the worker and deleted as soon as it has been read, so no
// audio is kept. If Python or faster-whisper is missing the worker exits, and
// the app falls back to the browser recognizer.
const WORKER_PATH = path.join(path.dirname(fileURLToPath(import.meta.url)), "stt_worker.py");
const LOCAL_TIMEOUT_MS = 180_000;

const worker = { state: "idle", proc: null, nextId: 1, pending: new Map() };

export function startLocalEars() {
  if (sttProvider() !== "local" || worker.proc) return;
  worker.state = "starting";
  const proc = spawn(process.env.ONSET_PYTHON || "python", ["-u", WORKER_PATH], {
    stdio: ["pipe", "pipe", "pipe"],
    windowsHide: true,
  });
  worker.proc = proc;

  readline.createInterface({ input: proc.stdout }).on("line", (line) => {
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      return; // a stray library print, not a reply
    }
    if (msg.ready) {
      worker.state = "ready";
      console.log(`[onset] local ears ready (${msg.model})`);
      return;
    }
    const job = worker.pending.get(msg.id);
    if (!job) return;
    worker.pending.delete(msg.id);
    if (msg.error) job.reject(new Error(msg.error));
    else job.resolve({ text: msg.text, words: msg.words, acoustic: msg.acoustic ?? null });
  });

  proc.stderr.on("data", (d) => {
    const text = String(d).trim();
    if (text) console.warn(`[onset:ears] ${text.slice(0, 300)}`);
  });

  const stop = (reason) => {
    if (worker.proc !== proc) return;
    worker.proc = null;
    worker.state = "off";
    for (const job of worker.pending.values()) job.reject(new Error(reason));
    worker.pending.clear();
    console.warn(`[onset] local ears stopped: ${reason}`);
  };
  proc.on("error", (e) => stop(`could not start Python (${e.message})`));
  proc.on("exit", (code) => stop(`worker exited (${code})`));
}

async function local(audio, mime, measure) {
  if (!worker.proc) throw new Error("Local listening is not running.");
  const ext = mime.includes("mp4") ? "mp4" : mime.includes("ogg") ? "ogg" : mime.includes("wav") ? "wav" : "webm";
  const file = path.join(os.tmpdir(), `onset-${randomUUID()}.${ext}`);
  await writeFile(file, audio);
  try {
    const id = worker.nextId++;
    return await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        worker.pending.delete(id);
        reject(new Error("Local listening timed out."));
      }, LOCAL_TIMEOUT_MS);
      worker.pending.set(id, {
        resolve: (v) => (clearTimeout(timer), resolve(v)),
        reject: (e) => (clearTimeout(timer), reject(e)),
      });
      worker.proc.stdin.write(JSON.stringify({ id, path: file, measure }) + "\n");
    });
  } finally {
    await rm(file, { force: true });
  }
}

// ————— AssemblyAI —————
// Upload raw bytes, create a transcript, poll until done. Sub-minute audio
// usually completes in a few seconds.
async function assemblyAI(audio) {
  const base = "https://api.assemblyai.com/v2";
  const headers = { authorization: ASSEMBLY_KEY };

  const up = await fetch(`${base}/upload`, {
    method: "POST",
    headers: { ...headers, "content-type": "application/octet-stream" },
    body: audio,
  });
  if (!up.ok) throw new Error(`AssemblyAI upload failed (${up.status})`);
  const { upload_url } = await up.json();

  const create = await fetch(`${base}/transcript`, {
    method: "POST",
    headers: { ...headers, "content-type": "application/json" },
    body: JSON.stringify({
      audio_url: upload_url,
      disfluencies: true, // keep "um", "uh" — the person's speech, as spoken
      punctuate: true,
      format_text: true,
    }),
  });
  if (!create.ok) throw new Error(`AssemblyAI transcript request failed (${create.status})`);
  const { id } = await create.json();

  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 1200));
    const poll = await fetch(`${base}/transcript/${id}`, { headers });
    if (!poll.ok) throw new Error(`AssemblyAI poll failed (${poll.status})`);
    const t = await poll.json();
    if (t.status === "completed") {
      return {
        text: t.text ?? "",
        words: (t.words ?? []).map((w) => ({ text: w.text, start: w.start / 1000, end: w.end / 1000 })),
      };
    }
    if (t.status === "error") throw new Error(`AssemblyAI: ${t.error}`);
  }
  throw new Error("AssemblyAI timed out.");
}

// ————— OpenAI —————
// whisper-1 rather than the newer transcribe models: it is the one that
// returns word-level timestamps, which the stutter analysis depends on.
async function openAI(audio, mime) {
  const ext = mime.includes("mp4") ? "mp4" : mime.includes("ogg") ? "ogg" : mime.includes("wav") ? "wav" : "webm";
  const form = new FormData();
  form.append("file", new Blob([audio], { type: mime }), `turn.${ext}`);
  form.append("model", "whisper-1");
  form.append("response_format", "verbose_json");
  form.append("timestamp_granularities[]", "word");
  // The prompt biases the model toward keeping hesitations and repeated
  // words rather than tidying them away. It does not reliably preserve
  // sound repetitions.
  form.append("prompt", "Um, so, uh, I was, I was thinking, like, hmm, maybe we we could, could go.");

  const r = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { authorization: `Bearer ${OPENAI_KEY}` },
    body: form,
  });
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`OpenAI transcription failed (${r.status}) ${detail.slice(0, 200)}`);
  }
  const data = await r.json();
  return {
    text: data.text ?? "",
    words: (data.words ?? []).map((w) => ({ text: w.word, start: w.start, end: w.end })),
  };
}
