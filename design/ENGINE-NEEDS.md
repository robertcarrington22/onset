# Engine needs

What the server must change to support `design/UX-SPEC.md`. Written against `server/` as of Nov 4, 2026. The speech session is rewriting that layer now (`server/stt_worker.py` is new; streaming replies and a local voice are in progress), so **section 1 is a contract for that work, not a request to do it twice.** Check each item against what has landed.

Order follows the v1 build order. "Plan" and "progress" rules are plain code. Claude writes lines and sentences, and never decides what's in a week.

---

## 1. The turn (contract with the speech session)

The client needs this behavior, however it's built.

**States:** `idle → listening → held → thinking → speaking → idle`. `thinking` or `speaking` can go back to `listening` through "I wasn't finished".

| Need | Detail |
|---|---|
| A completeness check | On Done, the server says whether the sentence plainly stopped partway: `{ complete: boolean }`. If `false`, the client holds. No reply is generated and no message is added. |
| Second Done always sends | Client sends `force: true`. The server must not check, and must reply. |
| Bias | When unsure, say complete. A wrong hold costs one tap, and it must stay rare. |
| Cancel | `POST /api/chat/cancel { turnId }`, or abort of the stream. It stops TTS at once, discards the reply, and **nothing about it enters history**. |
| Continue the same turn | The next audio joins that turn. Send the combined text as one user message, and for practice analysis keep timing across the segments, with the gap flagged as a `resume` so it's not counted as a block. |
| Scope | Applies to `talk` and `roleplay`. Not to reading blocks, which have no reply. |
| Logging | `{ turnId, held, resumedAfterHold, cancelled }`. Counts only, used to tune false holds. No transcript in these logs. |

**Things in today's code that break this.** Each needs a check against the rewrite.

- `src/speech.ts:109`: after `silentRestarts > 12` the browser listener errors and calls `finish()`. **A long silence ends the turn.** Remove it.
- `src/speech.ts:222`: `recording · m:ss` is sent as the partial. Remove it. No timer during a turn.
- `src/speech.ts:260`: on failure, `stop()` resolves with the text `[transcription failed: ...]`, and `submit()` would send that as the person's words. Return a typed failure instead. The client shows `state-nohear`.
- `src/speech.ts:367`: `u.rate = 0.95`. Slowing down for the person is a comment on their speech. Use normal rate.
- `server/index.mjs:81`: `readBytes` caps audio at 25 MB and returns an error. Long turns must never be lost. Raise the cap or stream to disk, and keep the partial audio on failure so the turn can retry.
- `server/index.mjs:128`: on `stop_reason === "refusal"` the partner says "Let's talk about something else." See section 8. That's the wrong response to a disclosure.
- `server/index.mjs:136`: empty output says "I'm here. Go on." That's a canned line spoken at someone who may be mid-thought. On empty output, say nothing and return to `idle`.
- `server/index.mjs:40` SYSTEM: "ask one gentle open question" on short or unclear input is how a partner ends up asking a stuck person what they meant. Remove that clause for turns the person ended with a second Done.
- `src/App.tsx:51` and `:238`: "No rush here" and "Take all the time you need". Replace with "Hey. What's going on today?" and "Tap Done when you're done."

**Banned phrases.** Extend the engine's list to everything in UX-SPEC section 4, and use one shared module (`server/copy-rules.mjs`) for the partner, the coach, and plan text. Post-check generated text with it, and regenerate or drop on a match. Do this in code as well as the prompt, because a prompt alone will leak.

---

## 2. Storage and identity

`server/profile.mjs` keeps one JSON file per id, and there's no auth.

Add a per-user store, `server/store.mjs`, with a Postgres or SQLite shape behind one interface. Tables:

- `user { id, word, background[], therapyEndedAt, goalText, agreement, gapPreference, noteToSelf, noteDate, notesFrequency, voiceOff }`
- `rung`, `challenge`, `event`, `plan_week`, `session`, `kept_line`, plus the existing profile.

`profileId(body)` trusts a client string. Replace it with an authenticated user id before anyone but the founder uses this. Restrict `Access-Control-Allow-Origin: *`. Encrypt at rest.

---

## 3. Events

Everything the person does becomes an append-only event. Plans, Progress and the radar are computed from these, so rules can be replayed and changed later.

```jsonc
{
  "id": "evt_...", "userId": "...", "at": "2026-11-04T07:44:00-05:00",
  "type": "session_done",   // see below
  "data": {}
}
```

| type | data |
|---|---|
| `session_done` | `{ kind: "voice"|"no_voice"|"one_minute"|"two_minute", minutes, planItemId, swapped, shortened, offRecord }` |
| `self_rating` | `{ sessionId, said: "yes"|"most"|"swap", soundedLikeMe: "yes"|"part"|"no" }` |
| `challenge_set` | `{ challengeId }` |
| `challenge_report` | `{ challengeId, went, happened, saidMeant, keptLine? }` |
| `checkin` | `{ daysSaid, daysDone, realSaid, realDone, heldBack: 0-9|null, stutter: 0-9|null, didntSay[], planChoice, rightNumber, empty: boolean }` |
| `return` | `{ reason: "busy"|"fine"|"hard"|"avoid"|"skip"|null, tuneUp: boolean }` |
| `correction` | `{ eventRef, verdict: "block"|"thinking"|"unsure"|"wrong"|"right" }` |
| `transcript_rejected` | `{ turnId, corrected? }` |
| `witness_shared` | `{}` (no text, no recipient) |
| `plan_override` | `{ itemId, action: "swap"|"shorten"|"drop" }` |

Rules:
- **A check-in with `empty: true` counts as completed.** Return flows write one.
- `offRecord: true` sessions keep the `session_done` count and store no transcript or analysis.
- **Talk writes no events and no analysis.** Check that `/api/analyze` can't be reached from a Talk turn.
- Comebacks and real-things-tried are counts of events and can't decrease, unless the person erases everything.

---

## 4. Challenge and ladder

```jsonc
// rung
{ "id": "name", "title": "Give my real name when ordering", "rank": 5,
  "avoid": true, "origin": "setup"|"custom", "attempts": 3, "lastAt": "...", "regular": false }

// challenge
{ "id": "ch_...", "rungId": "name",
  "what": "When they ask for a name, say Daniel.",
  "where": "The coffee counter near work",
  "trigger": "get off the train on Thursday",
  "prediction": { "text": "They'll ask me to repeat it...", "sure": 0|1|2 },
  "manner": "targets"|"open"|"whatever"|"tell",
  "dueHint": "2026-11-05",           // when to ask. Not a deadline. Never overdue.
  "status": "set"|"reported"|"dropped"|"waiting" }
```

- `rank` is the person's order, and the server never reorders it.
- There is **no locked or unlocked field**. Don't add one.
- Status word is derived: `regular` set by the person or 3+ reports → Regular; `attempts > 0` → "Tried n times"; else "Not yet".
- `prediction` must be stored and returned verbatim. It's shown back word for word.
- After a gap, `set` challenges become `waiting`. They're asked about once, and no due date applies.

Routes: `GET/POST /api/ladder`, `POST /api/ladder/reorder`, `POST /api/challenge`, `POST /api/challenge/:id/report`.

`/report` returns the two-line comparison and `{ better, predicted }`. "Better" means `happened` is `no`, `some` or `fine`. **`hard` doesn't count as better, and nothing reduces any count.**

---

## 5. Plan object

New file `server/plan.mjs`, pure functions with unit tests, like `analyze.test.mjs`. No LLM calls.

```jsonc
{
  "weekOf": "2026-11-02",
  "mode": "normal"|"short"|"tuneup",
  "suggestion": "stretch"|"hold"|"ease",
  "chosen": "hold",
  "sessionsPerWeek": 4,
  "sessions": [{
    "id": "s_...", "minutes": 5,
    "blocks": [
      { "type": "warmup", "lines": [], "seed": { "sounds": ["d","k"], "position": "phrase-initial" } },
      { "type": "rehearsal", "scenario": "pharmacy", "listener": "Patient" }
    ],
    "why": "Phone calls are the hardest place on your ladder right now."
  }],
  "challengeRungId": "name",
  "why": { "rungReason": "...", "suggestionReason": "..." }
}
```

`GET /api/today` returns the current session, the open challenge, `weekDaysDone` (never a target), and a state: `first | normal | done | returning | checkin_ready`.

**Rules** (constants at the top of the file, so an SLP can review them):

- `chooseRung`: easier half at first. After week 2, one in three from higher rungs, in any order. No `avoid` rung auto-picked in weeks 1 and 2. Don't repeat the same rung twice running unless the person asks.
- `suggestNext`:
  - `ease` if `heldBack` is 2+ above their median of the last 4 check-ins, or 2+ `backed` reports in 2 weeks, or a `hard` report with no kept line and a rough rating.
  - `stretch` if the last two reports `went: yes`, and `heldBack` hasn't risen.
  - otherwise `hold`.
- `ease` keeps one smaller real thing. Never zero by default.
- Block type doesn't repeat on consecutive sessions. Lines don't repeat in a week.
- `returning`: the next three sessions are 2 minutes, then normal.
- `radar`: `heldBack` or `stutter` 2+ above the median, or two weeks of no check-in. Offer only. Never auto-changes the plan.
- `checkinInterval`: weekly for 12 weeks; then offer 2, 4, 8 if there's no `ease` in the last 4. Fall back to weekly by offer.
- `feedbackDue(session)`: none in week 1, most sessions in weeks 2 and 3, every third in weeks 4 to 8, then only the weekly summary. Respect `notesFrequency`. A request from the person overrides this after week 1.
- `swapCheck`: 3+ swaps of hotspot items → one question at the next check-in, then not again for 8 weeks.

**Gap cadence** lives here too, as `nextNudge(user, now)` returning `{ at, kind }` from the UX-SPEC section 5 table. Cap it at one gap message a week. It needs a scheduled job and a push channel (blocker: platform decision). Message text is fixed copy, not generated. It never includes a day count.

---

## 6. Analysis and profile

`server/analyze.mjs`, `server/profile.mjs`

- **Add context to `/api/analyze`:** `{ context: "reading"|"rehearsal"|"prompt", script?: string, listener?, sessionId }`. Today it takes only text and words. Without context, a known-script turn and free speech are pooled.
- **Script alignment.** When `script` is present, align planned to spoken words and return `{ substitutions: [{ planned, spoken, confidence }], omissions: [] }`. This is the only mechanical swap signal. Use it for prompts ("I may have misheard"). Never state it as fact.
- **Hallucination filter for display.** `stt_worker.py` now returns `prob` per word, but `stt.mjs` documents `{ text, start, end }` and `analyzeTurn` reads only those fields, so `prob` is probably lost on the way. The cloud paths need an equivalent (AssemblyAI returns a word confidence). Keep it, mark low-probability runs, and return a display transcript where they read "(couldn't make this part out)". Analysis shouldn't count marked words as events.
- **Check the local worker against the block logic.** `vad_filter` with a 400 ms minimum silence is used only to skip silence, and the worker says timestamps map back. Add a test with a long synthetic gap so that `confidenceFromGap` still sees it, since `analyze.mjs` depends on those gaps entirely.
- **Add a context axis to the profile:** `byContext`. Situation data is what the plan actually uses.
- **Add `corrections`** and apply them to the counts: "I was thinking" removes a probable block.
- **`transcript_rejected`** removes that turn from the profile. Since the profile is folded and decayed, either store per-turn deltas in `recent` so it can be reversed, or rebuild from events. Rebuilding is cleaner.
- **Stop using `emaEventsPer100` and `trend` in any user-facing text or in `coachUserMessage`.** Keep the field for research if wanted. It's confounded (UX-SPEC section 1).
- Decay is per turn, so a gap doesn't erode the profile. That's right. Keep it.

---

## 7. Coach output

`server/coach.mjs`. The coach becomes three smaller jobs. Same structured-output pattern.

**A. `POST /api/coach/note`**, called only when `feedbackDue` is true and the rating isn't rough.

```jsonc
{
  "oneThing": "One or two sentences about something the person did, about saying what they meant. No numbers. No sound-quality judgment.",
  "nextStep": "One sentence, what the next session will do.",
  "probableItems": [{ "word": "Daniel", "kind": "pause", "plain": "A long pause before", "hedge": "Probably a block. Could have been thinking." }]
}
```
This replaces `noticed`, `pattern` and `caution`. The `drill` leaves this schema and moves to B. Rate and event counts are removed from the prompt's input.

**B. `POST /api/plan/lines`**, called by the plan builder, returns only words.

```jsonc
{ "lines": ["Could you check if my card went through?"], "whySentence": "..." }
```
Inputs: `{ seedSounds, position, count, situationTags, recentLines }` so it can avoid repeats. Keep the current line rules (`coach.mjs:49`), everyday sentences of 6 to 14 words, loaded with the hotspot.

**C. `POST /api/pattern`**, at most weekly, once there are 10+ sessions.

```jsonc
{ "ready": true, "sentences": [{ "id": "p1", "text": "...", "basis": "reports|sessions|checkins" }],
  "cantSee": "Tension. Words you swapped..." }
```
`ready: false` shows "Too early to say." Gate in code on session count.

**Technique enum** (`coach.mjs:25`). Add `full breath`, `amplitude contour`, `continuous phonation`, `cancellation`, `pull-out`, `self-imposed time-out`. Vary names by background: Hollins alumni know "full breath" and "gentle onset". Others get the plain description. `pausing`'s description says "a deliberate breath", so reword it to avoid banned language. Self-disclosure text at `coach.mjs:47` says "give me a moment". Replace with "I stutter, so it may take me a moment" using the person's own word.

**Coach system prompt.** Add: person's chosen word, background, use of technique names, the shared banned list, "Never mention rate or count", "Never call a person's speech better or worse". For post-lapse sessions, no coach call is made at all.

**Not called, ever:** on real-world reports, on Talk, on rough ratings unless asked, on off-the-record sessions.

---

## 8. Chat modes and distress

`/api/chat` documents `mode?` and ignores it (`index.mjs:3`). Implement it:

```jsonc
{ "messages": [], "mode": "talk"|"roleplay",
  "scenario": { "id": "pharmacy", "role": "Ana, a pharmacy tech", "goal": "..." },
  "listener": "Patient"|"Ordinary"|"Brisk", "voice": true }
```

- **Talk**: current prompt with section 1's changes. No listener setting.
- **Roleplay**: stays in character. Ends when the scenario ends. `listener` shapes reply length and may include one request to repeat, in the reply, after the turn. **Brisk can't mean anything that interrupts.** It never escalates by itself.
- Roleplay must also never comment on speech, in character or not. An in-character "Sorry, can you spell that?" is fine. An in-character "Are you okay?" isn't.

**Distress.** Neither `SYSTEM` nor `COACH_SYSTEM` covers self-harm or crisis content, and a refusal currently gives "Let's talk about something else." Add this:

- In Talk: if the person says something suggesting they might hurt themselves, the partner responds directly and warmly, drops the rest of the conversation, and gives 988 (US) and a suggestion to contact someone they trust.
- On `stop_reason === "refusal"`, return `{ refused: true }`, show a plain non-deflecting message, and offer support resources. Do not change the subject.
- Roleplay breaks character for this.
- Needs clinical review before launch. Don't write it into a public build unreviewed.

---

## 9. Progress and check-in routes

- `GET /api/progress` → `{ real, predictions: { better, total }, comebacks, kept[], heldBack[], stutter[], patternReady }`. Weekly series are the person's own numbers, unsmoothed.
- `POST /api/checkin`, `GET /api/checkin/current` → said and done for the week, computed. `POST /api/return`.
- `POST /api/kept`, `GET /api/kept?rung=`.
- `POST /api/export/slp { include: [...] }` → one-page PDF. Client hands it to the share sheet. The server sends nothing.
- `GET /api/export/all` → machine-readable file of all of the person's data.
- `DELETE /api/account`: erases store, events, profile, and files. Deletion must be real and complete, and it must include any third-party copies (next section).

---

## 10. Privacy: make the first-run copy true

The first-run screen and `data` make these claims. Each needs to be true before they ship. Copy in `prototype.html` assumes the local worker, on a host we control.

**The main problem is provider order.** `sttProvider()` in `stt.mjs` picks AssemblyAI, then OpenAI, then local. So adding a key for any other reason silently moves audio to the cloud, and the on-screen promise becomes false with no code change. Either make local the default and cloud an explicit `ONSET_STT=cloud` choice, or have the client's copy come from `/api/health` so it always states the active path.

| Claim | Status | Needed |
|---|---|---|
| "Your audio isn't kept" | True on the local path, which deletes each temp clip. **Not true on the AssemblyAI path**, which uploads and has no delete call. | Call AssemblyAI's delete after transcription, or remove that path. Add a test that the local temp file is gone after a worker failure or timeout too. |
| "Your audio doesn't go with them" | True if STT is local to the host. | On a hosted build, audio still crosses the network to our server. Keep it in memory or short-lived, use TLS, and never log it. |
| "The text goes to Anthropic's Claude... Nobody else." | True only if no cloud STT or cloud TTS gets the text. | ElevenLabs and OpenAI TTS receive reply text, and OpenAI STT receives audio. If any stays on, name it on the `data` screen. A local voice resolves TTS. |
| "Talk is never reviewed" | True today by route. | Enforce on the server, with a test. |
| "Ads and data sales: None, ever." | A promise, not a feature. | The founder decides. It must then go in the privacy policy. Check Anthropic's data terms for the API account and state them accurately. |
| "You can erase everything" | Not built. | Section 9. |

Don't log transcripts in server logs. `console.error(err)` in routes can print request bodies through error objects, so check that.

**Legal review before public launch.** Washington's My Health My Data Act and the FTC Health Breach Notification Rule both plausibly apply. See UX-SPEC section 13.

---

## 11. What I need back from the speech session

1. The exact shape of the partway signal, so the `held` state binds to something real.
2. How cancel works with streaming replies, especially audio already queued.
3. Whether `prob` survives into `/api/transcribe` responses.
4. Where the local worker runs in a hosted build, and whether local becomes the default provider. Both decide section 10's copy.

### Answers from the speech session (Nov 4, 2026)

1. **Partway signal.** `/api/chat` streams newline-delimited JSON. An unfinished turn sends one `{"type":"wait"}` event and nothing else, and nothing has been shown or said by then. The client reopens the mic and merges the next stretch into the same turn. A request sent with `final: true` always gets a reply. In Practice there is no partway signal, because a spoken turn skips the chat: Done ends it, and the partner says what it heard.
2. **Cancel.** "I wasn't finished" aborts the stream with an `AbortController` and calls `speaker.cancel()`, which stops the current audio and drops every queued sentence. The reply also leaves the screen and the history, and the next stretch of speech joins the same turn.
3. **`prob`.** It survives. Each word from `/api/transcribe` is `{ text, start, end, prob }` on local listening.
4. **Hosted worker.** Decided: the phone measures sound itself, and the Cloudflare Worker `onset-api` handles words, the voice, and Claude. See the README. Section 10's "audio stays here" is no longer true, so the app says "Onset doesn't keep recordings."

Practice adds to `/api/transcribe`: send `x-onset-measure: 1` and the reply also has `acoustic`, the waveform measurements. Talk never sends it, so nothing about how a Talk turn sounded is calculated. `/api/analyze` takes `segments` and `context.stretching`, and returns `analysis.targets` with `errors`, `onsets`, `opened`, `phrases`, `skipped`, and `say`, the line the partner speaks.
