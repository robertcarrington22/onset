// The maths behind the voice line in Practice. It is the real waveform: for every
// few milliseconds of sound the microphone sends the highest and lowest point the
// air pressure reached, in the order it reached them, and the line goes through
// both. Nothing is averaged, smoothed or invented.
//
//   - Height is linear. Twice as loud is twice as tall. Only the last fifth of the
//     height eases off, so a shout nears the top instead of clipping flat.
//   - One scale for everything on screen. It's set from the person's own voice in
//     the first second or so of speech, then holds, so a loud word stays a tall one.
//   - Silence is what the microphone hears in silence: nearly nothing.
//
// No React and no native calls in here, so the tests and the prototype can run it.

export const BUCKET = 0.016; // seconds of sound behind each pair of points
export const USUAL_AT = 0.42; // where an everyday vowel peaks, as a share of full height
const KEEP = 900; // points held, a little over five seconds
const LAG = 0.05; // how far behind the mic the line runs, so uneven delivery can't make it stutter
const QUIETEST = 0.0012; // below this a phone mic is hearing itself

export type Line = {
  pts: number[]; // signed peaks, two per bucket, as a ring
  wrote: number; // how many points have arrived
  shown: number; // how many have scrolled on, as a fraction
  usual: number; // the person's everyday vowel peak
  floor: number; // the room
  spoken: number; // seconds of speech the scale has learned from
  gain: number; // what is drawn now, easing toward 1 / usual
};

export function makeLine(usual: number): Line {
  const pts: number[] = [];
  for (let i = 0; i < KEEP; i++) pts.push(0);
  return { pts, wrote: 0, shown: 0, usual: usual || 0.05, floor: QUIETEST / 2, spoken: usual ? 0.4 : 0, gain: USUAL_AT / (usual || 0.05) };
}

// A batch from the mic. Each pair is one bucket.
export function hear(l: Line, batch: number[]) {
  for (let i = 0; i + 1 < batch.length; i += 2) {
    l.pts[l.wrote % KEEP] = batch[i];
    l.pts[(l.wrote + 1) % KEEP] = batch[i + 1];
    l.wrote += 2;
    const peak = Math.max(Math.abs(batch[i]), Math.abs(batch[i + 1]));
    l.floor += (peak - l.floor) * (peak < l.floor ? 0.2 : 0.002);
    if (peak < Math.max(QUIETEST * 2, l.floor * 4)) continue;
    // Settles where seven in ten spoken peaks sit under it. A voice it has never
    // heard is found within half a second, however quiet. It's still quick up to a
    // second and a half, then so slow that a loud sentence can't talk it down.
    const k = l.spoken < 0.4 ? 0.3 : l.spoken < 1.5 ? 0.05 : 0.0006;
    l.usual = Math.max(QUIETEST * 4, l.usual * Math.exp(peak > l.usual ? k * 0.7 : -k * 0.3));
    l.spoken += BUCKET;
  }
}

// Moves the line on by dt seconds. It follows the mic's clock, not the screen's.
export function roll(l: Line, dt: number) {
  const rate = 2 / BUCKET;
  const want = l.wrote - LAG * rate;
  l.shown += dt * rate;
  const off = want - l.shown;
  if (Math.abs(off) > rate * 0.4) l.shown = want; // the first sound, or after a gap
  else l.shown += off * Math.min(1, dt * 4);
  l.shown = Math.max(0, Math.min(l.shown, l.wrote));
  l.gain += (USUAL_AT / l.usual - l.gain) * Math.min(1, dt * 5);
}

// Linear to four fifths of the height, then easing so it can't clip.
export function height(v: number): number {
  const a = Math.abs(v);
  const h = a <= 0.8 ? a : 0.8 + 0.2 * Math.tanh((a - 0.8) / 0.2);
  return v < 0 ? -h : h;
}

// Height of the nth point from the start, between -1 and 1.
export function at(l: Line, n: number): number {
  if (n < 0 || n >= l.wrote || n < l.wrote - KEEP) return 0;
  return height(l.pts[n % KEEP] * l.gain);
}

// Turns raw sound into the pairs `hear` takes: for each bucket, the lowest and
// highest point in the order they came. The same maths as PeakStore in
// modules/onset-mic/ios/Waveform.swift, for a microphone that isn't the phone's.
export type Peaks = { length: number; keep: number; seen: number; lastIn: number; lastOut: number; low: number; high: number; lowAt: number; highAt: number };

export function makePeaks(rate: number): Peaks {
  // Takes out the slow drift and handling rumble under 60 Hz, below any voice.
  return { length: Math.max(1, Math.round(rate * BUCKET)), keep: Math.exp((-2 * Math.PI * 60) / rate), seen: 0, lastIn: 0, lastOut: 0, low: 0, high: 0, lowAt: 0, highAt: 0 };
}

export function peaks(p: Peaks, samples: ArrayLike<number>, from = 0): number[] {
  const out: number[] = [];
  for (let i = Math.max(0, from); i < samples.length; i++) {
    const x = samples[i];
    const y = p.keep * (p.lastOut + x - p.lastIn);
    p.lastIn = x;
    p.lastOut = y;
    if (p.seen === 0 || y < p.low) { p.low = y; p.lowAt = p.seen; }
    if (p.seen === 0 || y > p.high) { p.high = y; p.highAt = p.seen; }
    if (++p.seen >= p.length) {
      p.seen = 0;
      if (p.lowAt < p.highAt) out.push(p.low, p.high);
      else out.push(p.high, p.low);
    }
  }
  return out;
}
