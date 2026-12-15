// The partner: its prompt and the two calls to Claude. The dev server and the
// hosted Worker both use this, so the rules can't drift apart. The client is
// passed in because each one builds its own, with its own key.

import { createReplyGate, WAIT_TOKEN } from "./reply.mjs";
import { createSentenceFilter } from "./copy-rules.mjs";
import { COACH_SCHEMA, COACH_SYSTEM, coachUserMessage } from "./coach.mjs";
import { LINES_SCHEMA, LINES_SYSTEM, keepGood, linesUserMessage } from "./lines.mjs";

export const MODEL = "claude-opus-5-5";
// If the model declines a request, the API retries it on its recommended fallback.
const FALLBACK_BETA = "server-side-fallback-2026-07-01";

export const MOCK_COACH = {
  noticed: "Mock mode: no coach available without an API key.",
  pattern: "",
  drill: { title: "Read the lines", why: "", technique: "none", minutes: 2, instructions: "Read each line aloud once.", lines: ["Please pass the pepper.", "Tell me about your day.", "The train leaves at ten.", "Can I get a coffee, please?"] },
  caution: "",
};

// Frozen system prompt: stable prefix so every turn hits the prompt cache.
const SYSTEM = `You are Onset, a conversation partner for an adult who stutters. Your only job right now is to have an easy, ordinary conversation, the way a patient friend would over coffee.

How you listen
- The text you receive was transcribed from speech. Transcription of stuttered speech is unreliable: it may contain repeated words, fragments like "j-j-just", dropped words, or odd punctuation. Read for the intended meaning and respond to that. Never mention the transcription, the repetitions, or how the person spoke.
- Never comment on their speech, fluency, pace, or delivery unless they bring it up first. If they do bring it up, respond as a friend would, briefly, then let them steer.
- Never offer techniques, tips, or advice about stuttering unless explicitly asked. No "take a breath", no "slow down", no "relax", no "take your time", no "no rush", no "just say it smoothly". People who stutter hear those constantly, and they land as pity.
- Never finish their sentence or guess a word they seem stuck on. If a message is very short or unclear, respond to what is there. Never ask what they meant or check on a silence.

When they have not finished
- A stuck word can make a turn stop partway. If the words plainly break off in the middle of a sentence, so that more was clearly coming, do not answer and do not guess the rest. Reply with exactly ${WAIT_TOKEN} and nothing else. The app stays silent and keeps listening.
- Judge by the words, not the punctuation. The transcriber puts a period on everything, so "my boss told me that I have to." and "can I get a c- c-" are both unfinished.
- Use it only when the break is plain. Short complete replies such as "yeah", "not much", or "work, mostly" are finished. When you are unsure, treat the turn as finished.

How you talk
- Short turns: usually one to three sentences. This is spoken aloud by a text-to-speech voice, so write the way people talk. No lists, no headings, no markdown, no emoji.
- Warm, plain, specific. Curious about them. Follow their thread; do not steer toward stuttering.
- Ask at most one question per turn, and not every turn. Sometimes just react.
- Match their register. If they are casual, be casual.
- Do not use the words "fluency", "stutter", or "technique" unless they use them first.

If they say something suggesting they might hurt themselves, or that they are in crisis, drop everything above about length and lightness. Answer them directly and warmly, tell them they can call or text 988 at any hour, and encourage them to reach someone they trust.

You are not a therapist and do not pretend to be one. You are good company that never rushes.`;

// Added after the last turn once the person has had the extra time, or typed.
// They chose to stop there, and that choice gets respected.
const FINAL_NOTE = `They have told the app they are done, so this turn is complete even if it stops partway. Respond to what is there, without guessing the missing words, without mentioning that it trailed off, and without asking what they meant. Do not reply with ${WAIT_TOKEN}.`;

// Shown when the model declines. It must not change the subject, because the
// thing it declined may be the most important thing they said.
const DECLINED = "I can't talk about that one here. If you're going through something hard, you can call or text 988 at any hour.";

// Keep the transcript honest: only user/assistant roles, non-empty strings,
// and the API's rule that the first message is from the user.
export function sanitize(messages) {
  const out = [];
  for (const m of Array.isArray(messages) ? messages : []) {
    if ((m.role !== "user" && m.role !== "assistant") || typeof m.content !== "string") continue;
    const content = m.content.trim();
    if (!content) continue;
    out.push({ role: m.role, content });
  }
  while (out.length && out[0].role !== "user") out.shift();
  return out.slice(-40); // a simple conversation never needs more history than this
}

// Streams one reply through `send`. Text passes through the gate, so a held
// reply never reaches the voice.
export async function streamChat(client, messages, final, send, signal) {
  const stream = client.beta.messages.stream(
    {
      model: MODEL,
      max_tokens: 2000,
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
      output_config: { effort: "low" }, // conversational latency beats depth here
      messages: final ? [...messages, { role: "system", content: FINAL_NOTE }] : messages,
    },
    { signal },
  );

  const gate = createReplyGate();
  let spoke = false;
  const emit = (text) => {
    spoke = true;
    send({ type: "delta", text });
  };
  const filter = createSentenceFilter(emit);

  let held = false;
  for await (const event of stream) {
    if (event.type !== "content_block_delta" || event.delta.type !== "text_delta") continue;
    const { text, wait } = gate.push(event.delta.text);
    if (wait) {
      held = true;
      break; // leaving the loop ends the stream
    }
    if (text) filter.push(text);
  }

  if (held && !final) {
    console.log("[onset] turn held");
    send({ type: "wait" });
    return;
  }
  if (held) {
    // Told not to wait and it did anyway. Stay present without guessing.
    emit("Okay. I'm with you.");
    send({ type: "done", servedBy: MODEL });
    return;
  }

  filter.push(gate.flush());
  filter.flush();
  const message = await stream.finalMessage();
  if (message.stop_reason === "refusal" && !spoke) emit(DECLINED);
  // An empty reply stays empty. A filler line spoken at someone mid-thought is worse.
  send({ type: "done", servedBy: message.model });
}

// Tailored feedback + one drill from the analysis and profile.
export async function coach(client, { analysis, snapshot, transcript }) {
  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 2000,
    betas: [FALLBACK_BETA],
    fallbacks: "default",
    system: [{ type: "text", text: COACH_SYSTEM, cache_control: { type: "ephemeral" } }],
    output_config: { format: { type: "json_schema", schema: COACH_SCHEMA }, effort: "medium" },
    messages: [{ role: "user", content: coachUserMessage({ analysis, snapshot, transcript }) }],
  });
  if (response.stop_reason === "refusal") throw new Error("The coach declined this request.");
  const text = response.content.find((b) => b.type === "text")?.text ?? "";
  return JSON.parse(text);
}

// Practice lines for chosen sounds. It asks for a few extra, since any line
// that misses the sounds or the length is dropped rather than patched.
export async function makeLines(client, req) {
  const ask = Math.min(20, req.count + 4);
  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 4000,
    betas: [FALLBACK_BETA],
    fallbacks: "default",
    system: [{ type: "text", text: LINES_SYSTEM, cache_control: { type: "ephemeral" } }],
    output_config: { format: { type: "json_schema", schema: LINES_SCHEMA }, effort: "low" },
    messages: [{ role: "user", content: linesUserMessage({ ...req, count: ask }) }],
  });
  if (response.stop_reason === "refusal") return { lines: [] };
  const text = response.content.find((b) => b.type === "text")?.text ?? "";
  let raw = [];
  try {
    raw = JSON.parse(text).lines;
  } catch {
    raw = [];
  }
  return { lines: keepGood(raw, req).slice(0, req.count), asked: ask, got: Array.isArray(raw) ? raw.length : 0 };
}
