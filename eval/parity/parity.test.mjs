// Holds mobile/src/engine/acoustics.ts to server/acoustics.py. Run make_cases.py
// first, then, from the project root:
//
//     node --test eval/parity/parity.test.mjs
//
// Every numeric field, null, list length, string and boolean in analyze()'s result
// is compared, along with the frame-level arrays behind it. The worst difference
// for each field prints at the end.
//
// TOLERANCE is the allowance on analyze()'s output. Every output is rounded to at
// most 4 decimals, so a real disagreement is at least 0.0001. 1e-9 only forgives
// the last bits of an unrounded value, and in practice means the two are equal.
// -0 and 0 count as equal: a true zero picks up either sign from rounding noise,
// and JSON.stringify prints both as 0. How often that happened is printed.
//
// The frame-level arrays are not rounded, so they show the real gap. FFTs, BLAS
// and each platform's libm can't match bit for bit, so INSIDE allows for that.

import { after, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import * as engine from "../../mobile/src/engine/acoustics.ts";

const { analyze, autocorrelationOf, findUnits, gate, hanning, levelDb, median, melFilters, melFrames, normalized, percentile, pitchTrack, pyRound, pyRoundInt, rfftPowerOf } = engine;

const TOLERANCE = 1e-9;
const INSIDE = { db: 1e-9, floor_top: 1e-9, f0: 1e-6, nccf: 1e-9, mel: 1e-9, unit_db: 1e-9 };
const TABLES = { hanning: 1e-15, mel_filters: 1e-12, rfft_power: 1e-11, autocorrelation: 1e-12 };

const dir = path.join(import.meta.dirname, "cases");
const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".json") && !f.startsWith("_")).sort() : [];

const read = (file) => JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));

const raw = (text) => {
  const b = Buffer.from(text, "base64");
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
};
const f4 = (text) => new Float32Array(raw(text));
const f8 = (text) => new Float64Array(raw(text));
const u1 = (text) => new Uint8Array(raw(text));

const worst = new Map();
const count = { numbers: 0, nulls: 0, strings: 0, booleans: 0, lists: 0, objects: 0, signedZeros: 0 };

function note(field, diff, where) {
  const seen = worst.get(field) ?? { diff: 0, where: "", checked: 0 };
  seen.checked += 1;
  if (diff > seen.diff) {
    seen.diff = diff;
    seen.where = where;
  }
  worst.set(field, seen);
}

// The shape and values of one result. Returns every mismatch, not just the first.
function compare(want, got, field, name, problems) {
  const at = `${name}: ${field || "(root)"}`;
  if (want === null || got === null) {
    if (want !== got) problems.push(`${at}: want ${JSON.stringify(want)}, got ${JSON.stringify(got)}`);
    else count.nulls += 1;
    return;
  }
  if (typeof want !== typeof got || Array.isArray(want) !== Array.isArray(got)) {
    problems.push(`${at}: want ${typeof want}, got ${typeof got}`);
    return;
  }
  if (typeof want === "number") {
    count.numbers += 1;
    const diff = Math.abs(want - got);
    note(field, diff, name);
    if (!(diff <= TOLERANCE)) problems.push(`${at}: want ${want}, got ${got}`);
    if (diff === 0 && !Object.is(want, got)) count.signedZeros += 1;
    return;
  }
  if (typeof want === "string" || typeof want === "boolean") {
    count[typeof want === "string" ? "strings" : "booleans"] += 1;
    if (want !== got) problems.push(`${at}: want ${want}, got ${got}`);
    return;
  }
  if (Array.isArray(want)) {
    count.lists += 1;
    if (want.length !== got.length) {
      problems.push(`${at}: want ${want.length} items, got ${got.length}`);
      return;
    }
    want.forEach((item, i) => compare(item, got[i], `${field}[]`, `${name}[${i}]`, problems));
    return;
  }
  count.objects += 1;
  assert.deepEqual(Object.keys(got), Object.keys(want), `${at}: keys`);
  for (const key of Object.keys(want)) compare(want[key], got[key], field ? `${field}.${key}` : key, name, problems);
}

function compareArray(field, want, got, tolerance, name, problems) {
  if (want.length !== got.length) {
    problems.push(`${name}: ${field}: want ${want.length} values, got ${got.length}`);
    return;
  }
  let largest = 0;
  let index = 0;
  for (let i = 0; i < want.length; i++) {
    const diff = Math.abs(want[i] - got[i]);
    if (diff > largest || diff !== diff) {
      largest = diff;
      index = i;
    }
  }
  note(`inside.${field}`, largest, `${name}@${index}`);
  if (!(largest <= tolerance)) problems.push(`${name}: ${field}[${index}]: want ${want[index]}, got ${got[index]}, tolerance ${tolerance}`);
}

function compareInside(want, samples, name, problems) {
  const x = new Float64Array(samples);
  const db = levelDb(x);
  compareArray("db", f8(want.db), db, INSIDE.db, name, problems);
  const { floor, top, mask } = gate(db);
  compareArray("floor_top", [want.floor, want.top], [floor, top], INSIDE.floor_top, name, problems);
  const speech = u1(want.speech);
  assert.deepEqual([...mask], [...speech], `${name}: speech mask`);
  if (!want.f0) return;
  const { f0, nccf } = pitchTrack(x, speech);
  const wantF0 = f8(want.f0);
  compareArray("f0", wantF0, f0, INSIDE.f0, name, problems);
  compareArray("nccf", f8(want.nccf), nccf, INSIDE.nccf, name, problems);
  for (let i = 0; i < f0.length; i++) assert.equal(f0[i] > 0, wantF0[i] > 0, `${name}: voicing at frame ${i}`);
  if (want.mel) compareArray("mel", f8(want.mel), normalized(melFrames(x), speech), INSIDE.mel, name, problems);
  const units = findUnits(db, speech);
  assert.equal(units.length, want.units.length, `${name}: units`);
  units.forEach((u, i) => {
    const w = want.units[i];
    assert.deepEqual([u.peak, u.start, u.end], [w.peak, w.start, w.end], `${name}: unit ${i}`);
    compareArray("unit_db", [w.db], [u.db], INSIDE.unit_db, name, problems);
  });
}

test("there are cases to compare", () => {
  assert.ok(files.length > 0, "run python eval/parity/make_cases.py first");
});

for (const file of files) {
  test(file.slice(0, -5), () => {
    const c = read(file);
    const samples = f4(c.samples);
    const problems = [];
    compare(c.expected, analyze(samples), "", c.name, problems);
    if (c.inside) compareInside(c.inside, samples, c.name, problems);
    assert.deepEqual(problems, []);
  });
}

const tables = files.length ? read("_tables.json") : null;

test("every constant in acoustics.py", { skip: !tables }, () => {
  for (const [name, value] of Object.entries(tables.constants)) assert.equal(engine[name], value, name);
});

test("round(x, n) on ties, near ties and ordinary values", { skip: !tables }, () => {
  for (const [x, digits, want] of tables.round) assert.ok(Object.is(pyRound(x, digits), want), `round(${x}, ${digits}): want ${want}, got ${pyRound(x, digits)}`);
  note("table.round(x, n)", 0, `${tables.round.length} values`);
});

test("round(x) on ties, near ties and ordinary values", { skip: !tables }, () => {
  for (const [x, want] of tables.round_int) assert.ok(Object.is(pyRoundInt(x), want), `round(${x}): want ${want}, got ${pyRoundInt(x)}`);
  note("table.round(x)", 0, `${tables.round_int.length} values`);
});

test("np.percentile matches to the bit", { skip: !tables }, () => {
  for (const t of tables.percentile) {
    const values = f8(t.values);
    assert.equal(percentile(values, 5), t.p5, `p5 of ${values.length}`);
    assert.equal(percentile(values, 95), t.p95, `p95 of ${values.length}`);
  }
  note("table.percentile", 0, `${tables.percentile.length} sizes`);
});

test("np.median matches to the bit", { skip: !tables }, () => {
  for (const t of tables.median) assert.equal(median(f8(t.values)), t.median);
  note("table.median", 0, `${tables.median.length} sizes`);
});

test("np.hanning", { skip: !tables }, () => {
  const problems = [];
  for (const [m, text] of Object.entries(tables.hanning)) compareArray("table.hanning", f8(text), hanning(Number(m)), TABLES.hanning, m, problems);
  assert.deepEqual(problems, []);
});

test("mel_filters", { skip: !tables }, () => {
  const want = f8(tables.mel_filters);
  const got = new Float64Array(want.length);
  melFilters().forEach((row, i) => got.set(row, i * row.length));
  const problems = [];
  compareArray("table.mel_filters", want, got, TABLES.mel_filters, "filters", problems);
  assert.deepEqual(problems, []);
});

test("rfft power against numpy, at each transform length used", { skip: !tables }, () => {
  const problems = [];
  for (const t of tables.rfft_power) {
    compareArray("table.rfft_power", f8(t.power), rfftPowerOf(f8(t.values), t.nfft), TABLES.rfft_power, `${f8(t.values).length} in ${t.nfft}`, problems);
  }
  assert.deepEqual(problems, []);
});

test("autocorrelation at 1024 equals numpy's at 1280", { skip: !tables }, () => {
  const problems = [];
  for (const t of tables.autocorrelation) {
    const want = f8(t.ac);
    compareArray("table.autocorrelation", want, autocorrelationOf(f8(t.values), want.length), TABLES.autocorrelation, t.shape, problems);
  }
  assert.deepEqual(problems, []);
});

test("analyze uses nothing outside the language", () => {
  const source = fs.readFileSync(new URL("../../mobile/src/engine/acoustics.ts", import.meta.url), "utf8");
  assert.doesNotMatch(source, /^\s*import\s/m);
  assert.doesNotMatch(source, /\b(require|process|Buffer|window\.|document\.|performance\.|console\.|Intl\.)/);
});

// Times the 60 second cases. The first call is cold, the way the phone would meet it.
for (const name of ["speech_60s", "speech_60s_no_pauses"]) {
  test(`time for ${name}`, { skip: !tables }, () => {
    const c = read(`${name}.json`);
    const samples = f4(c.samples);
    const times = [];
    for (let i = 0; i < 6; i++) {
      const start = performance.now();
      analyze(samples);
      times.push(performance.now() - start);
    }
    const sorted = [...times].sort((a, b) => a - b);
    timings.push(`${name}: ${c.seconds} s of audio, first ${times[0].toFixed(0)} ms, best ${sorted[0].toFixed(0)} ms, median ${sorted[3].toFixed(0)} ms, speech ${c.expected.quality.speech_s} s`);
    assert.ok(sorted[3] < 2000, `took ${sorted[3]} ms`);
  });
}

const timings = [];

after(() => {
  if (!worst.size) return;
  const rows = [...worst.entries()].sort(([a], [b]) => a.localeCompare(b));
  const width = Math.max(...rows.map(([field]) => field.length));
  const lines = ["", `output tolerance ${TOLERANCE}`, "field".padEnd(width) + "  compared  worst diff  where"];
  for (const [field, r] of rows) lines.push(`${field.padEnd(width)}  ${String(r.checked).padStart(8)}  ${(r.diff === 0 ? "0" : r.diff.toExponential(2)).padStart(10)}  ${r.diff ? r.where : ""}`);
  lines.push("", `compared: ${count.numbers} numbers, ${count.nulls} nulls, ${count.strings} strings, ${count.booleans} booleans, ${count.lists} lists, ${count.objects} objects`);
  lines.push(`-0 against 0: ${count.signedZeros}`);
  lines.push(...timings);
  console.log(lines.join("\n"));
});
