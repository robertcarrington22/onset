# ADR-001: Phone-first data, stateless edge proxy

**Status:** Accepted (records the design as built; hardening items below are Proposed)
**Date:** 2026-12-10
**Deciders:** Robert

## Context

Onset is a practice app for adults who stutter. Three things shape the backend:

- **What gets recorded is sensitive.** Voice audio, where blocks happen, which situations someone avoids. Users trust the app more if none of that leaves the phone for good.
- **The app needs three cloud models.** Speech to text that keeps repeats and fillers, a voice for replies, and Claude for the Talk partner and the coach review after Practice.
- **One person builds it, and there is no budget for ops.** No database to run, no on-call, ship JS changes by OTA.

The Anthropic key can't ship in the app, so something has to sit in between.

## Decision

Keep all user state on the phone, and run one stateless Cloudflare Worker (`onset-api`) that only forwards requests to models.

**On the phone (Expo, `mobile/`)**
- Native modules `onset-mic` and `onset-face` capture audio and face landmarks.
- The engine measures sound and finds blocks on the device. That's `engine/acoustics.ts` and `analysis.ts`, plus the shared JS synced from `server/`. Server tests cover it (65 passing).
- All state is one JSON blob in `expo-sqlite/kv-store` (`src/store.ts`): profile, ladder, reports, your lines, face calibration and settings.
- Reminders are local notifications. No push server.

**In the Worker (`worker/src/index.mjs`)**

| Route | Goes to | Notes |
|---|---|---|
| `POST /api/transcribe` | Workers AI `whisper-large-v3-turbo` | Prompt biased to keep repeats; word timings returned |
| `POST /api/speak` | Workers AI `aura-2-en` | 4 voices, text capped at 2,000 chars |
| `POST /api/chat` | Claude `claude-opus-5-5` | Streams NDJSON; history capped at 40 messages |
| `POST /api/coach` | Claude `claude-opus-5-5` | One JSON review and drill per Practice turn |
| `GET /api/health` | none | Model names and voices |

- **Gate:** header `x-onset-key` must match `APP_KEY`. Then a Cloudflare rate limit of 60 requests per minute, keyed on `x-onset-device`.
- **Stored:** nothing. Audio streams into Whisper and is gone. Logs are Cloudflare observability only.

**Dev only (`server/index.mjs`):** the same routes plus `/api/analyze` and `/api/profile`, running local Whisper (`stt_worker.py`) and Kokoro TTS. The production app doesn't use it.

## Options considered

### Option A: Stateless edge proxy, data on the phone (chosen)

| Dimension | Assessment |
|---|---|
| Complexity | Low. One 110-line Worker, no database |
| Cost | Pay per model call. No idle cost |
| Scalability | Workers scale on their own. Model spend is the only limit |
| Privacy | Strong. The server holds nothing to leak or subpoena |
| Team familiarity | High. Already shipped |

**Pros:** nearly nothing to operate. There's an easy privacy story to tell users, and JS-only changes ship by OTA.
**Cons:** no accounts, so there's no restore on a new phone and no sync between devices. The gate is weak (see below). And you can't see how people use the app beyond Worker logs.

### Option B: Accounts plus a server database (Supabase or D1)

| Dimension | Assessment |
|---|---|
| Complexity | Medium to high: auth, schema, migrations, row-level security, deletion flows |
| Cost | Small fixed monthly cost plus time to run it |
| Scalability | Fine at this size |
| Privacy | Weaker. Speech data sits on a server you're responsible for |
| Team familiarity | Medium (Shake On It uses Supabase) |

**Pros:** backup and restore, multiple devices, real per-user auth and rate limits, usage analytics.
**Cons:** you take on custody of sensitive health-adjacent data, need a privacy policy and deletion requests, and lose "nothing leaves your phone" as a selling point.

### Option C: Phone calls the model APIs directly

Rejected. The Anthropic key would ship in the app bundle.

### Option D: Speech to text on the device (Apple Speech) instead of Whisper

| Dimension | Assessment |
|---|---|
| Complexity | Medium. New native module, so a new store build |
| Cost | Free per call |
| Privacy | Best. Audio never leaves the phone |
| Fit | Risky. Recognizers tend to "clean up" repeats and fillers, which are what Onset needs to see |

Deferred. Worth a test on recorded samples before deciding.

## Trade-off analysis

Option A puts privacy and low ops ahead of backup and abuse resistance. For a pre-launch app with a handful of TestFlight users, that's the right call. Two risks grow with the user count, and both can be fixed without moving to Option B:

1. **Anyone can spend your Claude budget.** `APP_KEY` ships inside the app, as the code comment admits, so anyone can pull it out. The rate limit keys on `x-onset-device`, a header the caller picks, so rotating it gets around the limit. Neither `/api/chat` nor `/api/coach` caps message length or total body size, and `/api/transcribe` doesn't cap audio size. One script could run up real Opus spend.
2. **Losing the phone means losing all progress.** There is no export and no restore. For a practice app built on a long-term record, that hurts the most loyal users most.

One smaller cost question: chat runs on Opus, the most expensive tier, for short conversational turns. A cheaper model for `/api/chat`, with Opus kept for `/api/coach`, could cut spend a lot. Tone would need checking against the copy rules first.

## Consequences

- **Easier:** shipping, privacy claims, App Store privacy labels (mostly "data not collected"), and zero server upkeep.
- **Harder:** per-user features that need a server, like sharing with a speech therapist, cross-device use or analytics. Every one would reopen this ADR.
- **Revisit when:** there are public users or a public repo, Claude spend becomes noticeable, or someone asks to move to a new phone.

## Action items

Hardening, without changing the architecture:

1. [ ] Set a monthly spend limit on the Anthropic workspace that holds the Worker's key. This is the cheapest backstop.
2. [ ] In the Worker, cap each message at about 2,000 chars, total chat body at about 32 KB, and coach `transcript` length. Reject audio over about 5 MB, which is several minutes of 16 kHz WAV.
3. [ ] Add a second rate limit keyed on `CF-Connecting-IP`, so rotating device IDs doesn't get around it.
4. [ ] Replace the shared app key with Apple App Attest. That needs a native module and a new build, so batch it with the next native change.
5. [ ] Try a cheaper model for `/api/chat` on saved Talk transcripts and compare tone. Keep Opus for `/api/coach`.
6. [ ] Check that the kv-store SQLite file is in iCloud device backup. If it is, phone-to-phone restore already works. If not, add "Export my data" in Settings under Your data.
7. [ ] Before making the repo public, finish items 1 to 4.

Follow-ups:

8. [ ] Test Apple on-device speech on recorded samples that have repeats and blocks (Option D).
9. [ ] Write ADR-002 if accounts become necessary, for example to share progress with a speech therapist.
