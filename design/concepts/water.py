# The water in the prototype. One canvas, one clock, one model for every screen.
#
#   Surface   Six layers on critically damped springs, so a new tap redirects the
#             water mid-travel and it never overshoots. Waves travel with real
#             deep-water dispersion (long ones are faster) and moving the level
#             stirs them up, then they settle.
#   Current   Streaks are particles carried by a flow field: a uniform current plus
#             the exact potential flow round each stone and button, plus a little
#             slow curl. All divergence-free, so streaks never bunch or cross a
#             stone. They slow in front, speed up at the shoulders, close behind.
#   Stream    Progress. Speed is inverse to width, as in a real channel: quick at
#             the source, slow where it's wide, slower again at the banks.
#   Stones    Rise on springs. The current parts as they come up, not before.
#
# It pauses when hidden or off screen. Reduce Motion gets one settled still frame
# per screen. It never reads the mic.
import json


def engine(c, screens, sounds):
    pal = [c[k] for k in ("s2", "s1", "field", "d1", "d2", "d3")]
    return (SRC.replace("__PAL__", json.dumps(pal)).replace("__STONE__", c["stone"]).replace("__SCREENS__", json.dumps(screens)).replace("__SOUNDS__", json.dumps(sounds)))


SRC = r"""Water = class {
  constructor(cv) {
    this.cv = cv; this.g = cv.getContext('2d');
    const r = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    cv.width = 390 * r; cv.height = 844 * r; this.g.scale(r, r); this.g.lineJoin = 'round';  // butt caps: round ones overlap and bead a faint line
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.PAL = __PAL__; this.SCREENS = __SCREENS__; this.SOUNDS = __SOUNDS__;
    this.STONES = [[126, 318, 66, 0], [276, 506, 52, 1]];
    this.DX = [22, 10, 0, -30, -50, -30];
    const s = (x, w) => ({ x, v: 0, to: x, w });
    // Everything that can change lives on a spring: value, speed, target, stiffness.
    this.L = this.SCREENS.today.w.map((x, n) => s(x, [8.2, 7.8, 7.4, 6.6, 6, 5.5][n]));
    Object.assign(this, { steep: s(1, 7), rise: s(180, 5.5), chart: s(0, 5.5), turn: s(0, 6), clear: s(520, 7), soft: s(70, 7), still: s(1, 4), front: s(0, 3.1), wide: s(0, 2.6), reach: s(430, 4), gap: s(0, 6), show: s(0, 7), y0: s(112, 3.6), k: s(110, 3.6), x0: s(430, 3.6), bx: s(195, 9), by: s(580, 9), brx: s(176, 9), bry: s(84, 9) });
    this.rocks = this.STONES.map(() => s(0, 6)); this.picks = this.SOUNDS.map(() => s(0, 7));
    this.rings = []; this.later = []; this.t = 40; this.stir = 0; this.seed = 7; this.grain = window.GRAIN || 1;
    this.drops = Array.from({ length: 270 }, (_, n) => this.born({ n, down: n >= 130, far: n % 5 < 2, trail: [] }, true));
    this.reeds = Array.from({ length: 28 }, (_, n) => ({ n, q: ((n * .618034) % 1) * 1.8 - .9, y: 0, trail: [], age: 0 }));
    this.frame = this.frame.bind(this);
    this.seen = new IntersectionObserver(([e]) => { this.away = !e.isIntersecting; this.wake(); }); this.seen.observe(cv);
    this.onHide = () => this.wake(); document.addEventListener('visibilitychange', this.onHide);
    for (let i = 0; i < 240; i++) this.step(1 / 60);
  }
  rand() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
  stop() { cancelAnimationFrame(this.raf); this.raf = 0; this.dead = true; this.seen.disconnect(); document.removeEventListener('visibilitychange', this.onHide); }
  wake() { if (this.dead || this.raf || this.away || document.hidden) return; this.last = 0; this.raf = requestAnimationFrame(this.frame); }
  frame(now) {
    this.raf = 0; if (this.dead || this.away || document.hidden) return;
    const dt = this.last ? Math.min(.05, (now - this.last) / 1000) : 1 / 60; this.last = now;
    if (!this.calm) { const n = Math.ceil(dt / .017); for (let i = 0; i < n; i++) this.step(dt / n); }
    this.draw(); if (!this.calm) this.raf = requestAnimationFrame(this.frame);
  }
  after(sec, fn) { if (this.calm) fn(); else this.later.push([this.t + sec, fn]); }

  // ---- where the water should be on a given screen ----
  set(name, on) {
    const p = this.SCREENS[name]; this.later = [];
    const rising = p.w[2] < this.L[2].x;
    this.L.forEach((l, n) => { l.to = p.w[n]; l.w = [8.2, 7.8, 7.4, 6.6, 6, 5.5][n] * (rising ? 1 : .92); });
    this.steep.to = p.steep || 1; this.rise.to = p.rise === undefined ? 180 : p.rise; this.chart.to = p.chart ? 1 : 0; this.turn.to = name === 'river' ? 1 : 0;
    this.still.to = p.steep || p.chart ? .35 : 1;
    this.clear.to = p.clear[0]; this.soft.to = p.clear[1] - p.clear[0];
    const [bx, by, brx, bry] = p.rock || [195, 1100, 171, 50]; this.bx.to = bx; this.by.to = by; this.brx.to = brx; this.bry.to = bry;
    this.rocks.forEach((r, n) => { r.to = 0; r.w = 16; if (name === 'river') this.after(.22 + n * .2, () => { r.to = 1; r.w = 5.2; }); });
    this.choose(on, name === 'practice'); this.gap.to = name === 'practice' ? 1 : 0;
    if (name === 'river' && this.turn.x < .02) for (let i = 0; i < 100; i++) this.carry(.04, (d) => !d.down);  // already running when it comes into view
    if (p.stream) {
      [this.y0.to, this.k.to, this.x0.to, this.reach.to] = p.stream;
      if (this.show.to < .5) {  // a fresh stream runs down from its source, then widens
        ['y0', 'k', 'x0'].forEach((s) => { this[s].x = this[s].to; this[s].v = 0; });
        this.front.x = p.stream[0]; this.front.v = 0; this.wide.x = 0; this.wide.v = 0; this.wide.to = 0;
        this.reeds.forEach((r) => { r.trail = []; r.y = p.stream[0] - r.n * 11; r.age = 0; });
      }
      this.show.to = 1; this.front.to = 1080; this.after(name === 'widened' ? .95 : .3, () => { this.wide.to = 1; });
    } else this.show.to = 0;
    if (this.calm) {
      [...this.L, ...Object.values(this).filter((v) => v && v.w && 'to' in v), ...this.rocks, ...this.picks].forEach((s) => { s.x = s.to; s.v = 0; });
      for (let i = 0; i < 300; i++) this.step(1 / 60);
      this.wake();
    }
  }
  stand(y) { [-54, -35, -20, 130, 270, 420].forEach((d, n) => { this.L[n].to = y + d; this.L[n].w = n < 3 ? 22 : 9; }); if (this.calm) { this.L.forEach((l) => { l.x = l.to; }); this.wake(); } }
  choose(on, here = true) { this.picks.forEach((p, n) => { p.to = here ? (on[n] ? 1 : 0) : 0; }); if (this.calm) { this.picks.forEach((p) => { p.x = p.to; }); this.wake(); } }
  ring(x, y, rx, ry, sec = 0) { if (!this.calm) this.after(sec, () => this.rings.push({ x, y, rx, ry, at: this.t })); }

  // ---- shape of the surface ----
  swell(n, x) {
    const t = this.t, a = (n < 3 ? 2.6 : 1.5) * this.still.x + (n < 3 ? this.stir : this.stir * .5), p = n * .85;
    let y = 0;
    for (const [len, amp, q] of [[236, .58, 0], [131, .29, 1.9], [71, .13, 4.1]]) { const k = 6.2832 / len; y += amp * Math.sin(k * x + Math.sqrt(46 * k) * t * (n < 3 ? 1 : .55) + q + p); }
    return a * y;
  }
  edge(n, x) {
    const k = n < 3 ? this.steep.x : 1, u = Math.max(0, Math.min(1, ((x - 60) / k - this.DX[n]) / 250));
    let y = this.L[n].x + 20 + this.rise.x * (1 - u * u * (3 - 2 * u));
    if (this.chart.x > .002) {
      const K = [[-40, 338], [24, 338], [130, 378], [236, 378], [342, 458], [430, 458]]; let i = 0; while (i < 4 && x > K[i + 1][0]) i++;
      const f = Math.max(0, Math.min(1, (x - K[i][0]) / (K[i + 1][0] - K[i][0]))), c = K[i][1] + (K[i + 1][1] - K[i][1]) * f * f * (3 - 2 * f) + [-26, -12, 0, 120, 250, 370][n];
      y += (c - y) * this.chart.x;
    }
    return y + this.swell(n, x);
  }

  // ---- the current ----
  flow(x, y, down) {
    const dx = down ? 0 : -1, dy = down ? 1 : 0, t = this.t;
    let u = dx, v = dy, hit = false;
    const round = (cx, cy, R) => {
      if (R < 3) return; const X = (x - cx) * dx + (y - cy) * dy, Y = (x - cx) * -dy + (y - cy) * dx, r2 = X * X + Y * Y, R2 = R * R;
      if (r2 < R2) { hit = true; return; } const q = R2 / (r2 * r2), al = -q * (X * X - Y * Y), ac = -2 * q * X * Y;
      u += al * dx - ac * dy; v += al * dy + ac * dx;
    };
    if (down) this.rocks.forEach((r, n) => round(this.STONES[n][0], this.STONES[n][1], this.STONES[n][2] * 1.14 * r.x));
    else this.picks.forEach((r, n) => round(this.SOUNDS[n][0], this.SOUNDS[n][1], 27 * r.x));
    if (!down) {  // the button is a long oval lying across the current
      const ry = this.bry.x, s = ry / this.brx.x, X = (x - this.bx.x) * s, Y = y - this.by.x, r2 = X * X + Y * Y, R2 = ry * ry;
      if (r2 < R2) hit = true; else { const q = R2 / (r2 * r2); u += q * (X * X - Y * Y); v += 2 * s * q * X * Y; }
    }
    u += .11 * (Math.cos(.021 * y + .23 * t) * Math.sin(.013 * x - .11 * t) + .6 * Math.cos(.043 * y - .17 * t + 2));
    v -= .11 * (.62 * Math.sin(.021 * y + .23 * t) * Math.cos(.013 * x - .11 * t));
    return [u, v, hit];
  }
  // A stone coming up pushes the water already drawn round it, by exactly its own area.
  part() {
    const push = (cx, cy, R, was, down) => {
      const grow = R * R - was * was; if (Math.abs(grow) < .01) return;
      const out = (x, y) => { const X = x - cx, Y = y - cy, r2 = Math.max(1, X * X + Y * Y), k = Math.sqrt(Math.max(.04, (r2 + grow) / r2)); return [cx + X * k, cy + Y * k]; };
      for (const d of this.drops) if (!!d.down === down) {
        [d.x, d.y] = out(d.x, d.y);  // the head moves with its trail, or the line kinks
        for (let i = 0; i < d.trail.length; i += 2) [d.trail[i], d.trail[i + 1]] = out(d.trail[i], d.trail[i + 1]);
      }
    };
    this.rocks.forEach((r, n) => { const [cx, cy, s] = this.STONES[n], R = Math.max(0, s * 1.14 * r.x); push(cx, cy, R, r.was || 0, true); r.was = R; });
    this.picks.forEach((r, n) => { const R = Math.max(0, 27 * r.x); push(this.SOUNDS[n][0], this.SOUNDS[n][1], R, r.was || 0, false); r.was = R; });
  }
  carry(dt, skip) {
    for (const d of this.drops) {
      if (skip(d)) continue;
      const [u, v, hit] = this.flow(d.x, d.y, d.down), s = (d.down ? 50 : 34) * (d.far ? .72 : 1.12);
      d.x += u * s * dt; d.y += v * s * dt; d.age += dt;
      if (hit) d.age = Math.max(d.age, d.life - .35);
      if ((d.tick += dt) > .085 * this.grain) { d.tick = 0; d.trail.push(d.x, d.y); if (d.trail.length > 72 / this.grain) d.trail.splice(0, 2); }
      if (d.age > d.life || d.x < -130 || d.y > 960) this.born(d);
    }
  }
  born(d, first) {
    // low-discrepancy spots, so the water is evenly filled and never patchy
    d.i = first ? d.n : (this.next = (this.next || 270) + 1);
    d.x = ((d.i * .754878) % 1) * 450 - 20; d.y = ((d.i * .569840) % 1) * 884 - 20;
    d.age = first ? this.rand() * 9 : 0; d.life = 7 + this.rand() * 5; d.trail.length = 0; d.tick = 0; return d;
  }
  // ---- the stream ----
  mid(y) { const u = Math.max(0, Math.min(1, (y - this.y0.x) / 420)); return this.x0.x - (this.x0.x - 195) * u * u * (3 - 2 * u) + (9 * Math.sin((y - this.y0.x) / 46) + 4 * Math.sin(y / 74 - this.t * .5)) * (1 - u); }
  half(y) {
    const d = Math.max(0, y - this.y0.x), creek = 2.4 + d * .05, river = 3 * Math.exp(d / this.k.x);
    let h = Math.exp(Math.log(creek) + (Math.log(river) - Math.log(creek)) * this.wide.x);
    const tip = this.front.x - y; if (tip < 220) h *= tip <= 0 ? 0 : Math.sin(tip / 220 * 1.5708);
    return h;
  }

  step(dt) {
    this.t += dt;
    this.later = this.later.filter(([at, fn]) => (this.t >= at ? (fn(), false) : true));
    const go = (s) => { const a = s.w * s.w * (s.to - s.x) - 2 * s.w * s.v; s.v += a * dt; s.x += s.v * dt; };
    this.L.forEach(go); this.rocks.forEach(go); this.picks.forEach(go);
    for (const k of ['steep', 'rise', 'chart', 'turn', 'clear', 'soft', 'still', 'front', 'wide', 'reach', 'gap', 'show', 'y0', 'k', 'x0', 'bx', 'by', 'brx', 'bry']) go(this[k]);
    this.stir += (Math.min(6, Math.abs(this.L[2].v) * .009) - this.stir) * Math.min(1, dt * (Math.abs(this.L[2].v) > 60 ? 5 : 1.1));
    this.part(); this.carry(dt, (d) => (d.down ? this.turn.x < .005 && !this.turn.to : this.turn.x > .995));
    if (this.show.x > .01) for (const r of this.reeds) {
      const h = this.half(r.y), w = Math.max(.34, Math.min(3, 58 / (h + 15)));
      r.y += 84 * w * (1 - .5 * r.q * r.q) * dt; r.age += dt;
      if ((r.tick = (r.tick || 0) + dt) > .07 * this.grain) { r.tick = 0; r.trail.push(r.q + .012 * Math.sin(r.y / 90 + r.n), r.y); if (r.trail.length > 76 / this.grain) r.trail.splice(0, 2); }
      if (r.y > 900) { r.y = this.y0.x - this.rand() * 60; r.trail = []; r.age = 0; }
    }
    this.rings = this.rings.filter((r) => this.t - r.at < 3);
  }

  draw() {
    const g = this.g; g.clearRect(0, 0, 390, 844);
    const ease = (a, b, x) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
    // streaks are sorted into eight strengths and stroked once each, so 200 of them cost 16 strokes
    const lay = (list, wide) => { list.forEach((p, n) => { if (!p) return; g.strokeStyle = `rgba(255,255,255,${((n + .5) / 8 * .46).toFixed(3)})`; g.lineWidth = wide; g.stroke(p); }); };
    const ink = (box, a, x0, y0, xm, ym, x1, y1) => { const b = Math.min(7, Math.floor(a * 8)); if (a < .04) return; const p = box[b] || (box[b] = new Path2D()); p.moveTo(x0, y0); p.quadraticCurveTo(xm, ym, x1, y1); };
    const streak = (box, pts, tip, alpha) => {
      const n = pts.length / 2; if (n < 3) return;
      for (let i = 1; i < n; i++) {
        const last = i === n - 1, xm = pts[2 * i], ym = pts[2 * i + 1], x0 = (pts[2 * i - 2] + xm) / 2, y0 = (pts[2 * i - 1] + ym) / 2;
        const x1 = last ? tip[0] : (xm + pts[2 * i + 2]) / 2, y1 = last ? tip[1] : (ym + pts[2 * i + 3]) / 2, u = i / n;
        ink(box, alpha(xm, ym) * u * u * (3 - 2 * u) * (u > .9 ? (1 - u) * 6 + .4 : 1), x0, y0, xm, ym, x1, y1);
      }
    };
    if (this.show.x > .01) {
      g.globalAlpha = Math.min(1, this.show.x);
      for (const [q, add, col] of [[1, 24, 0], [1, 10, 1], [1, 0, 2], [.6, 0, 3], [.3, 0, 4]]) {
        const l = [], r = [];
        for (let y = this.y0.x; y <= 864; y += 8) {
          const h = this.half(y); if (h <= 0) break; const m = this.mid(y), e = h * q + add * Math.min(1, h / 24), b = add || q === 1 ? Math.min(2.2, h * .05) : Math.min(5, h * .06);
          l.push([m - e + b * Math.sin(y / 41 - this.t * 1.3 + q * 4), y]); r.push([m + e + b * Math.sin(y / 37 - this.t * 1.1 + 2 + q * 4), y]);
        }
        if (l.length < 2) continue; g.beginPath(); l.concat(r.reverse()).forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = this.PAL[col]; g.fill();
      }
      const box = [];
      for (const r of this.reeds) {
        const pts = []; for (let i = 0; i < r.trail.length; i += 2) { const y = r.trail[i + 1]; pts.push(this.mid(y) + this.half(y) * r.trail[i], y); }
        streak(box, pts, [this.mid(r.y) + this.half(r.y) * r.q, r.y], (x, y) => (.25 + .5 * ((r.n * .37) % 1)) * ease(14, 80, this.half(y)) * (1 - ease(this.reach.x, this.reach.x + 90, y)) * Math.min(1, r.age * 2));
      }
      lay(box, 1.5); g.globalAlpha = 1;
    }
    for (let n = 0; n < 6; n++) {
      if (Math.min(this.edge(n, 0), this.edge(n, 390)) > 850) continue;
      g.beginPath(); g.moveTo(-4, 850); for (let x = -4; x <= 396; x += 5) g.lineTo(x, this.edge(n, x)); g.lineTo(396, 850); g.closePath(); g.fillStyle = this.PAL[n]; g.fill();
    }
    const near = [], far = [], top = this.clear.x, deep = top + Math.max(20, this.soft.x);
    for (const d of this.drops) {
      const life = Math.min(1, d.age / 1.2, (d.life - d.age) / 1.2) * (d.down ? ease(.5, 1, this.turn.x) : 1 - ease(0, .5, this.turn.x));
      if (life > 0) streak(d.far ? far : near, d.trail, [d.x, d.y], (x, y) => (d.far ? .45 : .8) * life * ease(top, deep, y) * ease(8, 60, y - this.edge(2, x)) * (1 - this.gap.x * (1 - ease(26, 44, Math.abs(y - 572)))));
    }
    lay(far, 1.1); lay(near, 1.7);
    this.rocks.forEach((r, n) => {
      if (r.x < .02) return; const [cx, cy, R, k] = this.STONES[n], shape = (s, w) => { g.beginPath(); for (let i = 0; i <= 64; i++) { const a = i / 64 * 6.2832, q = s * (1 + .05 * Math.sin(2 * a + 1 + k) + .035 * Math.sin(3 * a + 2 * k) + w * Math.sin(4 * a - this.t * .8)); g[i ? 'lineTo' : 'moveTo'](cx + q * Math.cos(a), cy + q * Math.sin(a) * .94); } g.closePath(); };
      g.globalAlpha = Math.min(1, r.x * 1.3);
      shape(R * r.x + 7, .012); g.strokeStyle = 'rgba(255,255,255,.2)'; g.lineWidth = 1.5; g.stroke();
      shape(R * (.55 + .45 * r.x), 0); g.fillStyle = '__STONE__'; g.fill(); g.globalAlpha = 1;
    });
    for (const r of this.rings) for (let n = 0; n < 3; n++) {
      const age = this.t - r.at, d = 44 * Math.pow(age, .8) - n * 13; if (d <= 0) continue;
      const a = .5 * Math.exp(-age * 1.35) * (1 - n * .28) * Math.min(1, d / 8); if (a < .01) continue;
      const w = r.rx + d, h = r.ry + d, rad = Math.min(w, h); g.beginPath(); g.roundRect(r.x - w, r.y - h, 2 * w, 2 * h, rad); g.strokeStyle = `rgba(255,255,255,${a.toFixed(3)})`; g.lineWidth = 1.6; g.stroke();
    }
  }
};
cv = (el) => {
  if (this.sea) this.sea.stop(); this.sea = null; if (!el) return;
  this.sea = new this.Water(el); this.was = this.state.to; this.sea.set(this.state.to, this.state.on); this.sea.wake();
};
componentDidUpdate() {
  const s = this.state, sea = this.sea; if (!sea) return;
  if (s.to !== this.was) { this.was = s.to; sea.set(s.to, s.on); }
  if (s.on !== this.had) { if (this.had && s.to === 'practice') { sea.choose(s.on); const n = s.on.findIndex((v, k) => v !== this.had[k]); if (s.on[n]) sea.ring(sea.SOUNDS[n][0], sea.SOUNDS[n][1], 26, 26); } this.had = s.on; }
  const praised = s.at === 'run' && s.i === 2 && !s.again && !s.out; if (praised && !this.rang) sea.ring(195, 726, 171, 50, .3); this.rang = praised;
}"""
