// Copied from server/analyze.mjs by scripts/sync-engine.mjs. Edit it there.
// Stutter-event analysis over a verbatim transcript with word timings.
//
// This sees two things: the words the engine kept, and when each one started
// and ended. From that it can find word repetitions, sound repetitions (when
// the engine keeps fragments like "p-p-pretty"), interjections, prolongations
// (a word held far longer than its syllables warrant), and probable blocks
// (an abnormal silence before a word mid-phrase). It cannot hear tension, so
// blocks are always "probable" with a confidence, never a verdict.
//
// Every event is tagged with the initial sound and sound class of the word it
// landed on and with its phrase position. Those tags feed the profile, which
// is what "tailored" practice is built from.
//
//   analyzeTurn({ text, words }) → { events, summary, wordInfo }
//   words: [{ text, start, end }] with times in seconds.

export const SOUND_CLASSES = ["plosive", "fricative", "affricate", "nasal", "liquid", "vowel", "other"];

const INTERJECTIONS = new Set(["um", "uh", "uhm", "umm", "er", "erm", "hmm", "hm", "mm", "mhm", "ah", "eh", "uhh", "ahh"]);
const COMMON_SHORT = new Set(["a", "i", "an", "am", "as", "at", "be", "by", "do", "go", "he", "if", "in", "is", "it", "me", "my", "no", "of", "oh", "ok", "on", "or", "so", "to", "up", "us", "we"]);
const CONTINUANTS = new Set(["fricative", "nasal", "liquid", "vowel"]);

// Thresholds. Loosened in Dec 2026 to catch more: with audio, a timing-only
// block or prolongation still has to be confirmed by the sound (targets.mjs),
// so these mostly decide what the sound can confirm.
const T = {
  blockGap: 0.5, // seconds of silence before a mid-phrase word
  blockGapAfterPunct: 2.0, // after a sentence end, pauses are usually thought
  initialBlockGap: 1.5, // silence before the very first word
  prolongMin: 0.6, // seconds
  prolongRatio: 2.0, // × expected duration for the word's syllable count
  secPerSyllable: 0.22,
};

export function normalizeToken(raw) {
  return String(raw ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9'\-]/g, "")
    .replace(/^-+|-+$/g, "");
}

export function endsSentence(raw) {
  return /[.!?…]["')\]]*$/.test(String(raw ?? "").trim());
}

export function syllables(word) {
  const w = normalizeToken(word).replace(/-/g, "");
  if (!w) return 1;
  let count = (w.match(/[aeiouy]+/g) || []).length;
  if (w.length > 2 && w.endsWith("e") && !/[aeiouy]e$/.test(w) && !w.endsWith("le")) count -= 1;
  return Math.max(1, count);
}

// Initial sound of a word as an English speaker would say it, with its
// articulatory class. Grapheme-based; good enough to rank hotspots.
export function initialSound(word) {
  const w = normalizeToken(word).replace(/^-+/, "");
  if (!w) return { sound: "", cls: "other" };
  const two = w.slice(0, 2);
  const one = w[0];
  const digraphs = {
    th: "fricative", sh: "fricative", ph: "fricative", wh: "liquid", ch: "affricate",
    kn: "nasal", wr: "liquid", qu: "plosive", gn: "nasal", ps: "fricative",
  };
  if (digraphs[two]) {
    const spoken = two === "kn" ? "n" : two === "wr" ? "r" : two === "ph" ? "f" : two === "wh" ? "w" : two === "gn" ? "n" : two === "ps" ? "s" : two === "qu" ? "k" : two;
    return { sound: spoken, cls: digraphs[two] };
  }
  if ("aeiou".includes(one)) return { sound: one, cls: "vowel" };
  if ("pbtdkg".includes(one)) return { sound: one, cls: "plosive" };
  if (one === "c") return /^c[eiy]/.test(w) ? { sound: "s", cls: "fricative" } : { sound: "k", cls: "plosive" };
  if ("fvszh".includes(one)) return { sound: one, cls: "fricative" };
  if (one === "x") return { sound: "z", cls: "fricative" };
  if (one === "j") return { sound: "j", cls: "affricate" };
  if ("mn".includes(one)) return { sound: one, cls: "nasal" };
  if ("lrwy".includes(one)) return { sound: one, cls: "liquid" };
  return { sound: one, cls: "other" };
}

// "p-p-pretty", "j-j-j-just", "th-th-that" → the stuttered onset and the word.
// Real hyphenated words ("well-known", "co-op") don't match: the repeated
// piece must be 1–3 letters and the final piece must begin with it.
function splitSoundRepetition(raw) {
  const parts = normalizeToken(raw).split("-").filter(Boolean);
  if (parts.length < 2) return null;
  const frag = parts[0];
  if (frag.length > 3) return null;
  const fragments = parts.slice(0, -1);
  const last = parts[parts.length - 1];
  if (!fragments.every((p) => p === frag) || !last.startsWith(frag)) return null;
  const isWord = last.length > frag.length;
  return { fragment: frag, word: isWord ? last : frag, times: fragments.length + (isWord ? 0 : 1) };
}

function confidenceFromGap(gap, base) {
  if (gap >= 3) return 0.95;
  if (gap >= 1.5) return 0.8;
  if (gap >= base) return 0.55;
  return 0;
}

// Whisper's word times can sit seconds away from the audio, most of all around
// repetitions and long pauses, and every finding lands on a word by its time.
// The phone's measured stretches of speech are the true clock, so the words are
// laid back onto them. Which words went in which stretch is decided by how many
// syllables each stretch held, and Whisper's own pauses and punctuation settle
// the close calls.
const ALIGN = {
  durationWeight: 0.25, // syllable counts are the better evidence
  innerPause: 0.3, // seconds; a pause this long in Whisper suggests a real break
  noBreakCost: 0.15, // splitting words Whisper ran together
  fragment: 0.3, // seconds; sound shorter than this can be the start of a repeat that Whisper dropped
  tooFast: 0.6, // nobody says words in under this share of their usual time
  closeEnough: 0.3, // seconds
};

function groupCost(words, from, to, phrase) {
  const seconds = Math.max(0.01, phrase.end - phrase.start);
  const units = phrase.contour?.nuclei ?? Math.max(1, Math.round(seconds / T.secPerSyllable));
  const said = words.slice(from, to).reduce((sum, w) => sum + syllables(w.text), 0);
  let cost = (said - units) ** 2 / Math.max(said, units, 1);
  if (!said) return cost * Math.min(1, seconds / ALIGN.fragment);
  const expected = said * T.secPerSyllable + 0.08 * (to - from);
  cost += ALIGN.durationWeight * Math.log(seconds / expected) ** 2;
  if (seconds < expected * ALIGN.tooFast) cost += 1;
  for (let i = from + 1; i < to; i++) {
    const pause = words[i].start - words[i - 1].end;
    if (pause >= ALIGN.innerPause) cost += Math.min(1, pause);
  }
  if (from > 0) {
    const pause = words[from].start - words[from - 1].end;
    if (pause < ALIGN.innerPause && !/[.,;:!?…]["')\]]*$/.test(words[from - 1].text.trim())) cost += ALIGN.noBreakCost;
  }
  return cost;
}

// Close timing stays as it is. Whisper's small slips carry information, because a
// word it stretched or a hole it left is how a dropped sound repetition shows up
// later. Words that have drifted move to their stretch, and squeeze in if needed.
function layOut(words, phrase) {
  const first = words[0].start;
  const last = words[words.length - 1].end;
  if (Math.abs(first - phrase.start) <= ALIGN.closeEnough && last <= phrase.end + ALIGN.closeEnough) return words;
  const pace = Math.min(1, (phrase.end - phrase.start) / Math.max(0.02, last - first));
  return words.map((w) => ({
    ...w,
    start: round(phrase.start + (w.start - first) * pace),
    end: round(phrase.start + (w.end - first) * pace),
  }));
}

export function alignWords(words = [], acoustic = null) {
  const phrases = acoustic?.phrases ?? [];
  if (!words.length || !phrases.length || !acoustic.quality?.ok) return words;
  const n = words.length;
  const m = phrases.length;
  const best = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(Infinity));
  const from = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  best[0][0] = 0;
  for (let k = 1; k <= m; k++) {
    for (let i = 0; i <= n; i++) {
      for (let j = 0; j <= i; j++) {
        if (best[k - 1][j] === Infinity) continue;
        const cost = best[k - 1][j] + groupCost(words, j, i, phrases[k - 1]);
        if (cost < best[k][i]) {
          best[k][i] = cost;
          from[k][i] = j;
        }
      }
    }
  }
  const out = [];
  for (let k = m, i = n; k > 0; k--) {
    const j = from[k][i];
    if (i > j) out.unshift(...layOut(words.slice(j, i), phrases[k - 1]));
    i = j;
  }
  return out;
}

export function analyzeTurn({ text = "", words = [], recordingStart = 0 } = {}) {
  const toks = (Array.isArray(words) ? words : [])
    .map((w) => ({
      raw: String(w.text ?? ""),
      norm: normalizeToken(w.text),
      start: Number(w.start),
      end: Number(w.end),
    }))
    .filter((w) => w.norm && Number.isFinite(w.start) && Number.isFinite(w.end));

  const events = [];
  const wordInfo = toks.map((w, i) => {
    const prev = toks[i - 1];
    const gap = prev ? Math.max(0, w.start - prev.end) : Math.max(0, w.start - recordingStart);
    const phraseInitial = i === 0 || (prev && endsSentence(prev.raw));
    const sr = splitSoundRepetition(w.raw);
    const spoken = sr ? sr.word : w.norm;
    const { sound, cls } = initialSound(spoken);
    return { index: i, raw: w.raw, word: spoken, start: w.start, end: w.end, gap, phraseInitial, sound, cls, syllables: syllables(spoken) };
  });

  const push = (type, i, extra, confidence) => {
    const info = wordInfo[i];
    events.push({
      type,
      index: i,
      word: info.word,
      raw: info.raw,
      start: info.start,
      end: info.end,
      sound: info.sound,
      cls: info.cls,
      position: info.phraseInitial ? "phrase-initial" : "mid",
      confidence: Math.round(confidence * 100) / 100,
      ...extra,
    });
  };

  for (let i = 0; i < toks.length; i++) {
    const w = toks[i];
    const info = wordInfo[i];
    const next = toks[i + 1];

    // Interjections
    if (INTERJECTIONS.has(w.norm)) {
      push("interjection", i, {}, 0.9);
      continue;
    }

    // Sound repetitions kept inside one token ("p-p-pretty")
    const sr = splitSoundRepetition(w.raw);
    if (sr && sr.times >= 2) {
      push("sound_repetition", i, { fragment: sr.fragment, times: sr.times }, 0.9);
    } else if (next) {
      // ...or split across tokens: "b-" / "boss", or "pr" / "pretty".
      const frag = w.norm.replace(/-+$/, "");
      const isFragment =
        frag.length > 0 &&
        frag.length <= 3 &&
        !COMMON_SHORT.has(frag) &&
        !INTERJECTIONS.has(frag) &&
        next.norm.length > frag.length &&
        next.norm.startsWith(frag);
      if (isFragment) {
        // Count how many fragments precede the word.
        let j = i;
        let times = 0;
        while (j < toks.length && toks[j].norm.replace(/-+$/, "") === frag && toks[j].norm.length < toks[j + 1]?.norm.length) {
          times += 1;
          j += 1;
        }
        if (j < toks.length && toks[j].norm.startsWith(frag)) {
          // Attach the event to the completed word.
          push("sound_repetition", j, { fragment: frag, times: times + 1 }, times >= 2 ? 0.9 : 0.7);
          i = j;
          continue;
        }
      }
    }

    // Phrase repetitions ("I want I want to"): two or three words said again
    // straight away. Marked on the first word of the copy that went on.
    let phraseRun = null;
    for (const n of [3, 2]) {
      const same = (a, b) => toks.slice(a, a + n).every((t, k) => toks[b + k] && t.norm === toks[b + k].norm);
      if (i + 2 * n > toks.length || !same(i, i + n)) continue;
      if (toks.slice(i, i + n).every((t) => INTERJECTIONS.has(t.norm))) continue;
      let times = 2;
      while (i + (times + 1) * n <= toks.length && same(i, i + times * n)) times += 1;
      phraseRun = { n, times };
      break;
    }
    if (phraseRun) {
      const { n, times } = phraseRun;
      const last = i + n * (times - 1);
      const phrase = toks.slice(i, i + n).map((t) => (t.norm === "i" ? "I" : t.norm)).join(" ");
      push("word_repetition", last, { times, phrase }, times >= 3 ? 0.9 : 0.65);
      i = last - 1;
      continue;
    }

    // Word repetitions ("I I I", "the the")
    if (next && next.norm === w.norm && !INTERJECTIONS.has(w.norm)) {
      let j = i + 1;
      while (j < toks.length && toks[j].norm === w.norm) j += 1;
      const run = j - i;
      push("word_repetition", j - 1, { times: run }, run >= 3 ? 0.9 : 0.6);
      i = j - 1;
      continue;
    }

    // Probable blocks: silence before this word
    if (i === 0) {
      if (info.gap >= T.initialBlockGap) push("block", i, { gap: round(info.gap) }, 0.45);
    } else {
      const base = endsSentence(toks[i - 1].raw) ? T.blockGapAfterPunct : T.blockGap;
      const c = confidenceFromGap(info.gap, base);
      if (c > 0) push("block", i, { gap: round(info.gap) }, endsSentence(toks[i - 1].raw) ? Math.min(c, 0.55) : c);
    }

    // Prolongations: held far longer than the syllable count warrants
    const dur = w.end - w.start;
    const expected = info.syllables * T.secPerSyllable + 0.08;
    if (dur >= T.prolongMin && dur >= expected * T.prolongRatio) {
      const ratio = dur / expected;
      let c = ratio >= 5 ? 0.85 : ratio >= 3.5 ? 0.7 : 0.55;
      if (CONTINUANTS.has(info.cls)) c = Math.min(0.95, c + 0.1);
      push("prolongation", i, { duration: round(dur), expected: round(expected) }, c);
    }
  }

  // Summary
  const speaking = toks.length ? toks[toks.length - 1].end - toks[0].start : 0;
  const byType = {};
  for (const e of events) byType[e.type] = (byType[e.type] || 0) + 1;
  const longestPause = Math.max(0, ...wordInfo.slice(1).map((w) => w.gap));
  const eventsPer100 = toks.length ? (events.length / toks.length) * 100 : 0;

  return {
    events,
    wordInfo,
    summary: {
      words: toks.length,
      speakingSeconds: round(speaking),
      wordsPerMinute: speaking > 0 ? Math.round((toks.length / speaking) * 60) : 0,
      longestPause: round(longestPause),
      events: events.length,
      eventsPer100Words: round(eventsPer100),
      byType,
      text: text || toks.map((t) => t.raw).join(" "),
    },
  };
}

function round(n) {
  return Math.round(n * 100) / 100;
}
