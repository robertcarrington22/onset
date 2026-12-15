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
  eyesShut: 0.6, // both eyelids at least this closed
  tremor: 0.02, // the fast shake left in the jaw or lips after smoothing out posture
  smooth: 0.17, // seconds averaged to separate posture from shaking
  minSwings: 3, // back-and-forth swings in one hold before it counts as shaking (about 4 a second or faster)
  heldMotion: 2.5, // a shaking posture still has to be within this many times `still`
  awayAngle: 0.26, // radians (about 15 degrees) the head turns or tips from where it sits in the turn
  gazeAway: 0.5, // eyes off to one side, up or down, past where they sit in the turn
  lost: 0.3, // seconds the face drops out of view mid-silence that count as turning away
  minAway: 0.25, // seconds a turn of the head or the eyes has to last
  perSign: 0.1, // added to a face-only block for each sign past the first
  seenTurn: 0.6, // below this share of the speaking time in view, the turn says the camera lost the face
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
    // Shut eyes, shaking and looking away with effort are block signs, not a
    // way of thinking, so a silence showing them never teaches what a pause is.
    if (s.stats.shook || s.stats.eyesShare >= 0.3 || (s.flagged && s.stats.away)) continue;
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

// { keys, rows } from the phone, into time and a few combined channels. Older
// builds send fewer keys: a missing key reads as 0, and head pose and gaze are
// only used when the phone sent them.
export function readFace(face) {
  if (!face?.keys?.length || !face.rows?.length) return null;
  const col = Object.fromEntries(face.keys.map((k, i) => [k, i + 2]));
  const has = (k) => col[k] !== undefined;
  const get = (row, k) => (col[k] === undefined ? 0 : row[col[k]] ?? 0);
  const pair = (row, k) => avg(get(row, `${k}Left`), get(row, `${k}Right`));
  const pose = has("headYaw");
  const gaze = has("eyeLookOutLeft");
  const frames = face.rows.map((r) => ({
    t: r[0],
    tracked: r[1] > 0.5,
    jaw: get(r, "jawOpen"),
    pressed: Math.max(pair(r, "mouthPress"), avg(get(r, "mouthRollLower"), get(r, "mouthRollUpper")), pair(r, "mouthStretch")),
    lips: avg(get(r, "mouthFunnel"), get(r, "mouthPucker")),
    tense: Math.max(pair(r, "eyeSquint"), pair(r, "browDown"), pair(r, "noseSneer"), pair(r, "cheekSquint")),
    eyes: pair(r, "eyeBlink"),
    // Looking to the person's left moves the left eye out and the right eye in.
    gx: gaze ? avg(get(r, "eyeLookOutLeft"), get(r, "eyeLookInRight")) - avg(get(r, "eyeLookOutRight"), get(r, "eyeLookInLeft")) : 0,
    gy: gaze ? pair(r, "eyeLookUp") - pair(r, "eyeLookDown") : 0,
    yaw: pose ? get(r, "headYaw") : 0,
    pitch: pose ? get(r, "headPitch") : 0,
  }));
  const tracked = frames.filter((f) => f.tracked);
  if (!tracked.length) return null;
  const sorted = tracked.map((f) => f.tense).sort((a, b) => a - b);
  const rest = sorted[Math.floor((sorted.length - 1) * FACE.restLevel)];
  // Where the head and eyes sit for this turn: reading a line on the phone
  // already looks down, so only a move away from that counts.
  const open = tracked.filter((f) => f.eyes < 0.5);
  const centre = {
    yaw: median(tracked.map((f) => f.yaw)),
    pitch: median(tracked.map((f) => f.pitch)),
    gx: open.length ? median(open.map((f) => f.gx)) : 0,
    gy: open.length ? median(open.map((f) => f.gy)) : 0,
  };
  return { frames, rest, centre, pose, gaze, firstSeen: tracked[0].t };
}

const sd = (xs) => {
  if (xs.length < 2) return 0;
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length);
};

// A centred running average, so slow posture and fast shaking come apart.
function smoothed(xs, half) {
  return xs.map((_, i) => {
    const a = Math.max(0, i - half);
    const b = Math.min(xs.length, i + half + 1);
    let sum = 0;
    for (let j = a; j < b; j++) sum += xs[j];
    return sum / (b - a);
  });
}

// How many times a shake swings past zero, ignoring wobble smaller than `dead`.
// A tremor swings back and forth; a posture settling into place swings once.
function swings(xs, dead = 0.005) {
  let n = 0;
  let side = 0;
  for (const x of xs) {
    const now = x > dead ? 1 : x < -dead ? -1 : 0;
    if (now && side && now !== side) n++;
    if (now) side = now;
  }
  return n;
}

// The longest stretch of time that `hit` holds for, frame to frame.
function longestRun(frames, hit) {
  let best = 0;
  let from = null;
  for (const f of frames) {
    if (!hit(f)) {
      from = null;
      continue;
    }
    if (from === null) from = f.t;
    best = Math.max(best, f.t - from);
  }
  return best;
}

// What the face did between two times. null when the face wasn't in view long
// enough to say.
export function faceDuring(track, start, end, cut = FACE) {
  if (!track || end - start < 0.1) return null;
  // The camera takes a moment to find the face after the mic starts. Time
  // before it first did isn't held against the stretch.
  const from = Math.max(start, track.firstSeen);
  if (end - from < FACE.minHold) return null;
  const inside = track.frames.filter((f) => f.t >= from && f.t <= end);
  const seen = inside.filter((f) => f.tracked);
  const span = end - from;
  const step = seen.length > 1 ? (seen[seen.length - 1].t - seen[0].t) / (seen.length - 1) : inside.length > 1 ? (inside[inside.length - 1].t - inside[0].t) / (inside.length - 1) : 0.033;
  const covered = seen.length > 1 ? Math.min(1, (seen.length * step) / span) : 0;
  // The face leaving view partway through, after it had been seen, is a head
  // turned away. A face that was never there says nothing.
  const lost = longestRun(inside, (f) => !f.tracked) + step;
  const turnedOut = seen.length > 0 && lost >= FACE.lost;
  // Too little of the face seen to read effort from it, even if it left view.
  if (seen.length * step < FACE.minHold) return null;
  if ((covered < FACE.minCoverage || seen.length < 4) && !turnedOut) return null;

  const W = Math.max(4, Math.round(FACE.minHold / (step || 0.033)));
  const half = Math.max(1, Math.round(FACE.smooth / (step || 0.033) / 2));
  const jaw = seen.map((f) => f.jaw);
  const lips = seen.map((f) => f.lips);
  const press = seen.map((f) => f.pressed);
  const sJaw = smoothed(jaw, half);
  const sLips = smoothed(lips, half);
  const sPress = smoothed(press, half);
  const shakeOf = (xs, ss) => xs.map((x, i) => x - ss[i]);
  const rJaw = shakeOf(jaw, sJaw);
  const rLips = shakeOf(lips, sLips);
  const rPress = shakeOf(press, sPress);

  const isPressed = (f) => f.pressed >= cut.pressed;
  const isTense = (f) => f.tense - track.rest >= cut.tense;
  const isShut = (f) => f.eyes >= FACE.eyesShut;
  const share = (part, hit) => part.filter(hit).length / part.length;

  // Every window as long as a hold, looking for a held or shaking posture
  // with a sign of effort on top.
  let run = 0;
  let runStart = -1;
  let stillest = Infinity;
  let shook = false;
  const signs = { pressed: false, tense: false, eyes: false };
  for (let i = 0; i + W <= seen.length; i++) {
    const part = seen.slice(i, i + W);
    const motion = Math.max(sd(sJaw.slice(i, i + W)), sd(sLips.slice(i, i + W)));
    // The strongest shaking channel that actually swings back and forth.
    let shake = 0;
    for (const r of [rJaw, rLips, rPress]) {
      const bit = r.slice(i, i + W);
      if (swings(bit) >= FACE.minSwings) shake = Math.max(shake, sd(bit));
    }
    stillest = Math.min(stillest, motion);
    const still = motion < cut.still;
    const shaking = shake >= FACE.tremor && motion < cut.still * FACE.heldMotion;
    const p = share(part, isPressed) >= 0.5;
    const te = share(part, isTense) >= 0.5;
    const ey = share(part, isShut) >= 0.5;
    if ((still || shaking) && (p || te || ey)) {
      if (runStart < 0) runStart = i;
      run = Math.max(run, part[part.length - 1].t - seen[runStart].t);
      signs.pressed ||= p;
      signs.tense ||= te;
      signs.eyes ||= ey;
      shook ||= shake >= FACE.tremor;
    } else {
      runStart = -1;
    }
  }

  // Turning the head or the eyes away from where they sit in this turn.
  const c = track.centre;
  const headAway = track.pose && longestRun(seen, (f) => Math.abs(f.yaw - c.yaw) > FACE.awayAngle || Math.abs(f.pitch - c.pitch) > FACE.awayAngle) >= FACE.minAway;
  const eyesAway = track.gaze && longestRun(seen, (f) => f.eyes < 0.5 && (Math.abs(f.gx - c.gx) > FACE.gazeAway || Math.abs(f.gy - c.gy) > FACE.gazeAway)) >= FACE.minAway;
  const away = Boolean(turnedOut || headAway || eyesAway);

  const pressedShare = seen.length ? share(seen, isPressed) : 0;
  const tenseShare = seen.length ? share(seen, isTense) : 0;
  const eyesShare = seen.length ? share(seen, isShut) : 0;
  const pressed = signs.pressed || pressedShare >= 0.5;
  const tense = signs.tense || tenseShare >= 0.5;
  const eyes = signs.eyes || eyesShare >= 0.5;
  const held = run >= FACE.minHold;
  // Looking away alone is thinking as often as blocking, so it needs company.
  const awayWithEffort = away && (pressedShare >= 0.3 || tenseShare >= 0.3 || eyesShare >= 0.3 || shook);
  const peak = (k) => (seen.length ? round(Math.max(...seen.map((f) => (k === "tense" ? f.tense - track.rest : f[k])))) : 0);
  // The raw readings behind the call. Natural pauses and clear blocks are
  // learned from, so the cutoffs fit this person.
  const stats = {
    held: round(run),
    motion: round(Number.isFinite(stillest) ? stillest : 0),
    pressedShare: round(pressedShare),
    tenseShare: round(tenseShare),
    eyesShare: round(eyesShare),
    pressedPeak: peak("pressed"),
    tensePeak: peak("tense"),
    covered: round(covered),
    shook,
    away,
  };
  // A still face alone isn't a block: people hold still while they think. It
  // takes pressing, tightening or shut eyes on top of holding.
  return {
    held: round(run),
    pressed,
    tense,
    eyes,
    tremor: shook,
    away,
    blocked: held || awayWithEffort,
    loose: !pressed && !tense && !eyes && !shook && !away,
    stats,
  };
}

// Adds the face to a turn's events. `wordFor(t)` tags the word that starts at t.
// Every silence is checked, including the lead-in before the first word and the
// breaks between sentences the sound analysis skips, since a block at the start
// of a sentence is only silence to the mic. So is every gap between two words,
// even where a strained breath made the sound run straight through it.
export const withFace = (events, face, acoustic, wordFor, calib = null, words = []) => checkFace(events, face, acoustic, wordFor, calib, words).events;

// The same, plus every silence the camera looked at, flagged or not, so the
// natural pauses among them can be learned from.
export function checkFace(events, face, acoustic, wordFor, calib = null, words = []) {
  const track = readFace(face);
  if (!acoustic) return { events, stretches: [], calibrated: false };
  if (!track) return { events, stretches: [], calibrated: false, seen: 0 };
  const personal = personalCutoffs(calib);
  const cut = personal ? { ...FACE, still: personal.still, pressed: personal.pressed, tense: personal.tense } : FACE;
  const signCount = (f) => [f.pressed, f.tense, f.eyes, f.tremor, f.away].filter(Boolean).length;
  // How sure a face-only block is. More signs together make it surer. Once
  // calibrated it also rises with how far the silence sits outside this
  // person's pauses.
  const faceOnly = (f) => {
    const extra = Math.max(0, signCount(f) - 1) * FACE.perSign;
    if (!personal) return round(Math.min(0.85, FACE.seenOnly + extra));
    const z = outOfCharacter(reading(f.stats), personal.centre, personal.scale);
    return round(clamp(0.65 + 0.06 * (z - personal.k) + extra / 2, 0.65, 0.92));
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
      Object.assign(e, { seen: true, pressed: f.pressed, tense: f.tense, eyes: f.eyes, tremor: f.tremor, away: f.away, sure: e.confidence >= FACE.sure });
    } else if (f.loose) {
      e.confidence = Math.max(0.3, round(e.confidence - (personal ? CALIB.looseCut : FACE.looseCut)));
      e.loose = true;
    }
  }

  const phrases = acoustic.phrases ?? [];
  const timed = (words ?? []).filter((w) => Number.isFinite(w.start) && Number.isFinite(w.end));
  const raw = (acoustic.gaps ?? []).map((g) => ({ start: g.start, end: g.end }));
  for (let i = 1; i < timed.length; i++) raw.push({ start: timed[i - 1].end, end: timed[i].start });
  // The lead-in runs up to whichever starts later, the sound or the first word,
  // so a strained noise before the word doesn't cut it short.
  const firstSound = Math.max(phrases[0]?.start ?? -Infinity, timed[0]?.start ?? -Infinity);
  if (Number.isFinite(firstSound)) raw.push({ start: Math.max(0, firstSound - FACE.leadIn), end: firstSound, leadIn: true });
  // One stretch per stretch of quiet, however many ways it was found.
  const stretches = [];
  for (const g of raw.filter((g) => g.end - g.start >= FACE.minHold).sort((a, b) => a.start - b.start)) {
    const last = stretches[stretches.length - 1];
    if (last && g.start <= last.end) {
      last.end = Math.max(last.end, g.end);
      if (g.leadIn) last.leadIn = true;
    } else stretches.push({ ...g });
  }

  for (const g of stretches) {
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
      eyes: f.eyes,
      tremor: f.tremor,
      away: f.away,
      confidence,
      face: f.stats,
    });
  }

  // How much of the speaking time the face was in view, so a turn the camera
  // mostly missed can say so instead of looking clean.
  const speechFrom = Math.min(phrases[0]?.start ?? Infinity, timed[0]?.start ?? Infinity);
  const speechTo = Math.max(phrases[phrases.length - 1]?.end ?? -Infinity, timed[timed.length - 1]?.end ?? -Infinity);
  const during = Number.isFinite(speechFrom) && Number.isFinite(speechTo) ? track.frames.filter((f) => f.t >= speechFrom && f.t <= speechTo) : [];
  const seen = during.length ? round(during.filter((f) => f.tracked).length / during.length) : 1;

  return { events: out.sort((a, b) => (a.start ?? 0) - (b.start ?? 0)), stretches: looked, calibrated: Boolean(personal), seen };
}

function round(n) {
  return Math.round(n * 1000) / 1000;
}
