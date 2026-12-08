// Copied from server/face.mjs by scripts/sync-engine.mjs. Edit it there.
// What the front camera adds to a Practice turn. The microphone can't tell a
// silent block from a pause to think: both are silence. The face can. In a
// block the articulators lock in place, often with lips pressed or tension
// around the eyes and brow. In a thinking pause the face stays loose and keeps
// moving.
//
// The phone sends ARKit face blendshapes only, about 30 rows a second, each a
// 0 to 1 reading of one muscle group. No image leaves the camera, and nothing
// here is kept after the turn is judged.
//
// There are no published cutoffs for blendshapes in stuttering, so FACE holds
// first guesses. They only run until the camera has learned this person. It
// learns without asking: the pauses after commas and full stops show what a
// thinking pause looks like on this face, and blocks the mic clearly heard show
// what a block looks like. After that a silence is a block when it is out of
// character for this person's pauses, by their own spread, not a fixed number.

export const FACE = {
  minCoverage: 0.7, // share of the stretch the face must be tracked for any call
  pressed: 0.3, // lips pressed or rolled in at least this much
  tense: 0.2, // eye squeeze, brow down or nose wrinkle this far above this person's own level in the turn
  still: 0.035, // jaw and lips moving less than this (standard deviation) counts as held
  minHold: 0.4, // seconds a held posture has to last
  restLevel: 0.2, // the share of the turn's frames that sets the resting level
  seenBoost: 0.15, // added to a block the mic heard when the face agrees
  looseCut: 0.1, // taken from a block the mic heard when the face stayed loose
  seenOnly: 0.6, // a block only the camera saw, when held, still and either pressed or tense
  leadIn: 2.5, // seconds before the first word that are checked for a silent block
  sure: 0.75, // a block the face saw at or above this is said plainly, not as "looked like"
};

// Learning this person's face. All readings stay on the phone.
export const CALIB = {
  minPauses: 10, // natural pauses needed before personal cutoffs replace FACE
  minBlocks: 5, // mic-heard blocks needed before they set how far out a block sits
  keepPauses: 80, // newest readings kept
  keepBlocks: 40,
  minGap: 0.4, // a pause shorter or longer than this isn't learned from
  maxGap: 3,
  k: 2, // spreads from this person's typical pause that make a silence a block
  kMin: 1.5,
  kMax: 3,
  looseCut: 0.2, // taken from a mic block when the face matched their pauses
};

const SCALE_FLOOR = { motion: 0.005, pressed: 0.03, tense: 0.03 };
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const reading = (stats) => ({ motion: stats.motion, pressed: stats.pressedPeak, tense: stats.tensePeak });

// How far a reading sits from this person's typical pause, in their own spreads.
// Positive means more held, more pressed or more tense than a pause.
const outOfCharacter = (r, centre, scale) =>
  Math.max((centre.motion - r.motion) / scale.motion, (r.pressed - centre.pressed) / scale.pressed, (r.tense - centre.tense) / scale.tense);

// Personal cutoffs, or null while the camera is still learning. Median and
// median distance, so the odd block that lands at a full stop doesn't move them.
export function personalCutoffs(calib) {
  const pauses = calib?.pauses ?? [];
  if (pauses.length < CALIB.minPauses) return null;
  const centre = {};
  const scale = {};
  for (const k of ["motion", "pressed", "tense"]) {
    centre[k] = median(pauses.map((r) => r[k]));
    scale[k] = Math.max(SCALE_FLOOR[k], 1.4826 * median(pauses.map((r) => Math.abs(r[k] - centre[k]))));
  }
  const blocks = calib.blocks ?? [];
  const k = blocks.length >= CALIB.minBlocks ? clamp(0.5 * median(blocks.map((r) => outOfCharacter(r, centre, scale))), CALIB.kMin, CALIB.kMax) : CALIB.k;
  return {
    k: round(k),
    centre,
    scale,
    still: round(clamp(centre.motion - k * scale.motion, 0.012, 0.08)),
    pressed: round(clamp(centre.pressed + k * scale.pressed, 0.15, 0.6)),
    tense: round(clamp(centre.tense + k * scale.tense, 0.1, 0.5)),
  };
}

// Folds one judged turn into what the camera knows about this person. Pauses
// come from silences after punctuation where the mic heard nothing at the next
// word; blocks from ones the mic heard clearly. A face-only call is never fed
// back in, so the camera can't teach itself its own mistakes.
export function learnFace(calib, analysis) {
  const pauses = [...(calib?.pauses ?? [])];
  const blocks = [...(calib?.blocks ?? [])];
  const words = analysis?.wordInfo ?? [];
  const events = analysis?.events ?? [];
  const heardAt = new Set(events.filter((e) => e.source !== "face").map((e) => e.index));
  for (const s of analysis?.faceCheck?.stretches ?? []) {
    if (s.leadIn || heardAt.has(s.index)) continue;
    const at = words.findIndex((w) => w.index === s.index);
    const prev = at > 0 ? words[at - 1] : null;
    if (!prev || !/[.,;:!?]["'\u2019\u201d)\]]*$/u.test(prev.raw ?? "")) continue;
    const len = s.end - s.start;
    if (len < CALIB.minGap || len > CALIB.maxGap) continue;
    pauses.push(reading(s.stats));
  }
  for (const e of events) {
    if (e.type === "block" && e.source !== "face" && e.face && e.confidence >= 0.6) blocks.push(reading(e.face));
  }
  return { pauses: pauses.slice(-CALIB.keepPauses), blocks: blocks.slice(-CALIB.keepBlocks) };
}

const avg = (a, b) => (a + b) / 2;

// { keys, rows } from the phone, into time and a few combined channels.
export function readFace(face) {
  if (!face?.keys?.length || !face.rows?.length) return null;
  const col = Object.fromEntries(face.keys.map((k, i) => [k, i + 2]));
  const get = (row, k) => (col[k] === undefined ? 0 : row[col[k]] ?? 0);
  const frames = face.rows.map((r) => ({
    t: r[0],
    tracked: r[1] > 0.5,
    jaw: get(r, "jawOpen"),
    pressed: Math.max(avg(get(r, "mouthPressLeft"), get(r, "mouthPressRight")), avg(get(r, "mouthRollLower"), get(r, "mouthRollUpper"))),
    lips: avg(get(r, "mouthFunnel"), get(r, "mouthPucker")),
    tense: Math.max(
      avg(get(r, "eyeSquintLeft"), get(r, "eyeSquintRight")),
      avg(get(r, "browDownLeft"), get(r, "browDownRight")),
      avg(get(r, "noseSneerLeft"), get(r, "noseSneerRight")),
    ),
  }));
  const tracked = frames.filter((f) => f.tracked);
  if (!tracked.length) return null;
  const sorted = tracked.map((f) => f.tense).sort((a, b) => a - b);
  const rest = sorted[Math.floor((sorted.length - 1) * FACE.restLevel)];
  return { frames, rest };
}

const sd = (xs) => {
  if (xs.length < 2) return 0;
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length);
};

// What the face did between two times. null when the face wasn't in view long
// enough to say.
export function faceDuring(track, start, end, cut = FACE) {
  if (!track || end - start < 0.1) return null;
  const inside = track.frames.filter((f) => f.t >= start && f.t <= end);
  const seen = inside.filter((f) => f.tracked);
  const span = end - start;
  const step = seen.length > 1 ? (seen[seen.length - 1].t - seen[0].t) / (seen.length - 1) : 0;
  const covered = step ? Math.min(1, (seen.length * step) / span) : 0;
  if (covered < FACE.minCoverage || seen.length < 4) return null;

  // The longest run of frames where the jaw and lips held in place.
  const window = Math.max(4, Math.round(FACE.minHold / (step || 0.033)));
  let best = 0;
  let runStart = -1;
  let stillest = Infinity;
  for (let i = 0; i + window <= seen.length; i++) {
    const part = seen.slice(i, i + window);
    const motion = Math.max(sd(part.map((f) => f.jaw)), sd(part.map((f) => f.lips)));
    stillest = Math.min(stillest, motion);
    const still = motion < cut.still;
    if (!still) {
      runStart = -1;
      continue;
    }
    if (runStart < 0) runStart = i;
    best = Math.max(best, part[part.length - 1].t - seen[runStart].t);
  }
  const pressedShare = seen.filter((f) => f.pressed >= cut.pressed).length / seen.length;
  const tenseShare = seen.filter((f) => f.tense - track.rest >= cut.tense).length / seen.length;
  const pressed = pressedShare >= 0.5;
  const tense = tenseShare >= 0.5;
  const held = best >= FACE.minHold;
  // The raw readings behind the call. Natural pauses and clear blocks are
  // learned from, so the cutoffs fit this person.
  const peak = (k) => round(Math.max(...seen.map((f) => (k === "tense" ? f.tense - track.rest : f[k]))));
  const stats = {
    held: round(best),
    motion: round(Number.isFinite(stillest) ? stillest : 0),
    pressedShare: round(pressedShare),
    tenseShare: round(tenseShare),
    pressedPeak: peak("pressed"),
    tensePeak: peak("tense"),
    covered: round(covered),
  };
  // A still face alone isn't a block: people hold still while they think. It
  // takes pressing or tension on top of holding.
  return { held: round(best), pressed, tense, blocked: held && (pressed || tense), loose: !pressed && !tense, stats };
}

// Adds the face to a turn's events. `wordFor(t)` tags the word that starts at t.
// Every silence is checked, including the lead-in before the first word and the
// breaks between sentences the sound analysis skips, since a block at the start
// of a sentence is only silence to the mic.
export const withFace = (events, face, acoustic, wordFor, calib = null) => checkFace(events, face, acoustic, wordFor, calib).events;

// The same, plus every silence the camera looked at, flagged or not, so the
// natural pauses among them can be learned from.
export function checkFace(events, face, acoustic, wordFor, calib = null) {
  const track = readFace(face);
  if (!track || !acoustic) return { events, stretches: [], calibrated: false };
  const personal = personalCutoffs(calib);
  const cut = personal ? { ...FACE, still: personal.still, pressed: personal.pressed, tense: personal.tense } : FACE;
  // How sure a face-only block is. Once calibrated it rises with how far the
  // silence sits outside this person's pauses.
  const faceOnly = (f) => {
    if (!personal) return f.pressed && f.tense ? round(FACE.seenOnly + 0.1) : FACE.seenOnly;
    const z = outOfCharacter(reading(f.stats), personal.centre, personal.scale);
    return round(clamp(0.65 + 0.06 * (z - personal.k) + (f.pressed && f.tense ? 0.05 : 0), 0.65, 0.92));
  };
  const out = events.map((e) => ({ ...e }));
  const looked = [];

  for (const e of out) {
    if (e.type !== "block" || e.start === undefined || e.end === undefined) continue;
    const f = faceDuring(track, e.start, e.end, cut);
    if (!f) continue;
    e.face = f.stats;
    if (f.blocked) {
      e.confidence = Math.min(0.95, round(e.confidence + FACE.seenBoost));
      Object.assign(e, { seen: true, pressed: f.pressed, tense: f.tense, sure: e.confidence >= FACE.sure });
    } else if (f.loose) {
      e.confidence = Math.max(0.3, round(e.confidence - (personal ? CALIB.looseCut : FACE.looseCut)));
      e.loose = true;
    }
  }

  const phrases = acoustic.phrases ?? [];
  const stretches = (acoustic.gaps ?? []).map((g) => ({ start: g.start, end: g.end }));
  if (phrases.length) stretches.unshift({ start: Math.max(0, phrases[0].start - FACE.leadIn), end: phrases[0].start, leadIn: true });

  for (const g of stretches) {
    if (g.end - g.start < FACE.minHold) continue;
    if (out.some((e) => e.type === "block" && e.start !== undefined && e.start < g.end && g.start < e.end)) continue;
    const f = faceDuring(track, g.start, g.end, cut);
    if (!f) continue;
    const w = wordFor(g.end);
    if (!w || w.index === null) continue;
    looked.push({ index: w.index, word: w.word, start: g.start, end: g.end, flagged: f.blocked, stats: f.stats, ...(g.leadIn ? { leadIn: true } : {}) });
    if (!f.blocked) continue;
    if (out.some((e) => e.type === "block" && e.index === w.index)) continue;
    const confidence = faceOnly(f);
    out.push({
      type: "block",
      ...w,
      start: g.start,
      end: g.end,
      gap: round(g.end - g.start),
      source: "face",
      seen: true,
      sure: confidence >= FACE.sure,
      pressed: f.pressed,
      tense: f.tense,
      confidence,
      face: f.stats,
    });
  }
  return { events: out.sort((a, b) => (a.start ?? 0) - (b.start ?? 0)), stretches: looked, calibrated: Boolean(personal) };
}

function round(n) {
  return Math.round(n * 1000) / 1000;
}
