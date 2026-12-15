# Onset

A speaking partner and practice companion for adults who stutter. Talk is a conversation that never comments on how you speak. Practice listens to the sound of your speech and tells you, out loud, what it heard.

The destination is a native iPhone app on TestFlight. `mobile/` is that app (Expo SDK 57, EAS project `@robertcarrington/onset`), and `worker/` is its hosted half (Cloudflare Worker `onset-api`). The design is the "Onset iOS" file in [Figma](https://www.figma.com/design/t0NfQ032ZapjhvbvljUhoB). The root project is the older web client, which still exercises the same engine.

## How the iPhone app is split

The phone records raw audio with a small native module (`mobile/modules/onset-mic`), measures it in TypeScript (`mobile/src/engine/acoustics.ts`), and runs the same judge code as the server. `npm --prefix mobile run sync` copies `analyze.mjs`, `targets.mjs`, `profile.mjs`, and the reply rules into `mobile/src/engine/shared/`, so edit them in `server/`.

The Worker turns audio into words (Whisper turbo on Workers AI), words into a voice (Deepgram Aura-2 on Workers AI), and proxies Claude. The Anthropic key is a Cloudflare secret and never ships in the app. Audio passes through Cloudflare to be transcribed. Nothing is stored there, and the profile lives on the phone. Talk is never measured on either side.

JavaScript changes ship without a new build: `EAS_NO_VCS=1 npx eas-cli update --channel production --environment production`. New native packages need a new build.

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:5174. The API runs on port 8788 and needs `ANTHROPIC_API_KEY` in `.env` (copy `.env.example`). Listening and the voice both run on this machine with no other keys. Without a key the partner answers in mock mode.

## How a turn works

The hard rule: no silence, timer, or voice-activity detector ever ends a turn. Only a tap does.

**Talk.** You tap, speak for as long as you need, and tap Done. If the sentence stopped partway, the partner sends no reply and the mic reopens, so you can finish. A second Done always gets an answer. "I wasn't finished" takes back a reply and keeps listening. "Let this one go" throws the turn away. Nothing about how a Talk turn sounded is calculated.

**Practice.** You tap, speak, and tap Done. There is no conversational reply. The partner says what it heard right away, and the written review and drill fill in behind it, so you can go straight into another try. Tick "I'm stretching on purpose" during stretched-syllable work, or held sounds count as prolongations.

## The analyzer

Two files, kept apart on purpose:

- `server/acoustics.py` measures the waveform and decides nothing. It uses numpy only.
- `server/targets.mjs` judges those measurements. Every threshold sits in one `LIMITS` block so a speech-language pathologist can read and change them.

| Finding | What it rests on |
|---|---|
| Probable block | A gap of at least 0.5 s mid-sentence, with a confidence that rises when the voice stops and restarts abruptly |
| Held sound | At least 0.5 s where the spectrum stops changing |
| Sound repetition | At least 3 alike sound units, and more units than the words there have syllables |
| Word repetition, fillers | The transcript, in `server/analyze.mjs` |
| Hard or gentle onset | How fast the voice rises, and how soon the harmonics arrive. Both have to agree. Loudness alone never decides it |
| Pressed contact | A burst or hiss louder than the vowel after it |
| Loudness spike | One syllable well above the others in its phrase |
| Trailing off | The last two syllables well below the phrase |
| Cut-off ending | The voice stops very abruptly at a phrase end |
| Voicing break | At least 0.25 s of lost voicing inside a phrase |

Pitch jumps are measured but not judged, because fluent speech reached the same size.

Whisper's word times can sit seconds from the audio, most of all around repetitions and long pauses, and every finding lands on a word by its time. `alignWords` in `server/analyze.mjs` moves drifted words back onto the speech the phone measured, choosing which words fit each stretch by syllable count. With audio to check against, a block or a held word from Whisper's timing alone doesn't count: the sound has to agree. Whisper's silence filter stays on, because turning it off left the drift and invented words on a silent clip.

The microphone runs with echo cancellation, noise suppression, and gain control off, because each one rewrites the signal being measured. A noisy or clipped recording still gets stutter findings, but the partner says it can't judge onsets. All measures are relative, because distance from the mic changes absolute level.

### What it has been tested on

No real stuttered speech has gone through it. The check below used 80 fluent lines in four synthetic voices, then controlled edits of those lines with a known answer. It shows the logic works and that fluent speech doesn't trip it. It doesn't show how it does on a real person.

| Finding | Fluent lines falsely flagged, of 80 | Edited lines caught |
|---|---|---|
| Probable block | 0 | 80 of 80 |
| Held sound | 0 | 71 of 71 |
| Sound repetition, with word repetition | 0 | 62 of 80 |
| Loudness spike | 3 | about 63 of 80 |
| Trailing off | 1 | 8 of 80 |
| Gentle onset, first phrase | not applicable | 31 of 32 |

Three things sit behind those numbers:

- **Fluent speech has a guard.** `server/fluent.test.mjs` fails if any of the 80 fluent lines is called a block, a held sound or a repetition. A looser version shipped from Dec 10 to 15, 2026 and called 11 blocks and 9 repeats that weren't there.
- **Hard onset means "not eased in."** Fluent synthetic speech reads as hard about as often as the edited hard lines, because ordinary speech isn't gentle. Gentle and not-gentle separate cleanly. Fast and very fast do not.
- **The thresholds are starting points.** No published source gives millisecond cutoffs: the Hollins and Kassel criteria are proprietary. The best published system caught 58.5% of what therapists caught at 71.5%, on 3,586 recordings from 65 people who stutter (US patent 10,789,966).

Not measured at all: full breath, creaky voice, and tension as such. Word avoidance and substitution are not built. They need known-script tasks and a one-tap self-report.

`eval/` reproduces all of this. The next step is labeled recordings of real hard and gentle onsets.

## Engines

| Job | Engine | Where |
|---|---|---|
| Listening | faster-whisper `small.en`, set up to keep repeats and never end a turn | This machine |
| Partner and coach | Claude `claude-opus-5-5`, with server-side fallback to another model enabled on chat | Anthropic |
| Voice | Kokoro-82M, Apache 2.0 | This machine |

Cloud listening (AssemblyAI, OpenAI) and a hosted voice (OpenAI) exist as explicit opt-ins. Cloud listening has no acoustic measurements, so Practice falls back to what the words show.

## The profile

`server/profile.mjs` folds each Practice turn into a personal profile: event rate per exposure by sound, sound class, position, and type, plus target errors per phrase and which opening sounds the hard onsets land on. Old counts decay, so hotspots fade when they stop firing and return if they come back. It lives in `data/profile-default.json`. No audio is kept.

## Tests

```bash
npm test
```

## Layout

```
server/index.mjs         routes: chat, transcribe, speak, analyze, coach, profile, health
server/stt.mjs           listening: local worker, optional cloud
server/stt_worker.py     Whisper plus the acoustic pass, kept loaded in memory
server/acoustics.py      waveform measurements
server/targets.mjs       thresholds, judgments, the spoken line
server/analyze.mjs       stutter events from words and timings
server/profile.mjs       personal profile with decay
server/coach.mjs         written review and drill
server/tts.mjs           Kokoro, optional hosted voice
server/reply.mjs         the finish-your-sentence rule
server/copy-rules.mjs    phrases the partner must never say
src/App.tsx              Talk and Practice screens
src/speech.ts            listeners and speakers
design/                  UX spec, engine needs, prototype
eval/                    the corpus check behind the table above
```
