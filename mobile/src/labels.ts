export const EVENT_LABEL: Record<string, string> = {
  block: "probable block",
  prolongation: "prolongation",
  sound_repetition: "sound repetition",
  word_repetition: "word repetition",
  interjection: "interjection",
};

export const ERROR_LABEL: Record<string, string> = {
  hard_onset: "hard onset",
  pressed_contact: "pressed contact",
  loudness_spike: "loudness spike",
  trail_off: "trailing off",
  cut_off: "cut-off ending",
  voicing_break: "voicing break",
  rushed: "rushed pace",
};

// One next step for the finding that came first.
export const TRY_THIS: Record<string, string> = {
  hard_onset: "Start the first sound with air moving, and let your voice rise into it.",
  pressed_contact: "Touch the first consonant lightly, then move on to the vowel.",
  loudness_spike: "Keep the loudness even across the whole phrase.",
  trail_off: "Carry your voice through to the last word.",
  cut_off: "Let the last sound fade out instead of stopping it.",
  voicing_break: "Keep your voice moving from one word into the next.",
  rushed: "Give each syllable its full length, most of all right after a word that got stuck.",
  block: "Go back to the start of that word and ease into its first sound.",
  prolongation: "If you held that on purpose, turn on \"I'm stretching on purpose\" and go again.",
  sound_repetition: "Stretch the first sound of that word a little instead of repeating it.",
  word_repetition: "Stretch the start of that word once and move on.",
  interjection: "Let the pause stay a pause, then start the next word.",
};
