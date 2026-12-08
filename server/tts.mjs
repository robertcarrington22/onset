// Text to speech. The default is Kokoro, a small open model (Apache 2.0) that
// runs on this machine: no key, no per-minute bill, and no text leaves the box.
// Set OPENAI_API_KEY and ONSET_VOICE=openai to use a hosted voice instead.
//
// Replies arrive one sentence at a time, so each call renders one short line.
// Renders run one after another so that sentences come out in order and the
// first sentence of a reply is never competing with a later one.

import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const OPENAI_KEY = process.env.OPENAI_API_KEY;
const here = path.dirname(fileURLToPath(import.meta.url));
const KOKORO_MODEL = "onnx-community/Kokoro-82M-v1.0-ONNX";

export const VOICES = [
  { id: "af_heart", label: "Heart", accent: "American" },
  { id: "af_bella", label: "Bella", accent: "American" },
  { id: "am_michael", label: "Michael", accent: "American" },
  { id: "am_fenrir", label: "Fenrir", accent: "American" },
  { id: "bf_emma", label: "Emma", accent: "British" },
  { id: "bm_george", label: "George", accent: "British" },
];
const DEFAULT_VOICE = VOICES[0].id;

let kokoro = null; // Promise<KokoroTTS> once loading has begun
let kokoroFailed = false;

function loadKokoro() {
  kokoro ??= (async () => {
    const { env, StyleTextToSpeech2Model } = await import("@huggingface/transformers");
    const { KokoroTTS } = await import("kokoro-js");
    env.cacheDir = path.join(here, "..", "data", "models");
    // kokoro-js has no thread option and the runtime's default leaves most of
    // the cores idle on Arm laptops, so pass the session settings in here.
    const threads = Math.max(2, os.availableParallelism() - 2);
    const load = StyleTextToSpeech2Model.from_pretrained.bind(StyleTextToSpeech2Model);
    StyleTextToSpeech2Model.from_pretrained = (id, options) =>
      load(id, { ...options, session_options: { intraOpNumThreads: threads, interOpNumThreads: 1 } });
    // fp32, not q8: the 8-bit build is smaller but ran three times slower here.
    return KokoroTTS.from_pretrained(KOKORO_MODEL, { dtype: "fp32", device: "cpu" });
  })();
  return kokoro;
}

export function ttsProvider() {
  if (process.env.ONSET_VOICE === "openai" && OPENAI_KEY) return "openai";
  return kokoroFailed ? null : "kokoro";
}

// Loads the model and renders one line, so the first real reply is not slow.
export async function warmVoice() {
  if (ttsProvider() !== "kokoro") return;
  try {
    const t0 = Date.now();
    await synthesize("Okay.", DEFAULT_VOICE);
    console.log(`[onset] voice ready in ${Date.now() - t0} ms`);
  } catch (err) {
    kokoroFailed = true;
    console.warn(`[onset] Local voice unavailable: ${err.message}`);
  }
}

// ————— render queue and cache —————
const CACHE_LIMIT = 80;
const cache = new Map();
let tail = Promise.resolve();

// Resolves to { audio: Buffer, mime }. Rejects with an AbortError if `signal`
// fires before the render starts, so a skipped reply stops costing CPU.
export function synthesize(text, voice = DEFAULT_VOICE, signal) {
  const provider = ttsProvider();
  if (!provider) return Promise.reject(new Error("No text-to-speech provider configured."));
  const chosen = VOICES.some((v) => v.id === voice) ? voice : DEFAULT_VOICE;
  const key = `${provider}|${chosen}|${text}`;
  const hit = cache.get(key);
  if (hit) return Promise.resolve(hit);

  const run = async () => {
    if (signal?.aborted) throw new DOMException("Skipped.", "AbortError");
    const result = provider === "kokoro" ? await renderKokoro(text, chosen) : await renderOpenAI(text);
    cache.set(key, result);
    if (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value);
    return result;
  };
  const job = tail.then(run, run);
  tail = job.catch(() => {});
  return job;
}

async function renderKokoro(text, voice) {
  const tts = await loadKokoro();
  const out = await tts.generate(text, { voice });
  return { audio: Buffer.from(out.toWav()), mime: "audio/wav" };
}

async function renderOpenAI(text) {
  const r = await fetch("https://api.openai.com/v1/audio/speech", {
    method: "POST",
    headers: { authorization: `Bearer ${OPENAI_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({
      model: "gpt-4o-mini-tts",
      voice: process.env.OPENAI_TTS_VOICE || "nova",
      input: text,
      instructions: "Warm, relaxed, unhurried. A friend talking over coffee. Natural pauses, no announcer energy.",
      response_format: "mp3",
    }),
  });
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`OpenAI speech failed (${r.status}) ${detail.slice(0, 200)}`);
  }
  return { audio: Buffer.from(await r.arrayBuffer()), mime: "audio/mpeg" };
}
