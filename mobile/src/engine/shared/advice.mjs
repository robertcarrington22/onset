// Copied from server/advice.mjs by scripts/sync-engine.mjs. Edit it there.
// A practice plan from the record: which sounds to work on, and one technique
// to try while doing it. Pure logic, so the phone runs it unchanged.
//
// The sounds come from two places. What the person marked as hard for them
// comes first, because they know their anticipation better than any mic does.
// Then the sounds where events have landed most often, once there's enough
// practice to say so. The technique follows the same evidence the coach uses:
// what the sound showed first, then where in the phrase, then the kind of
// sound. It's offered as something to try, never as something they got wrong.

import { initialSound } from "./analyze.mjs";

export const TECHNIQUES = {
  "gentle onset": "Ease into the first sound. Let your voice start soft and grow from there.",
  "light contact": "Touch your lips or tongue together lightly on the first sound, then let it go.",
  "stretched syllable": "Stretch the first syllable a little longer than usual, then carry on at your own pace.",
  "amplitude contour": "Once you've started, keep your loudness about the same all the way to the end.",
  "continuous phonation": "Keep your voice moving from one word into the next, as if the line were one long word.",
  pausing: "Leave a short pause on purpose before the line, then let the first word start softly.",
  "voluntary stutter": "Stutter on purpose, easily, on a few first sounds. It takes some of the weight off them.",
};

// What the card calls each one. The clinical names stay as keys, since the
// coach and a speech therapist use them.
export const TECHNIQUE_NAMES = {
  "gentle onset": "gentle onset",
  "light contact": "light contact",
  "stretched syllable": "a stretched first syllable",
  "amplitude contour": "steady loudness",
  "continuous phonation": "keeping your voice moving",
  pausing: "a pause first",
  "voluntary stutter": "stuttering on purpose",
};

// Enough Practice to call something a pattern: about two sessions of lines.
export const ADVICE_TURNS = 16;

const BY_TARGET = {
  hard_onset: "gentle onset",
  pressed_contact: "light contact",
  loudness_spike: "amplitude contour",
  trail_off: "amplitude contour",
  cut_off: "amplitude contour",
  voicing_break: "continuous phonation",
  rushed: "stretched syllable",
};

const BY_CLASS = {
  plosive: "light contact",
  affricate: "light contact",
  fricative: "stretched syllable",
  vowel: "gentle onset",
  nasal: "gentle onset",
  liquid: "gentle onset",
};

const listed = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

export function practicePlan(snapshot, marked = []) {
  const ready = snapshot.turns >= ADVICE_TURNS;
  const measured = ready ? snapshot.hotSounds.filter((h) => h.rate > 0 && h.events >= 1).map((h) => h.key) : [];
  const sounds = [...new Set([...marked, ...measured])].slice(0, 4);
  if (!sounds.length) return null;

  const target = ready ? snapshot.targets?.[0]?.key : null;
  const openers = ready && snapshot.byPosition?.[0]?.key === "phrase-initial" && (snapshot.byType?.block ?? 0) >= 2;
  const cls = initialSound(sounds[0]).cls;
  const technique = (target && BY_TARGET[target]) || (openers ? "pausing" : null) || BY_CLASS[cls] || "gentle onset";

  const fromMarks = marked.filter((x) => sounds.includes(x));
  const fromRecord = sounds.filter((x) => !marked.includes(x));
  const why = [
    fromMarks.length ? `You marked ${listed(fromMarks)} as hard for you.` : "",
    fromRecord.length ? `${fromMarks.length ? "In practice, " : ""}${listed(fromRecord)} words are where things have shown up most.` : "",
  ]
    .filter(Boolean)
    .join(" ");
  const because =
    target && BY_TARGET[target] === technique
      ? "It matches what the sound of your lines has shown most."
      : openers && technique === "pausing"
        ? "Most of what shows up lands on the first word of a line."
        : "";

  return { sounds, technique, name: TECHNIQUE_NAMES[technique], how: TECHNIQUES[technique], why, because };
}
