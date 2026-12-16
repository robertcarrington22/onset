// One settled frame of the water (water.py) per screen, as SVG paths. Run by build.py.
import { createRequire } from "node:module";
const set = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
const nothing = () => {}, strokes = [];
set("window", { devicePixelRatio: 1, GRAIN: 3 });
set("matchMedia", () => ({ matches: false }));
set("document", { hidden: true, addEventListener: nothing, removeEventListener: nothing });
set("cancelAnimationFrame", nothing);
set("IntersectionObserver", class { observe() {} disconnect() {} });
const f = (n) => +n.toFixed(1);
set("Path2D", class { d = ""; at = ""; moveTo(x, y) { const p = f(x) + " " + f(y); if (p !== this.at) this.d += "M" + p; } quadraticCurveTo(a, b, x, y) { this.at = f(x) + " " + f(y); this.d += "Q" + f(a) + " " + f(b) + " " + this.at; } });
const g = new Proxy({ stroke(p) { if (p) strokes.push([g.strokeStyle, g.lineWidth, p.d]); } }, { get: (o, k) => (k in o ? o[k] : nothing) });
const C = createRequire(import.meta.url)("./flow.gen.cjs"), out = {};
const on = (...n) => Array.from({ length: 26 }, (_, k) => n.includes(k));
for (const name of ["today", "practice", "practice2", "bring", "them", "you", "ended", "after", "before", "run", "wins", "vox", "mind", "ask", "result", "little", "hub", "order"]) {
  const c = new C(), w = new c.Water({ width: 0, height: 0, getContext: () => g });
  w.set(name.replace("2", ""), on(...(name === "practice2" ? [0, 9] : [0])));
  for (let i = 0; i < 9 * 60; i++) w.step(1 / 60);
  strokes.length = 0; w.draw();
  out[name] = strokes.map(([s, lw, d]) => `<path stroke-opacity="${s.match(/([\d.]+)\)$/)[1]}" stroke-width="${lw}" d="${d}"/>`).join("");
}
console.log(JSON.stringify(out));
