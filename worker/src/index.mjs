// Onset's hosted API, for the iPhone app.
//
//   POST /api/chat       { messages, final? }  ->  JSON lines, same as the dev server
//   POST /api/speak      { text, voice? }      ->  mp3 for one sentence
//   POST /api/transcribe wav                   ->  { text, words }
//   POST /api/coach      { analysis, snapshot, transcript }  ->  review and drill
//   POST /api/lines      { sounds, length, count, avoid?, situations? }  ->  { lines }
//   GET  /api/health
//
// Nothing here is stored. Audio passes through to transcription and is gone,
// and profiles live on the phone. Acoustic measuring also happens on the phone,
// so nothing about how a Talk turn sounded is calculated anywhere.

import Anthropic from "@anthropic-ai/sdk";
import { MODEL, sanitize, streamChat, coach, makeLines } from "../../server/partner.mjs";
import { cleanLinesRequest } from "../../server/lines.mjs";

const EARS = "@cf/openai/whisper-large-v3-turbo";
const MOUTH = "@cf/deepgram/aura-2-en";
const VOICES = ["luna", "thalia", "orion", "arcas"];
const DEFAULT_VOICE = "luna";
// Biases Whisper toward keeping fillers and repeats. See server/stt_worker.py.
const PROMPT = "Um, so, uh, I-I was, I was thinking, like, hmm, m-m-maybe we we could, c-could go.";

const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function transcribe(request, env) {
  const type = request.headers.get("content-type") || "audio/wav";
  const out = await env.AI.run(EARS, {
    audio: { body: request.body, contentType: type },
    language: "en",
    beam_size: 5,
    vad_filter: true, // skips silence for the model and never ends a turn
    condition_on_previous_text: false, // one misheard stretch must not spread
    compression_ratio_threshold: 1000, // repeats compress well; the default drops them
    initial_prompt: PROMPT,
  });
  const words = [];
  for (const segment of out.segments ?? []) {
    for (const w of segment.words ?? []) {
      const text = (w.word ?? "").trim();
      if (!text) continue;
      words.push({
        text,
        start: Math.round(w.start * 1000) / 1000,
        end: Math.round(w.end * 1000) / 1000,
        prob: Math.round((w.probability ?? 1) * 1000) / 1000,
      });
    }
  }
  return json(200, { text: words.map((w) => w.text).join(" ").trim(), words });
}

async function speak(request, env) {
  const body = await request.json();
  const text = typeof body.text === "string" ? body.text.trim().slice(0, 2000) : "";
  if (!text) return json(400, { error: "No text to speak." });
  const speaker = VOICES.includes(body.voice) ? body.voice : DEFAULT_VOICE;
  const audio = await env.AI.run(MOUTH, { text, speaker, encoding: "mp3" }, { returnRawResponse: true });
  return new Response(audio.body, { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" } });
}

function chat(request, env, ctx, client, body) {
  const messages = sanitize(body.messages);
  if (!messages.length) return json(400, { error: "No user message." });
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const encoder = new TextEncoder();
  const send = (event) => writer.write(encoder.encode(JSON.stringify(event) + "\n"));
  ctx.waitUntil(
    streamChat(client, messages, Boolean(body.final), send, request.signal)
      .catch((err) => {
        console.error(err);
        return send({ type: "error", error: "Server error." });
      })
      .finally(() => writer.close()),
  );
  return new Response(readable, { headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store" } });
}

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    if (request.method === "GET" && pathname === "/api/health") {
      return json(200, { ok: true, model: MODEL, stt: EARS, tts: MOUTH, voices: VOICES });
    }
    // Keeps casual traffic off the Claude key. It ships in the app, so it isn't a real secret.
    if (request.headers.get("x-onset-key") !== env.APP_KEY) return json(401, { error: "Unauthorized." });
    const device = request.headers.get("x-onset-device") || "unknown";
    if (env.LIMIT) {
      const { success } = await env.LIMIT.limit({ key: device });
      if (!success) return json(429, { error: "Too many requests." });
    }
    if (request.method !== "POST") return json(404, { error: "Not found." });
    try {
      if (pathname === "/api/transcribe") return await transcribe(request, env);
      if (pathname === "/api/speak") return await speak(request, env);
      const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
      if (pathname === "/api/chat") return chat(request, env, ctx, client, await request.json());
      if (pathname === "/api/coach") {
        const body = await request.json();
        if (!body.analysis?.summary) return json(400, { error: "Missing analysis." });
        return json(200, await coach(client, body));
      }
      if (pathname === "/api/lines") {
        const raw = await request.text();
        if (raw.length > 32_000) return json(413, { error: "Too much." });
        const wanted = cleanLinesRequest(JSON.parse(raw));
        if (!wanted) return json(400, { error: "Pick at least one sound." });
        return json(200, await makeLines(client, wanted));
      }
    } catch (err) {
      console.error(err);
      return json(502, { error: "The engine had a problem." });
    }
    return json(404, { error: "Not found." });
  },
};
