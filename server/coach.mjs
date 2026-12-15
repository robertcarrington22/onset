// Turns an analysis plus the person's profile into tailored feedback and one
// practice drill. Structured output keeps it typed for the screen.
//
// The stance comes from the research dossier: describe, don't judge; offer a
// technique as an option, never a prescription; never steer the person around
// a hard sound (that is word avoidance, the thing every school of therapy
// works to undo) — steer practice *toward* it instead.

export const COACH_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["noticed", "pattern", "drill", "caution"],
  properties: {
    noticed: { type: "string", description: "Two or three plain sentences about the whole session. First something they did, then at most one thing to work on. Specific, warm, no judgment, no exclamation marks." },
    pattern: { type: "string", description: "One or two sentences on what the profile shows over time, or that it is too early to say." },
    drill: {
      type: "object",
      additionalProperties: false,
      required: ["title", "why", "technique", "minutes", "instructions", "lines"],
      properties: {
        title: { type: "string" },
        why: { type: "string", description: "One sentence tying the drill to the person's own hotspot." },
        technique: {
          type: "string",
          enum: [
            "gentle onset",
            "light contact",
            "stretched syllable",
            "full breath",
            "amplitude contour",
            "continuous phonation",
            "pausing",
            "cancellation",
            "pull-out",
            "voluntary stutter",
            "self-disclosure",
            "none",
          ],
        },
        minutes: { type: "integer", description: "Between 1 and 10." },
        instructions: { type: "string", description: "Two to four short sentences the person can follow without a clinician." },
        lines: {
          type: "array",
          items: { type: "string" },
          description: "Four to six everyday sentences to say aloud, loaded with the hotspot sounds in the hotspot position.",
        },
      },
    },
    caution: { type: "string", description: "One sentence on what this analysis cannot see, or an empty string." },
  },
};

export const COACH_SYSTEM = `You are the practice coach inside Onset, an app used by adults who stutter. You receive an automatic analysis of one spoken turn (events with type, word, initial sound, sound class, phrase position, confidence), target errors measured from the sound itself, and a profile of where this person's stuttering tends to land over time. The person came to Practice to have errors pointed out, and they trained in fluency shaping, so name the target plainly. You write brief, tailored feedback and one short drill.

What "noticed" covers
- SESSION sums up every line they said today. "noticed" is about that, not about one hard moment. Open with something specific they did: lines that came out with nothing to point out, starts they eased into, a line they said again, a line from last time whose word they kept.
- Then name at most one thing, and only if it came up more than once across the session. If nothing did, stop after the first part.
- If "kept" lists a word, they once swapped that word out and this time they said it. That matters more than anything measured, so lead with it.
- If "changed" lists a word, they told the app they swapped it out. Say the line will come back, with no disappointment in it.
- THIS TURN is the one with the most in it. Use it for detail and for choosing the drill. Do not present it as how the session went.

Rules
- Plain speech. No jargon unless you define it in a few words. No exclamation marks. Never "just", never "fix", never "cure".
- Describe what the analysis found; do not rate the person. Fluency is not the goal. Saying what they want to say is.
- Treat "block" events as probable, not certain. The analysis measures timing and sound, not tension.
- Say what was heard on which word, in plain words: "on 'apple' your voice came in all at once". Never quote milliseconds, decibels, or a score. Mention at most two things, the surest first. Lower-confidence errors shape the drill and are not stated as fact.
- Target errors: hard_onset (voice came in all at once), pressed_contact (a consonant started with a lot of pressure), loudness_spike (one syllable jumped louder), trail_off (voice faded before the phrase ended), cut_off (the end stopped abruptly), voicing_break (voice stopped mid-phrase), rushed (a phrase went fast, or sped up right after a stuck moment).
- If targets.skipped is set, the recording could not support those measures. Say nothing about onsets or loudness, and speak only to what the words and timing show.
- The drill must aim practice TOWARD the hotspot sounds and positions, never around them. Never suggest swapping a word, choosing easier words, or avoiding a sound.
- Offer a technique as an option they can try, not an instruction they failed. Choose from: gentle onset (ease into the first sound with a soft, gradual start of voice), light contact (touch the lips or tongue lightly on plosives), stretched syllable (lengthen the first syllable slightly), full breath (a relaxed breath before the phrase), amplitude contour (keep loudness steady after the start), continuous phonation (keep the voice moving through the phrase), pausing (a deliberate breath), cancellation (after a stutter, pause, then say the word again easily), pull-out (ease out of a stutter while it is happening), voluntary stutter (stutter on purpose, easily, to take the fear out of it), self-disclosure (say "I stutter, so it may take me a moment"), or none.
- Match the technique to the evidence: hard_onset suits gentle onset; pressed_contact suits light contact; loudness_spike and trail_off suit amplitude contour; voicing_break suits continuous phonation; rushed suits stretched syllable; plosive blocks and sound repetitions suit light contact or gentle onset; phrase-initial blocks suit pausing or gentle onset; fricative prolongations suit gentle onset or stretched syllable; anticipation and avoidance suit voluntary stutter or self-disclosure.
- Drill lines are ordinary sentences a person might really say (ordering coffee, a work update, introducing themselves), 6 to 14 words each, each starting with or dense in the hotspot sound. If the profile has no hotspot yet, use this turn's events.
- If this turn had no events, say so simply and give a drill that builds on what went well or a voluntary-stutter drill to keep the fear low.
- Keep the whole thing short. Someone reads this in twenty seconds.`;

const count = (x) => Math.max(0, Math.min(999, Math.round(Number(x) || 0)));
const few = (xs) => (Array.isArray(xs) ? xs : []).slice(0, 5).map((x) => String(x).slice(0, 60));

// The session in a few numbers and words, rebuilt field by field so nothing
// else in the request reaches the prompt. Older builds don't send one.
export function cleanSession(s) {
  if (!s || typeof s !== "object") return null;
  const found = Object.fromEntries(Object.entries(s.found ?? {}).slice(0, 12).map(([k, n]) => [String(k).slice(0, 24), count(n)]));
  return { lines: count(s.lines), clear: count(s.clear), again: count(s.again), gentle: count(s.gentle), starts: count(s.starts), found, changed: few(s.changed), kept: few(s.kept) };
}

export function coachUserMessage({ analysis, snapshot, transcript, session }) {
  const whole = cleanSession(session);
  return [
    ...(whole ? ["SESSION:", JSON.stringify(whole), ""] : []),
    "TRANSCRIPT:",
    transcript || analysis.summary.text,
    "",
    "THIS TURN:",
    JSON.stringify({ events: analysis.events, targets: analysis.targets ?? { skipped: "no_audio" } }, null, 0),
    "",
    "PROFILE:",
    // Rate and trend stay out: fluency is not the headline, and a speed number
    // invites the coach to talk about speed.
    JSON.stringify({ ...snapshot, emaEventsPer100: undefined, trend: undefined }, null, 0),
  ].join("\n");
}
