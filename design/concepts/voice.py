# The voice line. It shows while the mic is on in Practice, and it is the real
# waveform: for every 16 ms of sound it goes through the highest and lowest point
# the air pressure reached, in the order it reached them. Nothing is averaged.
#
#   - Height is linear. Twice as loud is twice as tall. Only the last fifth of the
#     height eases off, so a shout nears the top instead of clipping flat.
#   - One scale for everything on screen, set from your own voice in the first
#     second or so of speech, then held, so a loud word stays a tall one.
#   - The newest sound is at the right edge and moves left. A pause is a still line.
#   - No target, no color change, no score.
#
# The app's copy is mobile/src/voice-line.ts and VoiceLineView.swift. Same numbers.
import math

MID, AMP, SPEED, BUCKET = 548, 82, 180, .016  # px, px, px per second, seconds per swing
DX = SPEED * BUCKET / 2
# A sample voice for the board, which can't hear: [start, length, height, attack] in seconds
SAMPLE = [
    [[.9, .06, .14, .02], [1.7, .3, .92, .03], [2.1, .14, .3, .05], [2.32, .3, .6, .05], [2.7, .26, .44, .07], [3.06, .14, .3, .05], [3.26, .42, .7, .06]],
    [[.8, .44, .62, .3], [1.3, .08, .2, .04], [1.44, .38, .95, .07], [1.9, .12, .24, .04], [2.08, .12, .26, .04], [2.26, .22, .5, .07], [2.52, .28, .3, .07]],
    [[.7, .06, .16, .02], [1.1, .32, .88, .03], [1.5, .18, .5, .05], [1.74, .16, .28, .05], [1.98, .16, .3, .05], [2.2, .16, .26, .05], [2.42, .42, .66, .1]],
    [[.8, .28, .46, .14], [1.14, .18, .34, .05], [1.4, .2, .28, .07], [1.68, .28, .5, .07], [2.02, .14, .24, .05], [2.22, .36, .98, .07], [2.62, .2, .32, .05], [3.3, .28, .42, .12], [3.66, .38, .6, .07], [4.1, .22, .32, .05]],
]


def loud(t, segs):
    v = 0
    for s, n, peak, rise in segs:
        u = t - s
        if 0 < u < n + .09:
            v = max(v, peak * min(1, u / rise) * (1 - .35 * max(0, u / n) ** 2 if u < n else .65 * (1 - (u - n) / .09)))
    return v * (.86 + .14 * math.sin(t * 61) * math.sin(t * 23))


def trace(t, segs):
    d, first = "", int((t - 400 / SPEED) / BUCKET * 2)
    for k in range(first, int(t / BUCKET * 2) + 1):
        at = k * BUCKET / 2
        y = MID + (.82 if k % 2 else -1) * AMP * loud(at, segs)
        d += f"{'L' if d else 'M'}{390 - (t - at) * SPEED:.1f} {y:.1f}"
    return d


def voice(t=3.7, segs=None, ref=""):
    """Still for a screen, or with `ref` the resting line that the prototype moves."""
    segs = [] if ref else SAMPLE[0] if segs is None else segs
    grad = '<linearGradient id="vl" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="390" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".34" stop-color="#fff"/><stop offset="1" stop-color="#fff"/></linearGradient>'
    ps = f'<path d="{trace(t, segs)}" fill="none" stroke="url(#vl)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>'
    return f'<svg {ref} class="enter" role="img" aria-label="Your voice" style="position:absolute;left:0;top:0;pointer-events:none" width="390" height="844" viewBox="0 0 390 844">{grad}{ps}</svg>'


# Runs while the line is on screen. On a page served from this computer it uses the
# real mic, keeps only each bucket's highest and lowest point, and saves nothing.
# Anywhere else it plays the sample.
JS = f"""voice = (el) => {{
  cancelAnimationFrame(this.raf); this.ear && this.ear(); this.ear = null;
  if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const path = el.querySelector('path'), sample = {SAMPLE}, B = {BUCKET}, KEEP = 900;
  const pts = new Float32Array(KEEP); let wrote = 0, shown = 0, usual = .05, floor = .0006, spoken = 0, gain = .42 / usual, real = false;
  const hear = (a, b) => {{
    pts[wrote % KEEP] = a; pts[(wrote + 1) % KEEP] = b; wrote += 2;
    const peak = Math.max(Math.abs(a), Math.abs(b));
    floor += (peak - floor) * (peak < floor ? .2 : .002);
    if (peak < Math.max(.0024, floor * 4)) return;
    const k = spoken < .4 ? .3 : spoken < 1.5 ? .05 : .0006;
    usual = Math.max(.0048, usual * Math.exp(peak > usual ? k * .7 : -k * .3)); spoken += B;
  }};
  const height = (v) => {{ const a = Math.abs(v), h = a <= .8 ? a : .8 + .2 * Math.tanh((a - .8) / .2); return v < 0 ? -h : h; }};
  if (['localhost', '127.0.0.1'].includes(location.hostname)) {{
    let on = true, close = () => {{}}; real = true;
    this.ear = () => {{ on = false; close(); }};
    navigator.mediaDevices.getUserMedia({{ audio: {{ echoCancellation: false, noiseSuppression: false, autoGainControl: false }} }}).then(async (s) => {{
      const ctx = new AudioContext(); close = () => {{ s.getTracks().forEach((t) => t.stop()); ctx.close(); }};
      const src = `registerProcessor('peaks', class extends AudioWorkletProcessor {{
        constructor() {{ super(); this.size = Math.round(sampleRate * ${{B}}); this.keep = Math.exp(-2 * Math.PI * 60 / sampleRate); this.n = 0; this.x = 0; this.y = 0; }}
        process([[ch]]) {{ if (!ch) return true; for (const x of ch) {{
          const y = this.keep * (this.y + x - this.x); this.x = x; this.y = y;
          if (!this.n || y < this.lo) {{ this.lo = y; this.li = this.n; }} if (!this.n || y > this.hi) {{ this.hi = y; this.ti = this.n; }}
          if (++this.n >= this.size) {{ this.n = 0; this.port.postMessage(this.li < this.ti ? [this.lo, this.hi] : [this.hi, this.lo]); }}
        }} return true; }} }});`;
      const url = URL.createObjectURL(new Blob([src], {{ type: 'text/javascript' }}));
      await ctx.audioWorklet.addModule(url); URL.revokeObjectURL(url);
      if (!on) return close();
      const node = new AudioWorkletNode(ctx, 'peaks', {{ numberOfOutputs: 0 }}); node.port.onmessage = (e) => hear(e.data[0], e.data[1]);
      ctx.createMediaStreamSource(s).connect(node);
    }}).catch(() => {{}});
  }}
  const sampled = (t) => {{
    let v = 0;
    for (const [s, n, peak, rise] of sample[this.state.i] || sample[0]) {{ const u = t - s; if (u > 0 && u < n + .09) v = Math.max(v, peak * Math.min(1, u / rise) * (u < n ? 1 - .35 * (u / n) ** 2 : .65 * (1 - (u - n) / .09))); }}
    return v * (.86 + .14 * Math.sin(t * 61) * Math.sin(t * 23));
  }};
  const start = performance.now(); let last = 0, made = 0, seen = -1, from = 0;
  const frame = (now) => {{
    const t = Math.max(0, (now - start) / 1000), dt = Math.min(.1, t - last), rate = 2 / B; last = t;
    if (this.state.i !== seen) {{ seen = this.state.i; from = t; }}
    if (!real) for (; made < t; made += B) {{ const v = sampled(Math.max(0, made - from) % 6.5) * .1; hear(v + .0003, -.82 * v - .0003); }}
    const off = wrote - .05 * rate - (shown += dt * rate);
    shown = Math.max(0, Math.min(wrote, Math.abs(off) > rate * .4 ? shown + off : shown + off * Math.min(1, dt * 4)));
    gain += (.42 / usual - gain) * Math.min(1, dt * 5);
    const top = Math.floor(shown); let d = '';
    for (let n = top, x = 390 - (shown - top) * {DX}; x > -{DX}; n--, x -= {DX}) d += (d ? 'L' : 'M') + x.toFixed(1) + ' ' + ({MID} - {AMP} * (n < 0 || n >= wrote || n < wrote - KEEP ? 0 : height(pts[n % KEEP] * gain))).toFixed(1);
    path.setAttribute('d', d);
    this.raf = requestAnimationFrame(frame);
  }};
  this.raf = requestAnimationFrame(frame);
}};
componentWillUnmount() {{ this.voice(null); }}"""
