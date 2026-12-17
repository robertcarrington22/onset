"worklet";
// The water. One body of it for every screen, worked out on the drawing thread so
// nothing the app is busy with makes it stutter. This is design/concepts/water.py,
// with fewer particles.
//
//   Surface   Six layers on critically damped springs, so a new tap redirects the
//             water mid-travel and it never overshoots. Long waves run faster than
//             short ones, as they do at sea, and moving the level stirs them up.
//   Current   Streaks are particles carried by a uniform current plus the exact
//             flow round each stone and button. They slow in front, speed up at
//             the shoulders and close behind.
//   Stream    Quick where it's narrow, slow where it's wide and at the banks.
//   Stones    Rise on springs, and push aside the water already drawn round them.
//
// It never reads the mic. Units are a 390 wide screen; `h` is its height in those.
import { Skia, type SkCanvas, type SkPaint, type SkPath, type SkPathBuilder } from "@shopify/react-native-skia";

export type Stone = { x: number; y: number; r: number };

export type Scene = {
  name: string;
  levels: number[]; // where each of the six layers sits
  clear: [number, number]; // streaks fade in between these heights, under the words
  rock?: [number, number, number, number] | null; // the button they part round: centre, half width, half height
  steep?: number; // under 1 makes the edge a hard start
  rise?: number; // how far the edge climbs from left to right, 0 is flat
  keen?: number; // how strongly streaks show; lower where there are words over them
  down?: boolean; // the current runs down the screen
  stones?: Stone[];
  stream?: { from: number; spread: number; x: number; reach: number; wait: number } | null;
};

type Spring = { x: number; v: number; to: number; w: number };
type Drop = { i: number; down: boolean; far: boolean; x: number; y: number; age: number; life: number; tick: number; trail: number[] };
type Reed = { q: number; y: number; age: number; tick: number; shade: number; n: number; trail: number[] };
type Rock = { s: Stone; up: Spring; was: number; k: number };
type Ring = { x: number; y: number; rx: number; ry: number; at: number };

export type Palette = { layers: string[]; stone: string };

export type Sea = {
  h: number;
  t: number;
  stir: number;
  seed: number;
  next: number;
  name: string;
  calm: boolean;
  level: Spring[];
  one: Record<"steep" | "keen" | "rise" | "turn" | "clear" | "soft" | "front" | "wide" | "reach" | "show" | "from" | "spread" | "side" | "bx" | "by" | "brx" | "bry", Spring>;
  drops: Drop[];
  reeds: Reed[];
  rocks: Rock[];
  rings: Ring[];
  later: { at: number; what: string; n: number }[];
  ink: { layers: SkPaint[]; stone: SkPaint; halo: SkPaint; near: SkPaint[]; far: SkPaint[]; ring: SkPaint } | null;
};

const DROPS = 200;
const ACROSS = 76; // how many of them run across; the rest run down
const REEDS = 24;
const GRAIN = 0.16; // seconds between points on a trail
const TRAIL = 36; // numbers kept, so eighteen points
const LONG = 52; // and for the ones running down, which have further to go
const DX = [22, 10, 0, -30, -50, -30];
const QUICK = [8.2, 7.8, 7.4, 6.6, 6, 5.5];
const STEP = 1 / 60;

const spring = (x: number, w: number): Spring => ({ x, v: 0, to: x, w });
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const ease = (a: number, b: number, x: number) => {
  const u = clamp((x - a) / (b - a), 0, 1);
  return u * u * (3 - 2 * u);
};

// These run on the drawing thread, where each one is set up as the file loads. So
// anything a function calls has to come before it.

function random(s: Sea) {
  s.seed = (s.seed * 16807) % 2147483647;
  return s.seed / 2147483647;
}

// Evenly scattered spots, so the water is never patchy.
function born(s: Sea, d: Drop, first: boolean) {
  if (!first) d.i = s.next++;
  d.x = ((d.i * 0.754878) % 1) * 450 - 20;
  d.y = ((d.i * 0.56984) % 1) * (s.h + 40) - 20;
  d.age = first ? random(s) * 9 : 0;
  d.life = 7 + random(s) * 5;
  d.tick = 0;
  d.trail = [];
}

function after(s: Sea, seconds: number, what: string, n = 0) {
  s.later.push({ at: s.t + seconds, what, n });
}

function happen(s: Sea, what: string, n: number) {
  if (what === "rise" && s.rocks[n]) {
    s.rocks[n].up.to = 1;
    s.rocks[n].up.w = 5.2;
  } else if (what === "widen") s.one.wide.to = 1;
}

export function ripple(s: Sea, x: number, y: number, rx: number, ry: number) {
  if (!s.calm) s.rings.push({ x, y, rx, ry, at: s.t });
}

// ---- the surface ----
function swell(s: Sea, n: number, x: number) {
  const a = n < 3 ? 2.6 + s.stir : 1.5 + s.stir * 0.5;
  const p = n * 0.85;
  const pace = s.t * (n < 3 ? 1 : 0.55);
  const k1 = 0.026624, k2 = 0.047963, k3 = 0.088496; // waves 236, 131 and 71 long
  return a * (0.58 * Math.sin(k1 * x + 1.10667 * pace + p) + 0.29 * Math.sin(k2 * x + 1.48536 * pace + 1.9 + p) + 0.13 * Math.sin(k3 * x + 2.01762 * pace + 4.1 + p));
}

function edge(s: Sea, n: number, x: number) {
  const k = n < 3 ? s.one.steep.x : 1;
  const u = clamp(((x - 60) / k - DX[n]) / 250, 0, 1);
  return s.level[n].x + 20 + s.one.rise.x * (1 - u * u * (3 - 2 * u)) + swell(s, n, x);
}

// ---- the current ----
function carry(s: Sea, dt: number, down: boolean) {
  const t = s.t;
  const { bx, by, brx, bry } = s.one;
  const squash = bry.x / brx.x;
  const b2 = bry.x * bry.x;
  for (const d of s.drops) {
    if (d.down !== down) continue;
    const { x, y } = d;
    let u = down ? 0 : -1;
    let v = down ? 1 : 0;
    let hit = false;
    if (down) {
      for (const r of s.rocks) {
        const R = r.s.r * 1.14 * r.up.x;
        if (R < 3) continue;
        const X = y - r.s.y;
        const Y = r.s.x - x;
        const r2 = X * X + Y * Y;
        if (r2 < R * R) {
          hit = true;
          continue;
        }
        const q = (R * R) / (r2 * r2);
        v -= q * (X * X - Y * Y);
        u += 2 * q * X * Y;
      }
    } else {
      // The button is a long oval lying across the current.
      const X = (x - bx.x) * squash;
      const Y = y - by.x;
      const r2 = X * X + Y * Y;
      if (r2 < b2) hit = true;
      else {
        const q = b2 / (r2 * r2);
        u += q * (X * X - Y * Y);
        v += 2 * squash * q * X * Y;
      }
    }
    // A little slow curl, so the lines aren't ruled.
    u += 0.11 * (Math.cos(0.021 * y + 0.23 * t) * Math.sin(0.013 * x - 0.11 * t) + 0.6 * Math.cos(0.043 * y - 0.17 * t + 2));
    v -= 0.068 * Math.sin(0.021 * y + 0.23 * t) * Math.cos(0.013 * x - 0.11 * t);
    // Running down, the whole width bends together, the way a river does.
    if (down) u += 0.3 * Math.sin(0.0125 * y + 0.0035 * x - 0.06 * t);
    const pace = (down ? 50 : 34) * (d.far ? 0.72 : 1.12) * dt;
    d.x += u * pace;
    d.y += v * pace;
    d.age += dt;
    if (hit) d.age = Math.max(d.age, d.life - 0.35);
    d.tick += dt;
    if (d.tick > GRAIN) {
      d.tick = 0;
      d.trail.push(d.x, d.y);
      if (d.trail.length > (down ? LONG : TRAIL)) d.trail.splice(0, 2);
    }
    if (d.age > d.life || d.x < -130 || d.y > s.h + 116) born(s, d, false);
  }
}

// A stone coming up pushes the water already drawn round it, by its own area.
function part(s: Sea) {
  for (const r of s.rocks) {
    const R = Math.max(0, r.s.r * 1.14 * r.up.x);
    const grow = R * R - r.was * r.was;
    r.was = R;
    if (Math.abs(grow) < 0.01) continue;
    for (const d of s.drops) {
      if (!d.down) continue;
      for (let i = -2; i < d.trail.length; i += 2) {
        const X = (i < 0 ? d.x : d.trail[i]) - r.s.x;
        const Y = (i < 0 ? d.y : d.trail[i + 1]) - r.s.y;
        const r2 = Math.max(1, X * X + Y * Y);
        const k = Math.sqrt(Math.max(0.04, (r2 + grow) / r2));
        if (i < 0) {
          d.x = r.s.x + X * k;
          d.y = r.s.y + Y * k;
        } else {
          d.trail[i] = r.s.x + X * k;
          d.trail[i + 1] = r.s.y + Y * k;
        }
      }
    }
  }
}

// ---- the stream ----
function mid(s: Sea, y: number) {
  const o = s.one;
  const u = clamp((y - o.from.x) / 420, 0, 1);
  return o.side.x - (o.side.x - 195) * u * u * (3 - 2 * u) + (9 * Math.sin((y - o.from.x) / 46) + 4 * Math.sin(y / 74 - s.t * 0.5)) * (1 - u);
}

function half(s: Sea, y: number) {
  const o = s.one;
  const d = Math.max(0, y - o.from.x);
  const creek = Math.log(2.4 + d * 0.05);
  const river = Math.log(3) + d / o.spread.x;
  const h = Math.exp(creek + (river - creek) * o.wide.x);
  const tip = o.front.x - y;
  return tip >= 220 ? h : tip <= 0 ? 0 : h * Math.sin((tip / 220) * 1.5708);
}

function drift(s: Sea, dt: number) {
  for (const r of s.reeds) {
    const w = clamp(58 / (half(s, r.y) + 15), 0.34, 3);
    r.y += 84 * w * (1 - 0.5 * r.q * r.q) * dt;
    r.age += dt;
    r.tick += dt;
    if (r.tick > 0.13) {
      r.tick = 0;
      r.trail.push(r.q + 0.012 * Math.sin(r.y / 90 + r.n), r.y);
      if (r.trail.length > 40) r.trail.splice(0, 2);
    }
    if (r.y > s.h + 56) {
      r.y = s.one.from.x - random(s) * 60;
      r.trail = [];
      r.age = 0;
    }
  }
}

export function setScene(s: Sea, p: Scene) {
  const o = s.one;
  const rising = p.levels[2] < s.level[2].x;
  s.later = [];
  s.level.forEach((l, n) => {
    l.to = p.levels[n];
    l.w = QUICK[n] * (rising ? 1 : 0.92);
  });
  o.steep.to = p.steep ?? 1;
  o.keen.to = p.keen ?? 1;
  o.rise.to = p.rise ?? 180;
  o.turn.to = p.down ? 1 : 0;
  o.clear.to = p.clear[0];
  o.soft.to = p.clear[1] - p.clear[0];
  o.bx.to = p.rock?.[0] ?? 195;
  o.by.to = p.rock?.[1] ?? s.h + 260;
  o.brx.to = p.rock?.[2] ?? 171;
  o.bry.to = p.rock?.[3] ?? 50;
  if (p.down && o.turn.x < 0.02) for (let i = 0; i < 25; i++) carry(s, 0.16, true);

  // Stones that are staying stay. New ones come up one after the other, and the
  // rest go under.
  const want = p.stones ?? [];
  let fresh = 0;
  for (const r of s.rocks) {
    if (want.some((w) => w.x === r.s.x && w.y === r.s.y)) continue;
    r.up.to = 0;
    r.up.w = 16;
  }
  want.forEach((w, k) => {
    const here = s.rocks.find((r) => r.s.x === w.x && r.s.y === w.y);
    const rock = here ?? { s: w, up: spring(0, 5.2), was: 0, k };
    if (!here) s.rocks.push(rock);
    if (rock.up.to === 1) return;
    after(s, 0.22 + fresh++ * 0.2, "rise", s.rocks.indexOf(rock));
  });

  if (p.stream) {
    o.from.to = p.stream.from;
    o.spread.to = p.stream.spread;
    o.side.to = p.stream.x;
    o.reach.to = p.stream.reach;
    if (o.show.to < 0.5) {
      // A fresh stream runs down from its source, then widens.
      for (const k of [o.from, o.spread, o.side]) {
        k.x = k.to;
        k.v = 0;
      }
      o.front.x = p.stream.from;
      o.front.v = 0;
      o.wide.x = 0;
      o.wide.v = 0;
      o.wide.to = 0;
      for (const r of s.reeds) {
        r.trail = [];
        r.y = p.stream.from - r.n * 11;
        r.age = 0;
      }
    }
    o.show.to = 1;
    o.front.to = s.h + 236;
    after(s, p.stream.wait, "widen");
  } else o.show.to = 0;
  s.name = p.name;

  if (s.calm) {
    // Reduced motion: everything is already where it's going.
    for (const l of s.later) happen(s, l.what, l.n);
    s.later = [];
    for (const k of [...s.level, ...Object.values(o), ...s.rocks.map((r) => r.up)]) {
      k.x = k.to;
      k.v = 0;
    }
    for (const r of s.reeds) r.y = o.from.x + r.n * 12;
    for (let i = 0; i < 50; i++) {
      part(s);
      carry(s, 0.1, Boolean(p.down));
      if (o.show.x > 0.01) drift(s, 0.1);
    }
  }
}

export function makeSea(h: number, scene: Scene, calm: boolean): Sea {
  const s: Sea = {
    h, t: 40, stir: 0, seed: 7, next: DROPS, name: "", calm,
    level: scene.levels.map((x, n) => spring(x, QUICK[n])),
    one: {
      steep: spring(scene.steep ?? 1, 7), keen: spring(scene.keen ?? 1, 5), rise: spring(scene.rise ?? 180, 6), turn: spring(scene.down ? 1 : 0, 6), clear: spring(scene.clear[0], 7), soft: spring(scene.clear[1] - scene.clear[0], 7),
      front: spring(0, 3.1), wide: spring(0, 2.6), reach: spring(430, 4), show: spring(0, 7), from: spring(112, 3.6), spread: spring(110, 3.6), side: spring(430, 3.6),
      bx: spring(scene.rock?.[0] ?? 195, 9), by: spring(scene.rock?.[1] ?? h + 260, 9), brx: spring(scene.rock?.[2] ?? 171, 9), bry: spring(scene.rock?.[3] ?? 50, 9),
    },
    drops: [], reeds: [], rocks: [], rings: [], later: [], ink: null,
  };
  for (let i = 0; i < DROPS; i++) {
    const d: Drop = { i, down: i >= ACROSS, far: i % 5 < 2, x: 0, y: 0, age: 0, life: 1, tick: 0, trail: [] };
    born(s, d, true);
    s.drops.push(d);
  }
  for (let n = 0; n < REEDS; n++) s.reeds.push({ n, q: ((n * 0.618034) % 1) * 1.8 - 0.9, y: 0, age: 0, tick: 0, shade: 0.25 + 0.5 * ((n * 0.37) % 1), trail: [] });
  setScene(s, scene);
  // Already flowing when it first shows.
  for (let i = 0; i < 40; i++) carry(s, 0.1, Boolean(scene.down));
  return s;
}

function go(k: Spring, dt: number) {
  k.v += (k.w * k.w * (k.to - k.x) - 2 * k.w * k.v) * dt;
  k.x += k.v * dt;
}

function step(s: Sea, dt: number) {
  const o = s.one;
  s.t += dt;
  if (s.later.length) {
    const due = s.later.filter((l) => s.t >= l.at);
    if (due.length) {
      s.later = s.later.filter((l) => s.t < l.at);
      for (const l of due) happen(s, l.what, l.n);
    }
  }
  for (const l of s.level) go(l, dt);
  for (const k of Object.values(o)) go(k, dt);
  for (const r of s.rocks) go(r.up, dt);
  const rush = Math.abs(s.level[2].v);
  s.stir += (Math.min(6, rush * 0.009) - s.stir) * Math.min(1, dt * (rush > 60 ? 5 : 1.1));
  part(s);
  if (o.turn.x < 0.995) carry(s, dt, false);
  if (o.turn.x > 0.005 || o.turn.to) carry(s, dt, true);
  if (o.show.x > 0.01) drift(s, dt);
  if (s.rings.length) s.rings = s.rings.filter((r) => s.t - r.at < 3);
}

// Moves it on by `dt` seconds, in steps small enough that the springs stay steady.
export function flow(s: Sea, dt: number) {
  if (s.calm) return;
  const n = Math.max(1, Math.min(3, Math.round(dt / STEP)));
  const each = Math.min(dt, 0.05) / n;
  for (let i = 0; i < n; i++) step(s, each);
}

// ---- drawing ----
export function ink(s: Sea, p: Palette) {
  const paint = (color: string, stroke = 0) => {
    const x = Skia.Paint();
    x.setAntiAlias(true);
    x.setColor(Skia.Color(color));
    if (stroke) {
      x.setStyle(1); // stroke
      x.setStrokeWidth(stroke);
      x.setStrokeJoin(1); // round, with flat ends: round ends overlap and bead a faint line
    }
    return x;
  };
  const shades = (w: number) => [0, 1, 2, 3, 4, 5, 6, 7].map((n) => paint(`rgba(255, 255, 255, ${(((n + 0.5) / 8) * 0.46).toFixed(3)})`, w));
  s.ink = { layers: p.layers.map((c) => paint(c)), stone: paint(p.stone), halo: paint("rgba(255, 255, 255, 0.2)", 1.5), near: shades(1.7), far: shades(1.1), ring: paint("#FFFFFF", 1.6) };
}

// Streaks are sorted into eight strengths and each is stroked once.
type Box = (SkPathBuilder | null)[];
const box = (): Box => [null, null, null, null, null, null, null, null];
// Stronger toward the head, then softening off at the very tip.
const along = (u: number) => u * u * (3 - 2 * u) * (u > 0.9 ? (1 - u) * 6 + 0.4 : 1);

function finish(c: SkCanvas, b: SkPathBuilder, paint: SkPaint) {
  const path: SkPath = b.detach();
  c.drawPath(path, paint);
  path.dispose();
  b.dispose();
}

function lay(c: SkCanvas, b: Box, paints: SkPaint[]) {
  for (let n = 0; n < 8; n++) {
    const one = b[n];
    if (one) finish(c, one, paints[n]);
  }
}

// One bit of a streak, from the middle of the last segment to the middle of this.
function bit(b: Box, a: number, x0: number, y0: number, xm: number, ym: number, x1: number, y1: number) {
  if (a < 0.04) return;
  const n = Math.min(7, Math.floor(a * 8));
  let p = b[n];
  if (!p) {
    p = Skia.PathBuilder.Make();
    b[n] = p;
  }
  p.moveTo(x0, y0);
  p.quadTo(xm, ym, x1, y1);
}

export function paint(s: Sea, c: SkCanvas) {
  const inks = s.ink;
  if (!inks) return;
  const o = s.one;
  const H = s.h + 8;

  if (o.show.x > 0.01) {
    const bands: [number, number, number][] = [[1, 24, 0], [1, 10, 1], [1, 0, 2], [0.6, 0, 3], [0.3, 0, 4]];
    for (const [q, add, col] of bands) {
      const left: number[] = [];
      const right: number[] = [];
      const ys: number[] = [];
      for (let y = o.from.x; y <= H + 12; y += 10) {
        const h = half(s, y);
        if (h <= 0) break;
        const m = mid(s, y);
        const e = h * q + add * Math.min(1, h / 24);
        const b = q === 1 ? Math.min(2.2, h * 0.05) : Math.min(5, h * 0.06);
        ys.push(y);
        left.push(m - e + b * Math.sin(y / 41 - s.t * 1.3 + q * 4));
        right.push(m + e + b * Math.sin(y / 37 - s.t * 1.1 + 2 + q * 4));
      }
      if (ys.length < 2) continue;
      const p = Skia.PathBuilder.Make();
      p.moveTo(left[0], ys[0]);
      for (let i = 1; i < ys.length; i++) p.lineTo(left[i], ys[i]);
      for (let i = ys.length - 1; i >= 0; i--) p.lineTo(right[i], ys[i]);
      p.close();
      finish(c, p, inks.layers[col]);
    }
    const b = box();
    for (const r of s.reeds) {
      const n = r.trail.length / 2;
      if (n < 3) continue;
      const xs: number[] = [];
      const strength: number[] = [];
      for (let i = 0; i < n; i++) {
        const y = r.trail[2 * i + 1];
        const h = half(s, y);
        xs.push(mid(s, y) + h * r.trail[2 * i]);
        strength.push(ease(14, 80, h) * (1 - ease(o.reach.x, o.reach.x + 90, y)));
      }
      for (let i = 1; i < n - 1; i++) {
        const ym = r.trail[2 * i + 1];
        bit(b, r.shade * strength[i] * along(i / n) * Math.min(1, r.age * 2), (xs[i - 1] + xs[i]) / 2, (r.trail[2 * i - 1] + ym) / 2, xs[i], ym, (xs[i] + xs[i + 1]) / 2, (ym + r.trail[2 * i + 3]) / 2);
      }
    }
    lay(c, b, inks.near);
  }

  for (let n = 0; n < 6; n++) {
    if (s.level[n].x - 8 > H) continue;
    const p = Skia.PathBuilder.Make();
    p.moveTo(-4, H);
    if (s.level[n].x + 210 < 0) {
      // All of it is above the top, so it's a plain sheet.
      p.lineTo(-4, -4);
      p.lineTo(396, -4);
    } else {
      const by = n < 3 && o.steep.x < 0.7 ? 3 : 8; // a steep edge needs closer points to stay round
      for (let x = -4; x <= 396 + by; x += by) p.lineTo(x, edge(s, n, x));
    }
    p.lineTo(396, H);
    p.close();
    finish(c, p, inks.layers[n]);
  }

  const near = box();
  const far = box();
  const top = o.clear.x;
  const deep = top + Math.max(20, o.soft.x);
  const acrossOn = 1 - ease(0, 0.5, o.turn.x);
  const downOn = ease(0.5, 1, o.turn.x);
  const open = s.level[2].x + 210 < 0; // no surface on screen, so nothing to keep clear of
  if (top < H) {
    for (const d of s.drops) {
      const life = Math.min(1, d.age / 1.2, (d.life - d.age) / 1.2) * (d.down ? downOn : acrossOn) * (d.far ? 0.45 : 0.8) * o.keen.x;
      const pts = d.trail;
      const n = pts.length / 2;
      if (life < 0.04 || n < 3 || (d.y < top && pts[1] < top)) continue;
      const b = d.far ? far : near;
      for (let i = 1; i < n; i++) {
        const last = i === n - 1;
        const xm = pts[2 * i];
        const ym = pts[2 * i + 1];
        const a = life * along(i / n) * ease(top, deep, ym);
        if (a < 0.04) continue;
        bit(
          b,
          open ? a : a * ease(8, 60, ym - edge(s, 2, xm)),
          (pts[2 * i - 2] + xm) / 2,
          (pts[2 * i - 1] + ym) / 2,
          xm,
          ym,
          last ? d.x : (xm + pts[2 * i + 2]) / 2,
          last ? d.y : (ym + pts[2 * i + 3]) / 2,
        );
      }
    }
    lay(c, far, inks.far);
    lay(c, near, inks.near);
  }

  for (const r of s.rocks) {
    if (r.up.x < 0.02) continue;
    const a = Math.min(1, r.up.x * 1.3);
    const shape = (size: number, wobble: number) => {
      const p = Skia.PathBuilder.Make();
      for (let i = 0; i < 48; i++) {
        const g = (i / 48) * 6.2832;
        const q = size * (1 + 0.05 * Math.sin(2 * g + 1 + r.k) + 0.035 * Math.sin(3 * g + 2 * r.k) + wobble * Math.sin(4 * g - s.t * 0.8));
        const x = r.s.x + q * Math.cos(g);
        const y = r.s.y + q * Math.sin(g) * 0.94;
        if (i) p.lineTo(x, y);
        else p.moveTo(x, y);
      }
      p.close();
      return p;
    };
    inks.halo.setAlphaf(0.2 * a);
    finish(c, shape(r.s.r * r.up.x + 7, 0.012), inks.halo);
    inks.stone.setAlphaf(a);
    finish(c, shape(r.s.r * (0.55 + 0.45 * r.up.x), 0), inks.stone);
  }

  for (const r of s.rings) {
    for (let n = 0; n < 3; n++) {
      const age = s.t - r.at;
      const d = 44 * Math.pow(age, 0.8) - n * 13;
      if (d <= 0) continue;
      const a = 0.5 * Math.exp(-age * 1.35) * (1 - n * 0.28) * Math.min(1, d / 8);
      if (a < 0.01) continue;
      const w = r.rx + d;
      const h = r.ry + d;
      const round = Math.min(w, h);
      inks.ring.setAlphaf(a);
      c.drawRRect(Skia.RRectXY(Skia.XYWHRect(r.x - w, r.y - h, 2 * w, 2 * h), round, round), inks.ring);
    }
  }
}
