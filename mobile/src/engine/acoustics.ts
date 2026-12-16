// What the sound itself shows, which a transcript cannot.
//
// This is server/acoustics.py for the phone, which can't run numpy. Read the two
// side by side: the functions are in the same order under the same names, and
// every constant is the same. eval/parity proves the two give the same answers.
//
// Whisper hands back words. It erases sound repetitions, it stretches word timings
// across blocks, and it carries nothing about how a word was started. Hard onsets,
// loudness errors, and broken phonation only exist in the waveform, so this module
// measures them there. It runs on the decoded turn, once, and keeps nothing.
//
//     analyze(audio) -> plain measurements, from 16 kHz mono float samples
//
// This file only measures. It does not decide what counts as an error: that is
// server/targets.mjs, which also knows which word each moment landed on.
//
// Sources for the choices below:
// - Onset rise over the first 100 ms: Webster's Precision Fluency Shaping, and
//   US patent 4,020,567.
// - Energy near the fundamental against its harmonics, and how that balance shifts
//   over 50 to 100 ms: US patent 10,789,966. Its own data found loudness alone did
//   no better than chance at telling gentle from not gentle (AUC 0.42), so loudness
//   is never the only evidence for an onset.
// - Too loud, too soft, intense peak, and gentle offset as named errors: US patent
//   10,188,341.
// - 250 ms as the shortest pause that counts, and 0.5 s for a prolongation or a
//   block: the stuttering measurement literature.
//
// Everything is relative to the person's own level in this turn. Distance from the
// microphone changes absolute level, so absolute level means nothing here.
//
// Hermes has no JIT, so array reads and writes are what cost time. The loops keep
// values in locals, reuse scratch arrays, and never allocate per frame.

export const SR = 16000;
export const HOP = 160; // 10 ms
export const WIN = 400; // 25 ms
export const FRAME_S = HOP / SR;

// Speech and pauses
export const PAUSE_S = 0.25; // a silence this long ends a phrase
export const BREAK_MIN_S = 0.15; // shorter dips are ordinary stop closures
export const MIN_PHRASE_S = 0.08;
export const MIN_LEAD_FRAMES = 3;

// Recording quality. Below these the target measures are not trusted.
export const MIN_SNR_DB = 18.0;
export const MAX_CLIPPED = 0.001;
export const MIN_SPEECH_S = 0.4;

// Voicing
export const F0_MIN = 70.0;
export const F0_MAX = 400.0;
export const VOICED_NCCF = 0.6;

// Syllable nuclei and repeated units
export const NUCLEUS_DIP_DB = 5.0;
export const UNIT_MAX_S = 0.45;
export const UNIT_MIN_S = 0.04;
export const UNIT_GAP_MAX_S = 0.6;
export const REPEAT_SIMILARITY = 0.72;
export const REPEAT_DURATION_RATIO = 2.2;

// Held sounds
export const PROLONG_MIN_S = 0.5;
export const PROLONG_SIMILARITY = 0.8;
export const PROLONG_LEVEL_DB = 8.0;

// Pitch breaks
export const PITCH_JUMP_ST = 4.0;
export const OCTAVE_ERROR_ST = 10.0;

const BANDS = 40;

export type Quality = {
  ok: boolean;
  reason: "no_signal" | "too_short" | "noisy" | "clipped" | null;
  snr_db: number;
  clipped: number;
  speech_s: number;
};

export type Onset = {
  t: number;
  kind: "voiced" | "burst" | "frication";
  rise_ms: number;
  early_db: number;
  by_100ms_db: number;
  h2h1_db: number | null;
  h2h1_shift_db: number | null;
  contact_db: number | null;
  periodicity: number | null;
};

export type Offset = { t: number; fall_ms: number };

export type Spike = { t: number; over_db: number };

export type Contour = {
  nuclei: number;
  range_db: number | null;
  spikes: Spike[];
  final_drop_db: number | null;
  final_fade_db: number | null;
  syllable_ms: number | null;
};

export type VoicingBreak = { t: number; duration: number };

export type PitchBreak = { t: number; semitones: number };

export type Phrase = {
  start: number;
  end: number;
  voiced_share: number;
  onset: Onset | null;
  offset: Offset | null;
  contour: Contour;
  breaks: VoicingBreak[];
  pitch_breaks: PitchBreak[];
  // How the voice came back in after each break, measured like a phrase start.
  restarts?: Onset[];
};

export type Gap = { start: number; end: number; duration: number; audible: boolean };

export type Repetition = { start: number; end: number; times: number; unit_ms: number; similarity: number };

export type Held = { start: number; end: number; duration: number; voiced: boolean; final: boolean };

export type Acoustic = {
  quality: Quality;
  phrases: Phrase[];
  gaps: Gap[];
  repetitions: Repetition[];
  held: Held[];
};

export type Unit = { peak: number; start: number; end: number; db: number };

type Span = [number, number];

// numpy and Python, as this module uses them.

const POW10 = [1, 10, 100, 1000, 10000];
const SPLITTER = 134217729; // 2^27 + 1

// The rounding error of p = a * b, exactly (Dekker). No toFixed: it rounds exact
// ties up where Python rounds them to even, and Hermes may not agree with V8.
function productError(a: number, b: number, p: number): number {
  let t = SPLITTER * a;
  const ah = t - (t - a);
  const al = a - ah;
  t = SPLITTER * b;
  const bh = t - (t - b);
  const bl = b - bh;
  return ah * bh - p + ah * bl + al * bh + al * bl;
}

// Python's round(x, digits) on a float: nearest to the exact binary value, exact
// ties to even, sign kept (round(-0.04, 1) is -0.0). Every call in acoustics.py
// has a plain float, never np.float64, whose __round__ is a different algorithm.
// make_cases.py asserts that on every case.
export function pyRound(x: number, digits: number): number {
  if (!Number.isFinite(x)) return x;
  const scale = POW10[digits];
  const m = Math.abs(x);
  const p = m * scale;
  const e = productError(m, scale, p);
  let n = Math.floor(p);
  const over = p - n - 0.5 + e;
  if (over > 0 || (over === 0 && n % 2 === 1)) n += 1;
  return x < 0 ? -(n / scale) : n / scale;
}

// Python's round(x) with no digits, which gives an int: never -0.
export function pyRoundInt(x: number): number {
  return pyRound(x, 0) + 0;
}

// numpy's pairwise summation, the order that np.sum and np.mean add a 1-D run in.
function pairwise(a: Float64Array, lo: number, n: number): number {
  if (n < 8) {
    let res = -0;
    for (let i = 0; i < n; i++) res += a[lo + i];
    return res;
  }
  if (n <= 128) {
    let r0 = a[lo], r1 = a[lo + 1], r2 = a[lo + 2], r3 = a[lo + 3];
    let r4 = a[lo + 4], r5 = a[lo + 5], r6 = a[lo + 6], r7 = a[lo + 7];
    const whole = lo + n - n % 8;
    let i = lo + 8;
    for (; i < whole; i += 8) {
      r0 += a[i];
      r1 += a[i + 1];
      r2 += a[i + 2];
      r3 += a[i + 3];
      r4 += a[i + 4];
      r5 += a[i + 5];
      r6 += a[i + 6];
      r7 += a[i + 7];
    }
    let res = r0 + r1 + (r2 + r3) + (r4 + r5 + (r6 + r7));
    for (const end = lo + n; i < end; i++) res += a[i];
    return res;
  }
  let half = n >> 1;
  half -= half % 8;
  return pairwise(a, lo, half) + pairwise(a, lo + half, n - half);
}

function sum(a: Float64Array, lo = 0, n = a.length - lo): number {
  return 0 + pairwise(a, lo, n);
}

function mean(a: Float64Array, lo = 0, n = a.length - lo): number {
  return sum(a, lo, n) / n;
}

// np.percentile with the default linear method, on sorted values. numpy changes
// formula at gamma 0.5, so both are here.
export function percentile(sorted: Float64Array, q: number): number {
  const n = sorted.length;
  const index = (n - 1) * (q / 100);
  if (index >= n - 1) return sorted[n - 1];
  const previous = Math.floor(index);
  const gamma = index - previous;
  const a = sorted[previous];
  const b = sorted[previous + 1];
  const diff = b - a;
  return gamma >= 0.5 ? b - diff * (1 - gamma) : a + diff * gamma;
}

export function median(values: Float64Array | number[]): number {
  const sorted = Float64Array.from(values).sort();
  const n = sorted.length;
  const mid = n >> 1;
  return n % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function std(values: Float64Array): number {
  const centre = mean(values);
  const squares = new Float64Array(values.length);
  for (let i = 0; i < values.length; i++) squares[i] = (values[i] - centre) * (values[i] - centre);
  return Math.sqrt(mean(squares));
}

const hannings = new Map<number, Float64Array>();

// np.hanning: the symmetric window, its first and last points exactly zero.
export function hanning(M: number): Float64Array {
  let window = hannings.get(M);
  if (!window) {
    window = new Float64Array(M);
    for (let k = 0; k < M; k++) window[k] = 0.5 + 0.5 * Math.cos((Math.PI * (1 - M + 2 * k)) / (M - 1));
    hannings.set(M, window);
  }
  return window;
}

// A real FFT of size N, built on a complex one of size n = N / 2. Every transform
// here is a power of two. numpy's one that isn't, 1280 in pitch_track, only ever
// feeds an autocorrelation: see autocorrelate().
type Plan = {
  N: number;
  n: number;
  rev: Int32Array; // complex index -> its bit-reversed position
  wr: Float64Array; // e^(-2 pi i k / N), by k
  wi: Float64Array;
  re: Float64Array;
  im: Float64Array;
};

const plans = new Map<number, Plan>();

function planFor(N: number): Plan {
  let plan = plans.get(N);
  if (plan) return plan;
  const n = N / 2;
  const rev = new Int32Array(n);
  for (let k = 1; k < n; k++) rev[k] = (rev[k >> 1] >> 1) | (k & 1 ? n >> 1 : 0);
  // One octant from Math, the rest by symmetry, so the axes come out exact.
  const wr = new Float64Array(N);
  const wi = new Float64Array(N);
  const quarter = N / 4;
  for (let k = 0; k <= N / 8; k++) {
    const angle = (2 * Math.PI * k) / N;
    const c = k === 0 ? 1 : Math.cos(angle);
    const s = k === 0 ? 0 : Math.sin(angle);
    wr[k] = c;
    wi[k] = -s;
    wr[quarter - k] = s;
    wi[quarter - k] = -c;
  }
  for (let k = 0; k < N - quarter; k++) {
    wr[k + quarter] = wi[k];
    wi[k + quarter] = -wr[k];
  }
  plan = { N, n, rev, wr, wi, re: new Float64Array(n), im: new Float64Array(n) };
  plans.set(N, plan);
  return plan;
}

// Decimation in time, on input already in bit-reversed order. Radix 4 touches each
// value half as often as radix 2, which is what matters without a JIT. Passing
// (im, re) gives the inverse, unscaled.
function transform(plan: Plan, re: Float64Array, im: Float64Array): void {
  const { n, N, wr, wi } = plan;
  let L = 1;
  if (Math.log2(n) % 2 === 1) {
    for (let i = 0; i < n; i += 2) {
      const tr = re[i + 1], ti = im[i + 1], ar = re[i], ai = im[i];
      re[i] = ar + tr;
      im[i] = ai + ti;
      re[i + 1] = ar - tr;
      im[i + 1] = ai - ti;
    }
    L = 2;
  }
  for (; L < n; L *= 4) {
    const block = 4 * L;
    const step = N / block;
    for (let i = 0; i < n; i += block) {
      const i1 = i + L, i2 = i1 + L, i3 = i2 + L;
      const ar = re[i], ai = im[i], br = re[i1], bi = im[i1];
      const s0r = ar + br, s0i = ai + bi, s1r = ar - br, s1i = ai - bi;
      const cr = re[i2], ci = im[i2], dr = re[i3], di = im[i3];
      const s2r = cr + dr, s2i = ci + di, s3r = cr - dr, s3i = ci - di;
      re[i] = s0r + s2r;
      im[i] = s0i + s2i;
      re[i2] = s0r - s2r;
      im[i2] = s0i - s2i;
      re[i1] = s1r + s3i;
      im[i1] = s1i - s3r;
      re[i3] = s1r - s3i;
      im[i3] = s1i + s3r;
    }
    for (let j = 1; j < L; j++) {
      const a = j * step;
      const w1r = wr[a], w1i = wi[a], w2r = wr[2 * a], w2i = wi[2 * a], w3r = wr[3 * a], w3i = wi[3 * a];
      for (let i = j; i < n; i += block) {
        const i1 = i + L, i2 = i1 + L, i3 = i2 + L;
        const br = re[i1], bi = im[i1], cr = re[i2], ci = im[i2], dr = re[i3], di = im[i3];
        const t1r = br * w2r - bi * w2i, t1i = br * w2i + bi * w2r;
        const t2r = cr * w1r - ci * w1i, t2i = cr * w1i + ci * w1r;
        const t3r = dr * w3r - di * w3i, t3i = dr * w3i + di * w3r;
        const ar = re[i], ai = im[i];
        const s0r = ar + t1r, s0i = ai + t1i, s1r = ar - t1r, s1i = ai - t1i;
        const s2r = t2r + t3r, s2i = t2i + t3i, s3r = t2r - t3r, s3i = t2i - t3i;
        re[i] = s0r + s2r;
        im[i] = s0i + s2i;
        re[i2] = s0r - s2r;
        im[i2] = s0i - s2i;
        re[i1] = s1r + s3i;
        im[i1] = s1i - s3r;
        re[i3] = s1r - s3i;
        im[i3] = s1i + s3r;
      }
    }
  }
}

// x[:length] as complex pairs, zero padded, in bit-reversed order.
function loadPairs(plan: Plan, x: Float64Array, length: number): void {
  const { rev, re, im } = plan;
  re.fill(0);
  im.fill(0);
  const pairs = length >> 1;
  for (let k = 0; k < pairs; k++) {
    const at = rev[k];
    re[at] = x[2 * k];
    im[at] = x[2 * k + 1];
  }
  if (length & 1) re[rev[pairs]] = x[length - 1];
}

// np.abs(np.fft.rfft(x[:length], N)) ** 2, zero padded. Every caller wants power,
// so this skips the square root that np.abs takes and the square that undoes it.
function rfftPower(plan: Plan, x: Float64Array, length: number, out: Float64Array): void {
  const { n, wr, wi, re, im } = plan;
  loadPairs(plan, x, length);
  transform(plan, re, im);
  const r0 = re[0], i0 = im[0];
  out[0] = (r0 + i0) * (r0 + i0);
  out[n] = (r0 - i0) * (r0 - i0);
  // Evens and odds of x come apart from the one complex spectrum, each pair of
  // bins sharing a twiddle.
  for (let k = 1, m = n - 1; k <= m; k++, m--) {
    const rk = re[k], ik = im[k], rm = re[m], im_ = im[m];
    const er = 0.5 * (rk + rm), ei = 0.5 * (ik - im_), or = 0.5 * (ik + im_), oi = 0.5 * (rm - rk);
    const cr = wr[k], ci = wi[k];
    const tr = or * cr - oi * ci, ti = or * ci + oi * cr;
    const ar = er + tr, ai = ei + ti, br = er - tr, bi = ei - ti;
    out[k] = ar * ar + ai * ai;
    out[m] = br * br + bi * bi;
  }
}

// numpy pads to 1280 and transforms there, twice a frame. All that gives is the
// linear autocorrelation of a 640 sample frame, and only lags up to 229 are read.
// A circular autocorrelation of size N folds lag N - k onto lag k, and no lag is
// past 639, so at 1024 everything through lag 384 is untouched: same numbers,
// cheaper transform.
const AC_SIZE = 1024;
const AC_LAGS = 320; // window_ac and ac are cut to length // 2

const acRe = new Float64Array(AC_SIZE / 2);
const acIm = new Float64Array(AC_SIZE / 2);

// Lags 0 through lags - 1 of the autocorrelation of x[:length]: np.fft.irfft of the
// power spectrum, with the 1 / N scaling. The inverse only wants the sum and
// difference of each pair of power bins, and those come straight from the evens and
// odds, so the spectrum is never written out.
function autocorrelate(x: Float64Array, length: number, out: Float64Array, lags: number): void {
  const plan = planFor(AC_SIZE);
  const { n, rev, wr, wi, re, im } = plan;
  loadPairs(plan, x, length);
  transform(plan, re, im);
  const r0 = re[0], i0 = im[0];
  acRe[0] = r0 * r0 + i0 * i0;
  acIm[0] = 2 * r0 * i0;
  for (let k = 1, m = n - 1; k <= m; k++, m--) {
    const rk = re[k], ik = im[k], rm = re[m], im_ = im[m];
    const er = 0.5 * (rk + rm), ei = 0.5 * (ik - im_), or = 0.5 * (ik + im_), oi = 0.5 * (rm - rk);
    const cr = wr[k], ci = wi[k];
    const tr = or * cr - oi * ci, ti = or * ci + oi * cr;
    const e = er * er + ei * ei + or * or + oi * oi;
    const d = 2 * (er * tr + ei * ti);
    const s = ci * d, c = cr * d;
    const a = rev[k], b = rev[m];
    acRe[a] = e + s;
    acIm[a] = c;
    acRe[b] = e - s;
    acIm[b] = c;
  }
  transform(plan, acIm, acRe);
  for (let l = 0, j = 0; l < lags; j++) {
    out[l++] = acRe[j] / n;
    out[l++] = acIm[j] / n;
  }
}

export function rfftPowerOf(x: Float64Array, nfft: number): Float64Array {
  const out = new Float64Array(nfft / 2 + 1);
  rfftPower(planFor(nfft), x, x.length, out);
  return out;
}

export function autocorrelationOf(x: Float64Array, lags: number): Float64Array {
  const out = new Float64Array(lags + (lags & 1));
  autocorrelate(x, x.length, out, lags);
  return out.subarray(0, lags);
}

// (start, end) index pairs for each stretch of true.
export function runs(mask: Uint8Array): Span[] {
  const found: Span[] = [];
  let start = -1;
  for (let i = 0; i < mask.length; i++) {
    if (mask[i]) {
      if (start < 0) start = i;
    } else if (start >= 0) {
      found.push([start, i]);
      start = -1;
    }
  }
  if (start >= 0) found.push([start, mask.length]);
  return found;
}

export function frameTime(i: number): number {
  return i * FRAME_S + WIN / (2 * SR);
}

// The rows of frames_of(x, length, hop). analyze() never lets x be shorter than a
// frame, so the padding in frames_of has no counterpart here.
function frameCount(size: number, length: number, hop: number): number {
  return 1 + Math.floor((size - length) / hop);
}

export function levelDb(x: Float64Array): Float64Array {
  const window = hanning(WIN);
  const squares = new Float64Array(WIN);
  for (let i = 0; i < WIN; i++) squares[i] = window[i] * window[i];
  const total = sum(squares);
  const count = frameCount(x.length, WIN, HOP);
  const db = new Float64Array(count);
  for (let f = 0; f < count; f++) {
    const at = f * HOP;
    for (let i = 0; i < WIN; i++) {
      const v = x[at + i] * window[i];
      squares[i] = v * v;
    }
    db[f] = 10 * Math.log10(sum(squares) / total + 1e-10);
  }
  return db;
}

// The person's noise floor and speech level, and which frames are speech.
export function gate(db: Float64Array): { floor: number; top: number; mask: Uint8Array } {
  let size = 0;
  for (let i = 0; i < db.length; i++) if (db[i] > -90) size++;
  const mask = new Uint8Array(db.length);
  if (size === 0) return { floor: -100.0, top: -100.0, mask };
  const active = new Float64Array(size);
  for (let i = 0, k = 0; i < db.length; i++) if (db[i] > -90) active[k++] = db[i];
  active.sort();
  const floor = percentile(active, 5);
  const top = percentile(active, 95);
  const high = Math.max(floor + 10, top - 32);
  const low = high - 6;
  const above = new Uint8Array(db.length);
  for (let i = 0; i < db.length; i++) above[i] = db[i] > low ? 1 : 0;
  for (const [a, b] of runs(above)) {
    let loud = false;
    for (let i = a; i < b && !loud; i++) loud = db[i] > high;
    if (loud) mask.fill(1, a, b);
  }
  return { floor, top, mask };
}

// Work that goes frame by frame, so it can be done in parts with the app running
// in between. run(a, b) does frames a up to b, and nothing depends on the split.
type Job<T> = { count: number; run: (from: number, to: number) => void; out: T };

// Normalized autocorrelation pitch on 40 ms frames, one per level frame.
export function pitchTrack(x: Float64Array, speech: Uint8Array): { f0: Float64Array; nccf: Float64Array } {
  const job = pitchJob(x, speech);
  job.run(0, job.count);
  return job.out;
}

function pitchJob(x: Float64Array, speech: Uint8Array): Job<{ f0: Float64Array; nccf: Float64Array }> {
  const length = 640;
  const pad = (length - WIN) >> 1;
  const f0 = new Float64Array(speech.length);
  const nccf = new Float64Array(speech.length);
  const padded = new Float64Array(pad + x.length + length);
  padded.set(x, pad);
  const count = Math.min(frameCount(padded.length, length, HOP), speech.length);

  let wanted = 0;
  for (let i = 0; i < count; i++) if (speech[i]) wanted++;
  if (wanted === 0) return { count: 0, run: () => {}, out: { f0, nccf } };

  const window = hanning(length);
  const lowLag = Math.trunc(SR / F0_MAX);
  const highLag = Math.min(Math.trunc(SR / F0_MIN), length / 2 - 2);
  const size = highLag + 2;
  const windowAc = new Float64Array(AC_LAGS);
  autocorrelate(window, length, windowAc, AC_LAGS);
  const zero = windowAc[0];
  for (let k = 0; k < AC_LAGS; k++) windowAc[k] /= zero;

  const block = new Float64Array(length);
  const ac = new Float64Array(size + (size & 1)); // lags arrive in pairs
  const c = new Float64Array(size);
  const peaks = new Int32Array(size);

  const run = (from: number, to: number) => {
    for (let frame = from; frame < to; frame++) {
      if (!speech[frame]) continue;
      const at = frame * HOP;
      const centre = mean(padded, at, length);
      for (let i = 0; i < length; i++) block[i] = (padded[at + i] - centre) * window[i];
      autocorrelate(block, length, ac, size);
      const energy = ac[0];
      if (energy > 1e-12) for (let k = 0; k < size; k++) c[k] = ac[k] / energy / windowAc[k];
      else c.fill(0);

      let found = 0;
      let best = -Infinity;
      for (let k = lowLag; k < size - 1; k++) {
        const here = c[k];
        if (here > c[k - 1] && here >= c[k + 1]) {
          peaks[found++] = k;
          if (here > best) best = here;
        }
      }
      if (found === 0) continue;
      // The shortest lag that is nearly as strong: longer ones are its multiples.
      // With only negative peaks nothing can reach 0.92 of the best, and numpy's
      // argmax of all-false then takes the first.
      let lag = peaks[0];
      const strong = 0.92 * best;
      for (let p = 0; p < found; p++) {
        if (c[peaks[p]] >= strong) {
          lag = peaks[p];
          break;
        }
      }
      const before = c[lag - 1], here = c[lag], after = c[lag + 1];
      const bend = before - 2 * here + after;
      const exact = lag + (Math.abs(bend) > 1e-9 ? (0.5 * (before - after)) / bend : 0.0);
      nccf[frame] = Math.min(1.0, here);
      if (here >= VOICED_NCCF) f0[frame] = SR / exact;
    }
  };
  return { count, run, out: { f0, nccf } };
}

export function melFilters(bands = BANDS, nfft = 512): Float64Array[] {
  const toMel = (hz: number) => 2595 * Math.log10(1 + hz / 700);
  const start = toMel(60);
  const stop = toMel(SR / 2);
  const steps = bands + 1;
  const stepSize = (stop - start) / steps;
  const bins = new Float64Array(bands + 2);
  for (let i = 0; i < bands + 2; i++) {
    const mel = i === steps ? stop : i * stepSize + start; // np.linspace lands exactly on stop
    bins[i] = (700 * (Math.pow(10, mel / 2595) - 1)) / (SR / nfft);
  }
  const size = (nfft >> 1) + 1;
  const filters: Float64Array[] = [];
  for (let i = 0; i < bands; i++) {
    const left = bins[i], mid = bins[i + 1], right = bins[i + 2];
    const filter = new Float64Array(size);
    for (let grid = 0; grid < size; grid++) {
      filter[grid] = Math.max(0, Math.min((grid - left) / (mid - left), (right - grid) / (right - mid)));
    }
    filters.push(filter);
  }
  return filters;
}

// Log-mel spectra, one row of BANDS per frame in a flat array. Each filter touches
// a few bins, so the frame loop only walks those. With wanted, the other rows stay
// empty: on a phone this is too much work to spend on frames nothing reads.
export function melFrames(x: Float64Array, wanted?: Uint8Array): Float64Array {
  const job = melJob(x, wanted);
  job.run(0, job.count);
  return job.out;
}

function melJob(x: Float64Array, wanted?: Uint8Array): Job<Float64Array> {
  const window = hanning(WIN);
  const filters = melFilters();
  const firsts = new Int32Array(BANDS);
  const lasts = new Int32Array(BANDS);
  for (let b = 0; b < BANDS; b++) {
    const filter = filters[b];
    let first = 0;
    let last = filter.length;
    while (first < last && filter[first] === 0) first++;
    while (last > first && filter[last - 1] === 0) last--;
    firsts[b] = first;
    lasts[b] = last;
  }

  const count = frameCount(x.length, WIN, HOP);
  const mel = new Float64Array(count * BANDS);
  const plan = planFor(512);
  const block = new Float64Array(WIN);
  const power = new Float64Array(257);
  const run = (from: number, to: number) => {
    for (let f = from; f < to; f++) {
      if (wanted && !wanted[f]) continue;
      const at = f * HOP;
      for (let i = 0; i < WIN; i++) block[i] = x[at + i] * window[i];
      rfftPower(plan, block, WIN, power);
      const row = f * BANDS;
      for (let b = 0; b < BANDS; b++) {
        const filter = filters[b];
        const last = lasts[b];
        let total = 0;
        for (let k = firsts[b]; k < last; k++) total += power[k] * filter[k];
        mel[row + b] = Math.log(total + 1e-8);
      }
    }
  };
  return { count, run, out: mel };
}

// With the turn's average removed, each frame unit length.
export function normalized(mel: Float64Array, speech: Uint8Array): Float64Array {
  const count = mel.length / BANDS;
  let chosen = 0;
  for (let f = 0; f < count; f++) if (speech[f]) chosen++;
  const everything = chosen === 0;
  // np.mean along axis 0 adds whole rows in turn, not pairwise.
  const centre = new Float64Array(BANDS);
  for (let f = 0; f < count; f++) {
    if (!everything && !speech[f]) continue;
    const row = f * BANDS;
    for (let b = 0; b < BANDS; b++) centre[b] += mel[row + b];
  }
  const rows = everything ? count : chosen;
  for (let b = 0; b < BANDS; b++) centre[b] /= rows;

  const out = new Float64Array(mel.length);
  const squares = new Float64Array(BANDS);
  for (let f = 0; f < count; f++) {
    const row = f * BANDS;
    for (let b = 0; b < BANDS; b++) {
      const v = mel[row + b] - centre[b];
      out[row + b] = v;
      squares[b] = v * v;
    }
    const norm = Math.sqrt(sum(squares)) + 1e-8;
    for (let b = 0; b < BANDS; b++) out[row + b] /= norm;
  }
  return out;
}

export function smooth(curve: Float64Array): Float64Array {
  const n = curve.length;
  const out = new Float64Array(n);
  const k = 1 / 3;
  for (let i = 0; i < n; i++) {
    out[i] = curve[i > 0 ? i - 1 : 0] * k + curve[i] * k + curve[i + 1 < n ? i + 1 : n - 1] * k;
  }
  return out;
}

function argmin(curve: Float64Array, lo: number, hi: number): number {
  let best = lo;
  for (let i = lo + 1; i < hi; i++) if (curve[i] < curve[best]) best = i;
  return best - lo;
}

// Syllable-like units: level peaks separated by a real dip.
export function findUnits(db: Float64Array, speech: Uint8Array): Unit[] {
  const curve = smooth(db);
  const peaks: number[] = [];
  for (let i = 1; i < curve.length - 1; i++) {
    if (!(curve[i] >= curve[i - 1] && curve[i] > curve[i + 1])) continue;
    if (!speech[i]) continue;
    if (peaks.length) {
      const last = peaks[peaks.length - 1];
      const dip = curve[last + argmin(curve, last, i + 1)];
      if (dip > Math.min(curve[last], curve[i]) - NUCLEUS_DIP_DB) {
        if (curve[i] > curve[last]) peaks[peaks.length - 1] = i;
        continue;
      }
    }
    peaks.push(i);
  }

  const units: Unit[] = [];
  for (let k = 0; k < peaks.length; k++) {
    const peak = peaks[k];
    const left = k ? peaks[k - 1] : 0;
    const right = k + 1 < peaks.length ? peaks[k + 1] : curve.length - 1;
    const leftEdge = k ? left + argmin(curve, left, peak + 1) : Math.max(0, peak - 60);
    const rightEdge = peak + argmin(curve, peak, right + 1);
    let start = peak;
    let end = peak;
    while (start > leftEdge && curve[start - 1] > curve[peak] - 15 && speech[start - 1]) start -= 1;
    while (end < rightEdge && curve[end + 1] > curve[peak] - 15 && speech[end + 1]) end += 1;
    units.push({ peak, start, end: end + 1, db: curve[peak] });
  }
  return units;
}

// Cosine similarity along the best time alignment of two short stretches. Both are
// always n frames, and the cost is only worked out inside the band it can be read.
function similarity(mel: Float64Array, a: number, b: number, n: number): number {
  const side = n + 1;
  const grid = new Float64Array(side * side).fill(Infinity);
  grid[0] = 0;
  for (let i = 1; i <= n; i++) {
    const rowA = (a + i - 1) * BANDS;
    const last = Math.min(n, i + 6);
    for (let j = Math.max(1, i - 6); j <= last; j++) {
      const rowB = (b + j - 1) * BANDS;
      let dot = 0;
      for (let k = 0; k < BANDS; k++) dot += mel[rowA + k] * mel[rowB + k];
      const here = i * side + j;
      grid[here] = 1 - dot + Math.min(grid[here - side], grid[here - 1], grid[here - side - 1]);
    }
  }
  return 1 - grid[n * side + n] / (n + n);
}

// Runs of short units that sound alike, which Whisper tends to tidy away.
export function findRepetitions(units: Unit[], mel: Float64Array): Repetition[] {
  const short = (u: Unit) => {
    const seconds = (u.end - u.start) * FRAME_S;
    return UNIT_MIN_S <= seconds && seconds <= UNIT_MAX_S;
  };

  const alike = (a: Unit, b: Unit) => {
    const la = a.end - a.start;
    const lb = b.end - b.start;
    if (!short(a) || (b.start - a.end) * FRAME_S > UNIT_GAP_MAX_S) return 0.0;
    const n = Math.min(la, lb);
    if (Math.max(la, n) / Math.max(n, 1) > REPEAT_DURATION_RATIO) return 0.0;
    // The last unit may be the whole word: compare only its beginning.
    return similarity(mel, a.start, b.start, n);
  };

  const found: Repetition[] = [];
  let i = 0;
  while (i + 1 < units.length) {
    const scores: number[] = [];
    let j = i;
    while (j + 1 < units.length) {
      const score = alike(units[j], units[j + 1]);
      if (score < REPEAT_SIMILARITY) break;
      scores.push(score);
      j += 1;
    }
    if (scores.length) {
      const first = units[i];
      const last = units[j];
      const lengths: number[] = [];
      for (let k = i; k < j; k++) lengths.push((units[k].end - units[k].start) * FRAME_S);
      found.push({
        start: pyRound(frameTime(first.start), 3),
        end: pyRound(frameTime(last.start), 3),
        times: scores.length + 1,
        unit_ms: pyRoundInt(1000 * median(lengths)),
        similarity: pyRound(mean(Float64Array.from(scores)), 2),
      });
      i = j;
    }
    i += 1;
  }
  return found;
}

// Stretches where the sound stops changing.
export function findHeld(mel: Float64Array, db: Float64Array, speech: Uint8Array, voiced: Uint8Array, phrases: Span[]): Held[] {
  const held: Held[] = [];
  const total = new Float64Array(BANDS);
  const centre = new Float64Array(BANDS);
  for (const [first, end] of phrases) {
    let a = first;
    while (a < end) {
      let b = a + 1;
      for (let k = 0; k < BANDS; k++) total[k] = mel[a * BANDS + k];
      // db[a:b].mean(), kept as a running total: rescanning would make a long
      // hold quadratic. The two can part only in the last bits.
      let level = db[a];
      while (b < end && speech[b]) {
        let square = 0;
        for (let k = 0; k < BANDS; k++) square += total[k] * total[k];
        const norm = Math.sqrt(square);
        const row = b * BANDS;
        let dot = 0;
        for (let k = 0; k < BANDS; k++) {
          centre[k] = total[k] / norm;
          dot += mel[row + k] * centre[k];
        }
        if (dot < PROLONG_SIMILARITY) break;
        if (Math.abs(db[b] - level / (b - a)) > PROLONG_LEVEL_DB) break;
        for (let k = 0; k < BANDS; k++) total[k] += mel[row + k];
        level += db[b];
        b += 1;
      }
      const seconds = (b - a) * FRAME_S;
      if (seconds >= PROLONG_MIN_S) {
        let on = 0;
        for (let i = a; i < b; i++) on += voiced[i];
        held.push({
          start: pyRound(frameTime(a), 3),
          end: pyRound(frameTime(b), 3),
          duration: pyRound(seconds, 2),
          voiced: on / (b - a) > 0.5,
          final: end - b < 15,
        });
        a = b;
      } else {
        a += Math.max(1, (b - a) >> 1);
      }
    }
  }
  return held;
}

// 20 ms Hann level at a 2 ms step, short enough to see an attack.
export function envelope(x: Float64Array, startS: number, endS: number): { env: Float64Array; origin: number } {
  const a = Math.max(0, Math.trunc(startS * SR));
  const b = Math.min(x.length, Math.trunc(endS * SR));
  const hann = hanning(320);
  const kernel = new Float64Array(320);
  const total = sum(hann);
  for (let i = 0; i < 320; i++) kernel[i] = hann[i] / total;
  const m = b - a;
  const squares = new Float64Array(m);
  for (let i = 0; i < m; i++) squares[i] = x[a + i] * x[a + i];
  // np.convolve(mode="same") keeps max(m, 320) points, starting where the shorter
  // input is half in. It's read every 32nd point, so only those are worked out.
  const shorter = Math.min(m, 320);
  const offset = shorter - (shorter >> 1) - 1;
  const size = Math.ceil(Math.max(m, 320) / 32);
  const env = new Float64Array(size);
  for (let i = 0; i < size; i++) {
    const t = offset + i * 32;
    const last = Math.min(m - 1, t);
    let power = 0;
    for (let j = Math.max(0, t - 319); j <= last; j++) power += squares[j] * kernel[t - j];
    env[i] = Math.sqrt(power);
  }
  return { env, origin: a / SR };
}

// Energy around the second harmonic against the fundamental, in dB, over time.
//
// A gentle onset starts with the fundamental in charge and brings the harmonics
// in within 50 to 100 ms. A hard one has them from the first cycle.
function harmonicBalance(x: Float64Array, t0: number, f0: number, floorDb: number): [number | null, number | null] {
  const length = 512;
  const window = hanning(length);
  const binHz = 1.0 / (4096 * (1 / SR)); // np.fft.rfftfreq(4096, 1 / SR)
  const firstBin = (hz: number) => {
    let k = 0;
    while (k * binHz < hz) k++;
    return k;
  };
  const h1 = firstBin(0.5 * f0);
  const h2 = firstBin(1.5 * f0);
  const h3 = firstBin(2.5 * f0);
  const plan = planFor(4096);
  const chunk = new Float64Array(length);
  const squares = new Float64Array(length);
  const power = new Float64Array(2049);
  const early: number[] = [];
  const late: number[] = [];
  for (let ms = 0; ms < 240; ms += 10) {
    const at = Math.trunc(t0 * SR) + Math.trunc((ms * SR) / 1000);
    if (at + length > x.length) break;
    for (let i = 0; i < length; i++) {
      const v = x[at + i];
      chunk[i] = v;
      squares[i] = v * v;
    }
    if (10 * Math.log10(mean(squares) + 1e-10) < floorDb + 10) continue;
    const centre = mean(chunk);
    for (let i = 0; i < length; i++) chunk[i] = (chunk[i] - centre) * window[i];
    rfftPower(plan, chunk, length, power);
    const value = 10 * Math.log10((sum(power, h2, h3 - h2) + 1e-12) / (sum(power, h1, h2 - h1) + 1e-12));
    if (ms <= 40) early.push(value);
    if (90 <= ms && ms <= 200) late.push(value);
  }
  if (!early.length || !late.length) return [null, null];
  const start = mean(Float64Array.from(early));
  return [start, mean(Float64Array.from(late)) - start];
}

function maxOf(a: Float64Array, lo: number, hi: number): number {
  let best = a[lo];
  for (let i = lo + 1; i < hi; i++) if (a[i] > best) best = a[i];
  return best;
}

// How one phrase began.
function measureOnset(x: Float64Array, startS: number, floorDb: number, f0: Float64Array, nccf: Float64Array, db: Float64Array): Onset | null {
  const { env, origin } = envelope(x, startS - 0.1, startS + 0.5);
  if (env.length < 20) return null;
  const fromStart = Math.trunc(0.1 / 0.002);
  const searchSize = env.length - fromStart;
  if (searchSize < 10) return null;
  const biggest = maxOf(env, fromStart, env.length);
  if (biggest <= 0) return null;
  // The first strong peak, not the loudest moment in the phrase.
  const strong = 0.7 * biggest;
  let top = -1;
  for (let i = fromStart + 1; i < env.length - 1; i++) {
    if (env[i] >= strong && env[i] >= env[i - 1] && env[i] >= env[i + 1]) {
      top = i;
      break;
    }
  }
  if (top < 0) {
    top = fromStart;
    while (env[top] !== biggest) top++;
  }
  const peak = env[top];
  const noise = Math.pow(10, floorDb / 20);
  const low = Math.max(0.1 * peak, 1.5 * noise);
  // Walk forward from the silence. A consonant before the vowel is part of the
  // start of the phrase, even when the level dips between the two.
  let begin = 0;
  for (let i = 0; i <= top; i++) {
    if (env[i] > low) {
      begin = Math.max(0, i - 1);
      break;
    }
  }
  let above = -1;
  for (let i = begin; i <= top && above < 0; i++) if (env[i] >= 0.9 * peak) above = i - begin;
  const riseMs = (above >= 0 ? above : top - begin) * 2.0;

  const at = (ms: number) => 20 * Math.log10(env[Math.min(begin + (ms >> 1), env.length - 1)] + 1e-9);

  const peakDb = 20 * Math.log10(peak + 1e-9);
  const t0 = origin + begin * 0.002;

  let first = pyRoundInt((t0 - WIN / (2 * SR)) / FRAME_S);
  first = Math.max(0, Math.min(first, f0.length - 1));
  const openingEnd = Math.min(first + 5, f0.length);
  let on = 0;
  for (let i = first; i < openingEnd; i++) if (f0[i] > 0) on++;
  const voicedShare = on / (openingEnd - first);
  const bodyEnd = Math.min(first + 20, nccf.length);
  const pitch: number[] = [];
  for (let i = first, end = Math.min(first + 25, f0.length); i < end; i++) if (f0[i] > 0) pitch.push(f0[i]);

  let kind: Onset["kind"] = "voiced";
  let contactDb: number | null = null;
  if (voicedShare < 0.5) {
    // It starts unvoiced. Either a short burst or sustained frication, and
    // the question for both is how much pressure went into it.
    let voicedAt = -1;
    for (let i = first, end = Math.min(first + 40, f0.length); i < end; i++) {
      if (f0[i] > 0) {
        voicedAt = i - first;
        break;
      }
    }
    const lead = (voicedAt >= 0 ? voicedAt : 40) * FRAME_S;
    kind = lead < 0.07 ? "burst" : "frication";
    const vowel = first + (voicedAt >= 0 ? voicedAt : 0);
    const consonantDb = maxOf(db, first, Math.min(Math.max(first + 1, vowel), db.length));
    const vowelDb = vowel + 1 < db.length ? maxOf(db, vowel, Math.min(vowel + 25, db.length)) : consonantDb;
    contactDb = pyRound(consonantDb - vowelDb, 1);
  }

  let startBalance: number | null = null;
  let shift: number | null = null;
  if (kind === "voiced" && pitch.length >= 3) {
    [startBalance, shift] = harmonicBalance(x, t0, median(pitch), floorDb);
  }

  return {
    t: pyRound(t0, 3),
    kind,
    rise_ms: pyRoundInt(riseMs),
    early_db: pyRound(peakDb - at(30), 1),
    by_100ms_db: pyRound(peakDb - at(100), 1),
    h2h1_db: startBalance === null ? null : pyRound(startBalance, 1),
    h2h1_shift_db: shift === null ? null : pyRound(shift, 1),
    contact_db: contactDb,
    periodicity: bodyEnd > first ? pyRound(mean(nccf, first, bodyEnd - first), 2) : null,
  };
}

// How one phrase ended: the time from 90% to 10% of its last peak.
function measureOffset(x: Float64Array, endS: number): Offset | null {
  const { env, origin } = envelope(x, endS - 0.4, endS + 0.15);
  if (env.length < 10) return null;
  const biggest = maxOf(env, 0, env.length);
  if (biggest <= 0) return null;
  let top = env.length - 1;
  while (!(env[top] >= 0.7 * biggest)) top--;
  while (top + 1 < env.length && env[top + 1] >= env[top]) top += 1;
  const peak = env[top];
  let low = -1;
  let high = -1;
  for (let i = top; i < env.length; i++) {
    if (low < 0 && env[i] <= 0.1 * peak) low = i - top;
    if (env[i] >= 0.9 * peak) high = i - top;
  }
  if (low < 0) return null;
  return { t: pyRound(origin + (top + low) * 0.002, 3), fall_ms: pyRoundInt((low - (high < low ? high : 0)) * 2.0) };
}

// Loudness across the syllables of one phrase.
function measureContour(units: Unit[], a: number, b: number, voiced: Uint8Array): Contour {
  const nuclei: Unit[] = [];
  for (const u of units) {
    if (!(a <= u.peak && u.peak < b)) continue;
    const end = Math.min(u.peak + 3, voiced.length);
    for (let i = Math.max(0, u.peak - 2); i < end; i++) {
      if (voiced[i]) {
        nuclei.push(u);
        break;
      }
    }
  }
  if (nuclei.length < 2) {
    return { nuclei: nuclei.length, range_db: null, spikes: [], final_drop_db: null, final_fade_db: null, syllable_ms: null };
  }
  const size = nuclei.length;
  const levels = new Float64Array(size);
  for (let k = 0; k < size; k++) levels[k] = nuclei[k].db;
  const centre = median(levels);
  const spikes: Spike[] = [];
  const others = new Float64Array(size - 1);
  for (let k = 0; k < size; k++) {
    for (let i = 0, o = 0; i < size; i++) if (i !== k) others[o++] = levels[i];
    const over = nuclei[k].db - median(others);
    if (over >= 6) spikes.push({ t: pyRound(frameTime(nuclei[k].peak), 3), over_db: pyRound(over, 1) });
  }
  const spacing = new Float64Array(size - 1);
  for (let k = 0; k + 1 < size; k++) spacing[k] = (nuclei[k + 1].peak - nuclei[k].peak) * FRAME_S * 1000;
  return {
    nuclei: size,
    range_db: pyRound(std(levels), 1),
    spikes,
    final_drop_db: pyRound(centre - levels[size - 1], 1),
    // One weak last syllable is ordinary. A fade takes the last two down together.
    final_fade_db: pyRound(centre - mean(levels, size - 2, 2), 1),
    syllable_ms: pyRoundInt(median(spacing)),
  };
}

// Sudden pitch jumps inside voicing, a common sign of tension.
function findPitchBreaks(f0: Float64Array, a: number, b: number): PitchBreak[] {
  const found: PitchBreak[] = [];
  let i = a;
  while (i + 3 < b) {
    const here = f0[i];
    const then = f0[i + 2];
    if (here > 0 && then > 0 && f0[i + 1] > 0) {
      const step = 12 * Math.abs(Math.log2(then / here));
      const after = f0[Math.min(i + 4, b - 1)];
      const stays = after > 0 && 12 * Math.abs(Math.log2(after / then)) < 2;
      if (PITCH_JUMP_ST <= step && step < OCTAVE_ERROR_ST && stays) {
        found.push({ t: pyRound(frameTime(i), 3), semitones: pyRound(step, 1) });
        i += 10;
        continue;
      }
    }
    i += 1;
  }
  return found;
}

function empty(): Acoustic {
  return {
    quality: { ok: false, reason: "no_signal", snr_db: 0.0, clipped: 0.0, speech_s: 0.0 },
    phrases: [],
    gaps: [],
    repetitions: [],
    held: [],
  };
}

function peaksOf(x: Float64Array) {
  let loudest = 0;
  let hot = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i] < 0 ? -x[i] : x[i]; // no Math.abs: a builtin call per sample is dear without a JIT
    if (v > loudest) loudest = v;
    if (v >= 0.995) hot++;
  }
  return { loudest, hot };
}

export function analyze(audio: Float32Array): Acoustic {
  const work = analysis(audio);
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
}

// The same answer, worked out a few milliseconds at a time. Practice measures one
// line while the next is being said, and a tap can't be kept waiting for it.
const SLICE_MS = 6;
export async function analyzeGently(audio: Float32Array): Promise<Acoustic> {
  const work = analysis(audio);
  for (;;) {
    const began = performance.now();
    do {
      const step = work.next();
      if (step.done) return step.value;
    } while (performance.now() - began < SLICE_MS);
    await new Promise((done) => setTimeout(done, 0));
  }
}

const FRAMES_A_STEP = 4;

function* analysis(audio: Float32Array): Generator<void, Acoustic> {
  const x = new Float64Array(audio);
  const { loudest, hot } = peaksOf(x);
  if (x.length < WIN || loudest < 1e-5) return empty();

  const db = levelDb(x);
  yield;
  const { floor, top, mask: speech } = gate(db);
  const clipped = hot / x.length;
  let speechFrames = 0;
  for (let i = 0; i < speech.length; i++) speechFrames += speech[i];
  const speechS = speechFrames * FRAME_S;
  const snr = floor > -90 ? top - floor : 60.0;

  let reason: Quality["reason"] = null;
  if (speechS < MIN_SPEECH_S) reason = "too_short";
  else if (snr < MIN_SNR_DB) reason = "noisy";
  else if (clipped > MAX_CLIPPED) reason = "clipped";
  const quality: Quality = { ok: reason === null, reason, snr_db: pyRound(snr, 1), clipped: pyRound(clipped, 4), speech_s: pyRound(speechS, 2) };
  if (speechS === 0) return { ...empty(), quality };

  const pitch = pitchJob(x, speech);
  for (let i = 0; i < pitch.count; i += FRAMES_A_STEP) {
    pitch.run(i, Math.min(pitch.count, i + FRAMES_A_STEP));
    yield;
  }
  const { f0, nccf } = pitch.out;
  const voiced = new Uint8Array(f0.length);
  for (let i = 0; i < f0.length; i++) voiced[i] = f0[i] > 0 ? 1 : 0;
  const units = findUnits(db, speech);

  // Phrases are speech runs split by a real pause. Shorter dips stay inside
  // the phrase and are the voicing breaks.
  const pauseFrames = pyRoundInt(PAUSE_S / FRAME_S);
  const merged: Span[] = [];
  for (const [a, b] of runs(speech)) {
    if (merged.length && a - merged[merged.length - 1][1] < pauseFrames) merged[merged.length - 1][1] = b;
    else merged.push([a, b]);
  }
  const spans = merged.filter((s) => (s[1] - s[0]) * FRAME_S >= MIN_PHRASE_S);

  // Speech frames set the turn's average, and phrases read the dips inside them.
  const wanted = speech.slice();
  for (const [a, b] of spans) wanted.fill(1, a, b);
  const spectra = melJob(x, wanted);
  for (let i = 0; i < spectra.count; i += FRAMES_A_STEP) {
    spectra.run(i, Math.min(spectra.count, i + FRAMES_A_STEP));
    yield;
  }
  const mel = normalized(spectra.out, speech);
  yield;

  const phrases: Phrase[] = [];
  for (const [a, b] of spans) {
    yield;
    const size = b - a;
    const silent = new Uint8Array(size);
    let inside = 0;
    let insideVoiced = 0;
    for (let i = 0; i < size; i++) {
      if (speech[a + i]) {
        inside++;
        insideVoiced += voiced[a + i];
      } else {
        silent[i] = 1;
      }
    }
    const breaks: VoicingBreak[] = [];
    const restarts: Onset[] = [];
    for (const [p, q] of runs(silent)) {
      const seconds = (q - p) * FRAME_S;
      if (seconds < BREAK_MIN_S) continue;
      breaks.push({ t: pyRound(frameTime(a + p), 3), duration: pyRound(seconds, 2) });
      // A hard start can come after any short silence, not only at a phrase start.
      if (q < size) {
        const again = measureOnset(x, frameTime(a + q), floor, f0, nccf, db);
        if (again) restarts.push(again);
      }
    }
    const startS = frameTime(a);
    const endS = frameTime(b);
    phrases.push({
      start: pyRound(startS, 3),
      end: pyRound(endS, 3),
      voiced_share: inside ? pyRound(insideVoiced / inside, 2) : 0.0,
      // A recording that opens mid-word cut the onset off: there is nothing to judge.
      onset: a >= MIN_LEAD_FRAMES ? measureOnset(x, startS, floor, f0, nccf, db) : null,
      offset: measureOffset(x, endS),
      contour: measureContour(units, a, b, voiced),
      breaks,
      pitch_breaks: findPitchBreaks(f0, a, b),
      restarts,
    });
  }

  const gaps: Gap[] = [];
  for (let k = 0; k + 1 < phrases.length; k++) {
    const left = phrases[k];
    const right = phrases[k + 1];
    const p = spans[k][1];
    const q = spans[k + 1][0];
    let loud = 0;
    for (let i = p; i < q; i++) if (db[i] > floor + 6) loud++;
    gaps.push({
      start: left.end,
      end: right.start,
      duration: pyRound(right.start - left.end, 2),
      audible: q > p && loud / (q - p) > 0.4,
    });
  }

  yield;
  const held = findHeld(mel, db, speech, voiced, spans);
  yield;
  const repetitions = findRepetitions(units, mel);
  return { quality, phrases, gaps, repetitions, held };
}
