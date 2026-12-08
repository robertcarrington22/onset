import fs from "node:fs";
import { judgeAcoustics, judgeOnset } from "../server/targets.mjs";
const dir = import.meta.dirname;
const all = JSON.parse(fs.readFileSync(dir + "/corpus-results.json", "utf8"));
// Two stand-in words: the second covers all time and doesn't follow a sentence end.
const words = [
  { index: 0, raw: "x", word: "x", start: -2, end: -1, sound: "x", cls: "other", phraseInitial: true },
  { index: 1, raw: "y", word: "y", start: -1, end: 1e6, sound: "y", cls: "other", phraseInitial: false },
];
const q = (xs, p) => { const s = xs.filter((v) => v !== null && v !== undefined).sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) * p)] : null; };
const row = (name, runs) => {
  const c = { n: runs.length, ok: 0, rep: 0, hold: 0, block: 0, hard: 0, gentle: 0, between: 0, pressed: 0, spike: 0, trail: 0, cut: 0, vbreak: 0, pitch: 0, phrases: 0 };
  for (const r of runs) {
    const j = judgeAcoustics(r, words, {});
    if (r.quality.ok) c.ok++;
    c.phrases += j.phrases;
    for (const e of j.events) {
      if (e.type === "sound_repetition") c.rep++;
      if (e.type === "prolongation") c.hold++;
      if (e.type === "block") c.block++;
    }
    c.hard += j.onsets.hard; c.gentle += j.onsets.gentle; c.between += j.onsets.between;
    for (const e of j.errors) {
      if (e.type === "pressed_contact") c.pressed++;
      if (e.type === "loudness_spike") c.spike++;
      if (e.type === "trail_off") c.trail++;
      if (e.type === "cut_off") c.cut++;
      if (e.type === "voicing_break") c.vbreak++;
      
    }
  }
  return { name, ...c };
};
console.table(Object.entries(all).map(([k, v]) => row(k, v)));
// Onset distributions for phrase-first onsets
for (const name of ["fluent", "gentle", "hard"]) {
  const os = all[name].filter((r) => r.vowel).map((r) => r.phrases[0]?.onset).filter((o) => o && o.kind === "voiced");
  const f = (k) => [q(os.map((o) => o[k]), .1), q(os.map((o) => o[k]), .5), q(os.map((o) => o[k]), .9)].join(" / ");
  console.log(name, "n", os.length, "rise", f("rise_ms"), "| early", f("early_db"), "| h2h1", f("h2h1_db"), "| shift", f("h2h1_shift_db"));
}
const fl = all.fluent;
const nuc = fl.flatMap((r) => r.phrases.map((p) => p.contour).filter((c) => c.nuclei >= 4));
console.log("fluent spikes top", q(nuc.flatMap((c) => c.spikes.map((s) => s.over_db)), .5), q(nuc.flatMap((c) => c.spikes.map((s) => s.over_db)), 1), "final drop p50/p90/max", q(nuc.map((c) => c.final_drop_db), .5), q(nuc.map((c) => c.final_drop_db), .9), q(nuc.map((c) => c.final_drop_db), 1));
console.log("fall_ms p10/50/90", ...[.1, .5, .9].map((p) => q(fl.flatMap((r) => r.phrases.map((x) => x.offset?.fall_ms)), p)));
console.log("repetitions sim", fl.flatMap((r) => r.repetitions.map((x) => `${x.times}x ${x.similarity}`)).slice(0, 12).join(", "));
console.log("detected rep sims", all.repeat.flatMap((r) => r.repetitions.map((x) => x.similarity)).sort().slice(0, 10).join(", "));
console.log("held", fl.flatMap((r) => r.held.map((h) => `${h.duration}${h.final ? "f" : ""}`)).slice(0, 12).join(", "));
