// Copied from server/targets.mjs by scripts/sync-engine.mjs. Edit it there.
// Turns acoustic measurements into findings about one turn of speech.
//
// server/acoustics.py measures. This file decides, and every threshold it uses
// is in the block below so a speech-language pathologist can read and change
// them without touching any signal code. No published source gives millisecond
// cutoffs for a hard onset: the Hollins and Kassel criteria are proprietary, and
// the patents leave them as calibrated values. So these numbers are starting
// points, set from known signals and fluent speech, and they lean toward saying
// nothing. A wrong correction costs more than a missed one.
//
// Pitch jumps are measured but not judged. Fluent speech ran right up to the
// octave-error cutoff, so nothing yet separates a tense jump from ordinary
// intonation. They come back when labeled recordings can draw that line.
//
// A hard onset is only called when the rise and the harmonics agree, because
// loudness alone performed no better than chance in the one published test
// (US patent 10,789,966), and even that purpose-built system caught 58% of what
// therapists heard. Findings are what it heard, not what happened.
//
// Dec 2026: tuned toward catching more. Every start after a silence is checked,
// not only phrase starts; short silences with a sharp stop and release count as
// blocks; a sound said twice beyond what the words explain is a repetition; and
// the pace of each phrase is measured, most of all right after a stuck moment.
// Everything still goes on the record with its confidence, and only the surest
// finding is said out loud.

import { checkFace } from "./face.mjs";

export const LIMITS = {
  onset: {
    hardRiseMs: 60, // full level reached this fast (was 45 before the Dec 2026 sensitivity pass)
    hardEarlyDb: 5, // already this close to peak 30 ms in (was 4)
    hardBalanceDb: -6, // harmonics this strong in the first 50 ms (patent midpoint is about -8)
    gentleShiftDb: 7, // harmonics arriving this much later means it was eased in
    gentleRiseMs: 90,
    gentleEarlyDb: 6,
  },
  contact: {
    pressedDb: 2, // burst or hiss this far above the following vowel; fluent speech reached 2.6
  },
  amplitude: {
    spikeDb: 9, // one syllable this far above the others in its phrase
    trailDb: 9, // last two syllables this far below the phrase; one fluent line in 78 reached it
    minNuclei: 4,
    abruptFallMs: 30, // voice cut off this fast at a phrase end
  },
  phonation: {
    minBreak: 0.2, // seconds; longer than a stop closure. Phrases split at 0.25 s, so breaks run 0.2 to 0.25 s
  },
  repetition: {
    minTimes: 2, // two alike syllables are ordinary unless they sit inside one word that can't account for them
    minExtra: 1, // units beyond what the words there can account for
    minExtraTwice: 0.5, // the same, for a sound said twice inside a single word
  },
  block: {
    minGap: 0.5, // seconds; the measurement literature's cutoff
    shortGap: 0.25, // a shorter silence counts only with a sharp stop or release around it
    abruptFallMs: 40,
    abruptRiseMs: 45,
  },
  pace: {
    minNuclei: 4, // syllables in a phrase before its pace means anything
    fastSps: 6.5, // syllables a second; conversational speech runs about 4 to 6
    burst: 1.3, // this many times the turn's own pace right after a stuck moment is rushing out of it
  },
  speak: {
    minConfidence: 0.6, // below this it goes in the record but is not said aloud
  },
};

const ERROR_NAMES = {
  hard_onset: "hard onset",
  pressed_contact: "pressed contact",
  loudness_spike: "loudness spike",
  trail_off: "trailing off",
  cut_off: "cut-off ending",
  voicing_break: "voicing break",
  rushed: "rushed pace",
};
export { ERROR_NAMES };

// Word whose sound was happening at time t, or the next one to start.
function wordAt(wordInfo, t) {
  let best = null;
  for (const w of wordInfo) {
    if (t <= w.end + 0.02) {
      best = w;
      break;
    }
  }
  if (!best || best.start - t > 0.6) return null;
  return best;
}

// Word being said up to time t. Whisper often ends a word before the sound does,
// so phrase endings look back rather than ahead.
function wordBefore(wordInfo, t) {
  let best = null;
  for (const w of wordInfo) if (w.start <= t) best = w;
  return best;
}

function tag(w) {
  return w
    ? { index: w.index, word: w.word, sound: w.sound, cls: w.cls, position: w.phraseInitial ? "phrase-initial" : "mid" }
    : { index: null, word: null, sound: "", cls: "other", position: "mid" };
}

// Syllables of neighbouring words often sound alike, so likeness alone can't
// call a repetition. Whisper tends to tidy a sound repetition away and stretch
// the word across it, which leaves a mark: more sound units than the words in
// that stretch have syllables.
function extraUnits(r, wordInfo) {
  let expected = 0;
  for (const w of wordInfo) {
    const overlap = Math.min(r.end, w.end) - Math.max(r.start, w.start);
    if (overlap > 0) expected += ((w.syllables ?? 1) * overlap) / Math.max(0.01, w.end - w.start);
  }
  return r.times - 1 - expected;
}

function afterSentence(wordInfo, w) {
  const prev = w ? wordInfo[w.index - 1] : null;
  return !prev || /[.!?…]["')\]]*$/.test(prev.raw.trim());
}

function afterComma(wordInfo, w) {
  const prev = w ? wordInfo[w.index - 1] : null;
  return Boolean(prev && /[,;:—-]["')\]]*$/.test(prev.raw.trim()));
}

// Fading into a block mid-sentence isn't trailing off. The phrase never ended.
function endsThought(wordInfo, w) {
  return !w || w.index === wordInfo.length - 1 || /[.,;:!?…]["')\]]*$/.test(w.raw.trim());
}

export function judgeOnset(onset) {
  if (!onset) return { verdict: "unknown", confidence: 0 };
  const L = LIMITS.onset;
  if (onset.kind !== "voiced") {
    if (onset.contact_db !== null && onset.contact_db >= LIMITS.contact.pressedDb) {
      return { verdict: "pressed", confidence: 0.45 };
    }
    return { verdict: "unknown", confidence: 0 };
  }
  const abrupt = onset.rise_ms <= L.hardRiseMs && onset.early_db <= L.hardEarlyDb;
  const known = onset.h2h1_db !== null && onset.h2h1_shift_db !== null;
  const harmonicsAtOnce = known && onset.h2h1_db >= L.hardBalanceDb && onset.h2h1_shift_db < L.gentleShiftDb;
  const easedIn = known && onset.h2h1_shift_db >= L.gentleShiftDb;
  if (onset.rise_ms >= L.gentleRiseMs && onset.early_db >= L.gentleEarlyDb) {
    return { verdict: "gentle", confidence: easedIn ? 0.75 : 0.55 };
  }
  if (abrupt && harmonicsAtOnce) return { verdict: "hard", confidence: 0.7 };
  if (abrupt && !easedIn) return { verdict: "hard", confidence: 0.5 };
  return { verdict: "between", confidence: 0 };
}

// Practice context changes what counts. While stretching on purpose, a held
// sound is the exercise, not a prolongation.
export function judgeAcoustics(acoustic, wordInfo, context = {}) {
  const none = { errors: [], events: [], onsets: { gentle: 0, hard: 0, between: 0, checked: 0 }, opened: [], phrases: 0, skipped: null };
  if (!acoustic) return { ...none, skipped: "no_audio" };

  const events = [];
  const errors = [];
  const onsets = { gentle: 0, hard: 0, between: 0, checked: 0 };
  const opened = []; // which sound each judged phrase began on, for the profile

  // Stutter shapes survive a poor recording better than target measures do,
  // because they rest on timing and similarity rather than fine level.
  for (const r of acoustic.repetitions ?? []) {
    if (r.times < LIMITS.repetition.minTimes || !wordInfo.length) continue;
    if (r.times === 2) {
      const touched = wordInfo.filter((w) => Math.min(r.end, w.end) - Math.max(r.start, w.start) > 0.02).length;
      if (touched !== 1 || extraUnits(r, wordInfo) < LIMITS.repetition.minExtraTwice) continue;
    } else if (extraUnits(r, wordInfo) < LIMITS.repetition.minExtra) continue;
    const w = wordAt(wordInfo, r.end);
    events.push({
      type: "sound_repetition",
      ...tag(w),
      start: r.start,
      end: r.end,
      times: r.times,
      source: "sound",
      confidence: r.times >= 4 ? 0.75 : r.times === 3 ? 0.65 : 0.5,
    });
  }

  for (const h of acoustic.held ?? []) {
    if (context.stretching) continue;
    const w = wordAt(wordInfo, h.start);
    if (h.final && h.duration < 0.9) continue; // ordinary lengthening at a phrase end
    events.push({
      type: "prolongation",
      ...tag(w),
      start: h.start,
      end: h.end,
      duration: h.duration,
      source: "sound",
      confidence: h.duration >= 1 ? 0.75 : 0.55,
    });
  }

  const phrases = acoustic.phrases ?? [];
  for (let i = 0; i < (acoustic.gaps ?? []).length; i++) {
    const gap = acoustic.gaps[i];
    if (gap.duration < LIMITS.block.shortGap) continue;
    const w = wordAt(wordInfo, gap.end);
    if (afterSentence(wordInfo, w)) continue;
    const before = phrases[i]?.offset;
    const after = phrases[i + 1]?.onset;
    const stopped = before && before.fall_ms <= LIMITS.block.abruptFallMs;
    const released = after && after.rise_ms <= LIMITS.block.abruptRiseMs;
    // A short silence mid-sentence is a block only when the voice was cut off
    // into it or burst out of it. After a comma it's phrasing.
    if (gap.duration < LIMITS.block.minGap) {
      if (afterComma(wordInfo, w) || !(stopped || released || gap.audible)) continue;
      events.push({
        type: "block",
        ...tag(w),
        start: gap.start,
        end: gap.end,
        gap: gap.duration,
        audible: gap.audible,
        source: "sound",
        confidence: 0.4 + (stopped ? 0.1 : 0) + (released ? 0.1 : 0) + (gap.audible ? 0.1 : 0),
      });
      continue;
    }
    events.push({
      type: "block",
      ...tag(w),
      start: gap.start,
      end: gap.end,
      gap: gap.duration,
      audible: gap.audible,
      source: "sound",
      confidence: Math.min(0.9, 0.5 + (stopped ? 0.15 : 0) + (released ? 0.15 : 0) + (gap.audible ? 0.15 : 0) + (gap.duration >= 1.5 ? 0.1 : 0)),
    });
  }

  if (!acoustic.quality?.ok) return { ...none, events, phrases: phrases.length, skipped: acoustic.quality?.reason ?? "unknown" };

  const add = (type, t, confidence, measure, w) => errors.push({ type, t, confidence, measure, ...tag(w) });

  for (const p of phrases) {
    const opener = p.onset ? wordAt(wordInfo, p.onset.t) : null;
    const j = judgeOnset(p.onset);
    if (j.verdict === "gentle" || j.verdict === "hard" || j.verdict === "between") {
      onsets.checked += 1;
      onsets[j.verdict] += 1;
      if (opener) opened.push({ sound: opener.sound, cls: opener.cls, verdict: j.verdict });
    }
    if (j.verdict === "hard") add("hard_onset", p.onset.t, j.confidence, { rise_ms: p.onset.rise_ms, h2h1_db: p.onset.h2h1_db }, opener);
    if (j.verdict === "pressed") add("pressed_contact", p.onset.t, j.confidence, { contact_db: p.onset.contact_db, kind: p.onset.kind }, opener);

    // Every start after a short silence inside the phrase, judged the same way.
    for (const r of p.restarts ?? []) {
      const w = wordAt(wordInfo, r.t);
      const k = judgeOnset(r);
      if (k.verdict === "gentle" || k.verdict === "hard" || k.verdict === "between") {
        onsets.checked += 1;
        onsets[k.verdict] += 1;
        if (w) opened.push({ sound: w.sound, cls: w.cls, verdict: k.verdict });
      }
      if (k.verdict === "hard") add("hard_onset", r.t, k.confidence, { rise_ms: r.rise_ms, h2h1_db: r.h2h1_db, restart: true }, w);
      if (k.verdict === "pressed") add("pressed_contact", r.t, k.confidence, { contact_db: r.contact_db, kind: r.kind, restart: true }, w);
    }

    const c = p.contour;
    if (c && c.nuclei >= LIMITS.amplitude.minNuclei) {
      for (const s of c.spikes) {
        if (s.over_db >= LIMITS.amplitude.spikeDb) add("loudness_spike", s.t, 0.65, { over_db: s.over_db }, wordAt(wordInfo, s.t));
      }
      if (c.final_fade_db !== null && c.final_fade_db >= LIMITS.amplitude.trailDb && endsThought(wordInfo, wordBefore(wordInfo, p.end))) {
        add("trail_off", p.end, 0.6, { fade_db: c.final_fade_db }, wordBefore(wordInfo, p.end - 0.25));
      }
    }
    if (p.offset && p.offset.fall_ms <= LIMITS.amplitude.abruptFallMs) {
      add("cut_off", p.offset.t, 0.5, { fall_ms: p.offset.fall_ms }, wordBefore(wordInfo, p.end - 0.1));
    }
    for (const b of p.breaks ?? []) {
      if (b.duration < LIMITS.phonation.minBreak) continue;
      const w = wordAt(wordInfo, b.t + b.duration);
      if (!afterComma(wordInfo, w) && !afterSentence(wordInfo, w)) add("voicing_break", b.t, 0.5, { duration: b.duration }, w);
    }
  }

  errors.sort((a, b) => b.confidence - a.confidence || a.t - b.t);
  return { errors, events, onsets, opened, phrases: phrases.length, skipped: null };
}

const STUCK = new Set(["block", "prolongation", "sound_repetition", "word_repetition"]);

// How fast each phrase went, in syllables a second, and where it rushed. A phrase
// counts as rushed when it is fast for anyone, or when it is much faster than
// this person's own pace in the same turn right after a stuck moment, which is
// the push to get the rest out.
export function judgePace(acoustic, wordInfo, events = []) {
  const L = LIMITS.pace;
  const phrases = (acoustic?.phrases ?? []).filter((p) => p.contour?.syllable_ms && p.contour.nuclei >= L.minNuclei);
  if (!acoustic?.quality?.ok || !phrases.length) return { sps: null, phrases: [], errors: [] };
  const rated = phrases.map((p) => ({ start: p.start, end: p.end, sps: Math.round((10000 / p.contour.syllable_ms)) / 10 }));
  const sorted = rated.map((r) => r.sps).sort((a, b) => a - b);
  const mid = sorted[Math.floor(sorted.length / 2)];
  const errors = [];
  for (const r of rated) {
    const stuckBefore = events.some((e) => STUCK.has(e.type) && e.end <= r.start + 0.3 && e.end >= r.start - 1.0);
    const burst = rated.length >= 2 && stuckBefore && r.sps >= mid * L.burst;
    const fast = r.sps >= L.fastSps;
    if (!burst && !fast) continue;
    const w = wordAt(wordInfo, r.start);
    errors.push({ type: "rushed", t: r.start, confidence: burst ? 0.65 : r.sps >= L.fastSps + 1 ? 0.6 : 0.5, measure: { sps: r.sps, turn_sps: mid, after_stuck: burst }, ...tag(w) });
  }
  return { sps: mid, phrases: rated, errors };
}

// Sound-based stutter events join the ones found in the words. Where both
// caught the same moment there is one event, and the sound's evidence raises
// its confidence. Whisper's word repetitions already cover "the the the". Whisper's
// timing alone can stretch a word or open a pause that wasn't there, so with audio
// to check against, the sound has to agree on those two.
export function mergeEvents(fromWords, fromSound, { heard = false } = {}) {
  const merged = fromWords.map((e) => ({ ...e }));
  for (const e of fromSound) {
    const twin = merged.find((m) => {
      if (e.index !== null && m.index === e.index && (m.type === e.type || sameMoment(m, e))) return true;
      return m.start < e.end && e.start < m.end && sameMoment(m, e);
    });
    if (twin) {
      if (twin.type === e.type) {
        twin.confidence = Math.min(0.95, Math.max(twin.confidence, e.confidence) + 0.1);
        twin.confirmedBySound = true;
        if (e.audible) twin.audible = true;
      }
      continue;
    }
    if (e.type === "block" && inRepetition(merged, e.index)) continue; // the pauses between repeats are part of the repeat
    if (e.index !== null) merged.push(e);
  }
  const timingOnly = (e) => (e.type === "prolongation" || e.type === "block") && e.source !== "sound" && !e.confirmedBySound;
  return merged.filter((e) => !heard || !timingOnly(e)).sort((a, b) => a.start - b.start);
}

function inRepetition(events, index) {
  return events.some((e) => e.type === "word_repetition" && index > e.index - e.times && index <= e.index);
}

function sameMoment(a, b) {
  const kinds = [a.type, b.type];
  if (a.type === b.type) return true;
  return kinds.includes("sound_repetition") && kinds.includes("word_repetition");
}

// A turn can arrive in pieces when the person kept going after a pause. Each
// piece was timed from its own start, so its times move to the joined clock.
export function joinAcoustic(segments = []) {
  const usable = segments.filter((s) => s?.acoustic);
  if (!usable.length) return null;
  const out = { quality: usable[0].acoustic.quality, phrases: [], gaps: [], repetitions: [], held: [] };
  for (const { acoustic: a, shift = 0 } of usable) {
    if (!a.quality?.ok) out.quality = a.quality;
    const at = (x) => (typeof x === "number" ? round(x + shift) : x);
    out.repetitions.push(...(a.repetitions ?? []).map((r) => ({ ...r, start: at(r.start), end: at(r.end) })));
    out.held.push(...(a.held ?? []).map((h) => ({ ...h, start: at(h.start), end: at(h.end) })));
    out.gaps.push(...(a.gaps ?? []).map((g) => ({ ...g, start: at(g.start), end: at(g.end) })));
    out.phrases.push(
      ...(a.phrases ?? []).map((p) => ({
        ...p,
        start: at(p.start),
        end: at(p.end),
        onset: p.onset && { ...p.onset, t: at(p.onset.t) },
        offset: p.offset && { ...p.offset, t: at(p.offset.t) },
        contour: p.contour && { ...p.contour, spikes: (p.contour.spikes ?? []).map((s) => ({ ...s, t: at(s.t) })) },
        breaks: (p.breaks ?? []).map((b) => ({ ...b, t: at(b.t) })),
        restarts: (p.restarts ?? []).map((r) => ({ ...r, t: at(r.t) })),
        pitch_breaks: (p.pitch_breaks ?? []).map((b) => ({ ...b, t: at(b.t) })),
      })),
    );
  }
  // Each piece's gaps sit between that piece's own phrases. Pad across the join
  // so a gap still lines up with the phrases on either side of it.
  if (usable.length > 1) {
    const gaps = [];
    for (let i = 0; i + 1 < out.phrases.length; i++) {
      const found = out.gaps.find((g) => Math.abs(g.start - out.phrases[i].end) < 0.02);
      gaps.push(found ?? { start: out.phrases[i].end, end: out.phrases[i + 1].start, duration: 0, audible: false });
    }
    out.gaps = gaps;
  }
  return out;
}

function round(n) {
  return Math.round(n * 1000) / 1000;
}

// The one or two clearest things the camera saw, in the order people notice them.
function whatTheFaceDid(e) {
  const first = e.pressed ? "Your lips pressed together and held." : e.eyes ? "Your eyes shut and held." : e.tense ? "Your face tightened and held." : e.tremor ? "Your lips or jaw shook." : "You looked away.";
  const more = e.pressed && e.eyes ? " Your eyes shut too." : e.tremor && (e.pressed || e.eyes || e.tense) ? " Your lips or jaw shook." : "";
  return first + more;
}

// The surest stutter moment and the surest target error, as a few spoken
// sentences. Plain code, so it is instant and exact: a voice-to-voice loop can't
// wait on a model call, and a sentence about someone's speech should say only
// what was measured.
const SAY_EVENT = {
  block: (w, e) => (e?.seen ? `${e.sure ? "A block" : "It looked like a block"} before "${w}". ${whatTheFaceDid(e)}` : `It sounded like a block before "${w}".`),
  prolongation: (w) => `You held the start of "${w}" for a while.`,
  sound_repetition: (w) => `You repeated the first sound of "${w}".`,
  word_repetition: (w, e) => (e?.phrase ? `"${e.phrase}" came out more than once.` : `"${w === "i" ? "I" : w}" came out more than once.`),
};
const SAY_ERROR = {
  hard_onset: (w) => `On "${w}", your voice came in all at once. Try easing into it.`,
  pressed_contact: (w) => `The start of "${w}" sounded pressed. Try a lighter touch.`,
  loudness_spike: (w) => `Your voice jumped louder on "${w}". Try keeping it level.`,
  trail_off: (w) => `Your voice faded out on "${w}". Try carrying it through the end of the phrase.`,
  cut_off: (w) => `"${w}" ended abruptly. Try letting the end taper off.`,
  voicing_break: (w) => `Your voice stopped and restarted before "${w}". Try keeping it moving into that word.`,
  rushed: (w) => `You sped up from "${w}" on. Try giving each syllable its full length.`,
};

export function spokenFindings(events, judged) {
  const lines = [];
  const moment = events
    .filter((e) => SAY_EVENT[e.type] && e.word && e.confidence >= LIMITS.speak.minConfidence)
    .sort((a, b) => b.confidence - a.confidence)[0];
  if (moment) lines.push(SAY_EVENT[moment.type](moment.word, moment));
  const error = judged.errors.find((e) => e.word && e.confidence >= LIMITS.speak.minConfidence);
  if (error) lines.push(SAY_ERROR[error.type](error.word));
  if (lines.length) return lines.join(" ");
  if (judged.skipped === "noisy" || judged.skipped === "clipped") {
    return judged.skipped === "noisy"
      ? "It's a little noisy here, so I can't judge how your sounds started. I didn't catch any stutters."
      : "The mic was overloaded on that one, so I can't judge how your sounds started. I didn't catch any stutters.";
  }
  if (judged.onsets.gentle > 0 && judged.onsets.hard === 0) return "Your onsets sounded gentle, and there's nothing else to point out.";
  return "Nothing to point out on that one.";
}

// Adds what the sound showed to an analysis built from the words.
export function withSound(analysis, acoustic, context = {}) {
  const judged = judgeAcoustics(acoustic, analysis.wordInfo, context);
  const merged = mergeEvents(analysis.events, judged.events, { heard: Boolean(acoustic) });
  const camera = context.face ? checkFace(merged, context.face, acoustic, (t) => tag(wordAt(analysis.wordInfo, t)), context.faceCalib ?? null, analysis.wordInfo) : null;
  const events = camera ? camera.events : merged;
  // Stretching on purpose is slow by design, so pace is only judged otherwise.
  const pace = judgePace(acoustic, analysis.wordInfo, events);
  if (!context.stretching && pace.errors.length) {
    judged.errors.push(...pace.errors);
    judged.errors.sort((a, b) => b.confidence - a.confidence || a.t - b.t);
  }
  const byType = {};
  for (const e of events) byType[e.type] = (byType[e.type] || 0) + 1;
  const words = analysis.summary.words;
  return {
    ...analysis,
    events,
    summary: {
      ...analysis.summary,
      events: events.length,
      byType,
      eventsPer100Words: words ? Math.round((events.length / words) * 10000) / 100 : 0,
    },
    targets: {
      errors: judged.errors,
      onsets: judged.onsets,
      opened: judged.opened,
      phrases: judged.phrases,
      skipped: judged.skipped,
      pace: { sps: pace.sps, phrases: pace.phrases },
      say: spokenFindings(events, judged),
    },
    ...(camera ? { faceCheck: { stretches: camera.stretches, calibrated: camera.calibrated, seen: camera.seen } } : {}),
  };
}
