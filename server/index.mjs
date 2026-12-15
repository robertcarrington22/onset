// Onset API: the conversation partner for adults who stutter.
//
//   POST /api/chat       { messages, final? }  ->  a stream of JSON lines:
//                        { type: "delta", text } ... then { type: "done", servedBy }
//                        or { type: "wait" } when the person has not finished.
//   POST /api/speak      { text, voice? }      ->  audio for one sentence
//   POST /api/transcribe audio                 ->  { text, words, acoustic }
//                        acoustic is present only with the x-onset-measure: 1 header
//   POST /api/analyze    { text, words, segments?, context? }  ->  { analysis, snapshot }
//                        segments: [{ acoustic, shift }], one per stretch of speech
//   POST /api/coach      { analysis, ... }     ->  review and drill
//   GET  /api/health, /api/profile
//
// Claude plays a patient listener whose rules come straight from the research
// dossier: never finish a word, never comment on delivery, never hand out
// fluency tips unasked, and never answer a sentence that is still on its way.
//
// Credentials resolve from ANTHROPIC_API_KEY / ANTHROPIC_AUTH_TOKEN / an
// `ant auth login` profile. With no credentials, /api/chat answers in mock
// mode so the speech loop can still be exercised.

import http from "node:http";
import Anthropic from "@anthropic-ai/sdk";
import { sttProvider, startLocalEars, transcribe } from "./stt.mjs";
import { ttsProvider, synthesize, warmVoice, VOICES } from "./tts.mjs";
import { alignWords, analyzeTurn } from "./analyze.mjs";
import { joinAcoustic, withSound } from "./targets.mjs";
import { updateProfile, profileSnapshot } from "./profile.mjs";
import { loadProfile, saveProfile } from "./profile-store.mjs";
import { cleanScene } from "./scenes.mjs";
import { MODEL, sanitize, streamChat, coach, makeLines, MOCK_COACH } from "./partner.mjs";
import { cleanLinesRequest } from "./lines.mjs";

const PORT = 8788;

const hasCreds = Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
const client = hasCreds ? new Anthropic() : null;
if (!client) {
  console.warn("[onset] No ANTHROPIC_API_KEY found — running in mock mode.");
  console.warn("[onset] Copy .env.example to .env and add your key to go live.");
}

const MOCK_LINES = [
  "Okay, I'm listening. What's been on your mind today?",
  "That sounds like a full day. What was the best part of it?",
  "Huh, I didn't know that. How did you get into it?",
  "Fair enough. Tell me more about that.",
];

function mockChat(messages, send) {
  const n = messages.filter((m) => m.role === "assistant").length;
  send({ type: "delta", text: MOCK_LINES[n % MOCK_LINES.length] });
  send({ type: "done", servedBy: "mock" });
}

function json(res, status, body) {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
  });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (c) => (data += c));
    req.on("end", () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
}

// Well over an hour of speech: a long turn must never be refused for its length.
function readBytes(req, limit = 200 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error("Audio too large."));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function chatError(err) {
  if (err instanceof Anthropic.AuthenticationError) return "Anthropic rejected the API key.";
  if (err instanceof Anthropic.RateLimitError) return "Rate limited. Try again in a moment.";
  if (err instanceof Anthropic.APIError) return `Claude error ${err.status}: ${err.message}`;
  return "Server error.";
}

// The profile id is a cookie-free, single-user default for now. When accounts
// arrive it becomes the user id.
function profileId(body) {
  return typeof body.profile === "string" ? body.profile : "default";
}

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    });
    return res.end();
  }

  if (req.method === "GET" && req.url === "/api/health") {
    return json(res, 200, {
      ok: true,
      live: Boolean(client),
      model: MODEL,
      stt: sttProvider() ?? "browser",
      tts: ttsProvider() ?? "browser",
      voices: ttsProvider() === "kokoro" ? VOICES : [],
    });
  }

  // Words with timings in → events, summary, updated profile out.
  if (req.method === "POST" && req.url === "/api/analyze") {
    try {
      const body = await readBody(req);
      const words = Array.isArray(body.words) ? body.words : [];
      if (!words.length) return json(res, 400, { error: "Analysis needs word timings, and the browser recognizer doesn't provide them." });
      const acoustic = joinAcoustic(body.segments);
      const fromWords = analyzeTurn({ text: body.text, words: alignWords(words, acoustic), recordingStart: 0 });
      const analysis = withSound(fromWords, acoustic, body.context ?? {});
      const id = profileId(body);
      const profile = updateProfile(await loadProfile(id), analysis);
      await saveProfile(id, profile);
      return json(res, 200, { analysis, snapshot: profileSnapshot(profile) });
    } catch (err) {
      console.error(err);
      return json(res, 500, { error: err.message || "Analysis failed." });
    }
  }

  if (req.method === "GET" && req.url.startsWith("/api/profile")) {
    const id = new URL(req.url, "http://x").searchParams.get("profile") || "default";
    return json(res, 200, { snapshot: profileSnapshot(await loadProfile(id)) });
  }

  if (req.method === "POST" && req.url === "/api/coach") {
    try {
      const body = await readBody(req);
      if (!body.analysis?.summary) return json(res, 400, { error: "Missing analysis." });
      const snapshot = body.snapshot ?? profileSnapshot(await loadProfile(profileId(body)));
      const advice = client ? await coach(client, { analysis: body.analysis, snapshot, transcript: body.transcript, session: body.session }) : MOCK_COACH;
      return json(res, 200, advice);
    } catch (err) {
      if (err instanceof Anthropic.APIError) return json(res, 502, { error: `Claude error ${err.status}: ${err.message}` });
      console.error(err);
      return json(res, 500, { error: err.message || "Coach failed." });
    }
  }

  if (req.method === "POST" && req.url === "/api/lines") {
    try {
      const wanted = cleanLinesRequest(await readBody(req));
      if (!wanted) return json(res, 400, { error: "Pick at least one sound." });
      return json(res, 200, client ? await makeLines(client, wanted) : { lines: [] });
    } catch (err) {
      console.error(err);
      return json(res, 502, { error: "Couldn't write lines." });
    }
  }

  // One sentence in, audio out. If the request closes first, the render is dropped.
  if (req.method === "POST" && req.url === "/api/speak") {
    if (!ttsProvider()) return json(res, 503, { error: "No text-to-speech provider configured." });
    const skipped = new AbortController();
    res.on("close", () => skipped.abort());
    try {
      const body = await readBody(req);
      const text = typeof body.text === "string" ? body.text.trim().slice(0, 2000) : "";
      if (!text) return json(res, 400, { error: "No text to speak." });
      const { audio, mime } = await synthesize(text, body.voice, skipped.signal);
      res.writeHead(200, {
        "Content-Type": mime,
        "Content-Length": audio.length,
        "Cache-Control": "no-store",
        "Access-Control-Allow-Origin": "*",
      });
      return res.end(audio);
    } catch (err) {
      if (skipped.signal.aborted) return res.end();
      console.error(err);
      return json(res, 502, { error: err.message || "Speech failed." });
    }
  }

  // Audio in (webm/ogg/mp4/wav from MediaRecorder), transcript out.
  if (req.method === "POST" && req.url === "/api/transcribe") {
    if (!sttProvider()) return json(res, 503, { error: "No speech-to-text provider configured." });
    try {
      const mime = req.headers["content-type"] || "audio/webm";
      const audio = await readBytes(req);
      if (!audio.length) return json(res, 400, { error: "No audio received." });
      const t0 = Date.now();
      const measure = req.headers["x-onset-measure"] === "1"; // Practice only
      const result = await transcribe(audio, mime, { measure });
      console.log(`[onset] transcribed ${(audio.length / 1024).toFixed(0)} KB in ${Date.now() - t0} ms via ${sttProvider()}`);
      return json(res, 200, result);
    } catch (err) {
      console.error(err);
      return json(res, 502, { error: err.message || "Transcription failed." });
    }
  }

  if (req.method === "POST" && req.url === "/api/chat") {
    let body;
    try {
      body = await readBody(req);
    } catch {
      return json(res, 400, { error: "Bad request." });
    }
    const scene = cleanScene(body.scene);
    const messages = sanitize(body.messages, scene);
    if (!messages.length) return json(res, 400, { error: "No user message." });

    const gone = new AbortController();
    res.on("close", () => gone.abort());
    res.writeHead(200, {
      "Content-Type": "application/x-ndjson",
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": "*",
    });
    const send = (event) => {
      if (!res.writableEnded) res.write(JSON.stringify(event) + "\n");
    };
    try {
      if (client) await streamChat(client, messages, Boolean(body.final), send, gone.signal, scene);
      else mockChat(messages, send);
    } catch (err) {
      if (gone.signal.aborted) return res.end();
      console.error(err);
      send({ type: "error", error: chatError(err) });
    }
    return res.end();
  }

  json(res, 404, { error: "Not found." });
});

startLocalEars();

server.listen(PORT, () => {
  console.log(
    `[onset] API on http://localhost:${PORT} (${client ? "live: " + MODEL : "mock mode"}; ears: ${sttProvider() ?? "browser"}; voice: ${ttsProvider() ?? "browser"})`,
  );
  void warmVoice();
});
