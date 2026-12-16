import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { lineId, pickLines } from "./bank/pick.mjs";
import { keepFresh, problem } from "./bank/rules.mjs";

const A = ["Pepper", "Peter", "Park", "Pen", "Pizza", "Pocket"], B = ["Seven", "Sunday", "Soup", "Sofa"];
const toy = { p: [A.map((w) => "o" + w), [], [], [], []], s: [B.map((w) => "w" + w), [], [], [], []] };
const ask = (more) => pickLines(toy, { sounds: ["p"], length: 0, count: 3, ...more });

test("nothing repeats until everything has been said", () => {
  const said = {}, heard = [];
  for (let day = 0; day < 2; day++) for (const l of ask({ said, seed: day }).lines) { heard.push(l); said[lineId(l)] = heard.length; }
  assert.deepEqual([...heard].sort(), [...A].sort());
  assert.equal(ask({ said }).left, 0);
  assert.deepEqual(ask({ said, seed: 9 }).lines, heard.slice(0, 3));  // then the oldest comes back first
});

test("the same day gives the same lines, another day gives others", () => {
  assert.deepEqual(ask({ seed: 4 }), ask({ seed: 4 }));
  assert.ok([1, 2, 3, 4, 5].some((seed) => ask({ seed }).lines.join() !== ask({ seed: 0 }).lines.join()));
});

test("chosen sounds take turns, and place narrows it", () => {
  const { lines } = pickLines(toy, { sounds: ["p", "s"], length: 0, count: 4 });
  assert.equal(lines.filter((l) => A.includes(l)).length, 2);
  assert.ok(pickLines(toy, { sounds: ["p", "s"], length: 0, count: 9, place: "w" }).lines.every((l) => B.includes(l)));
});

test("when a sound runs out, lines from other sounds that carry it come before old ones", () => {
  const bank = { p: [[], [], ["oPass the pepper please"], [], []], s: [[], [], ["wSend Pam the plans", "wSee you on Sunday"], [], []] };
  const said = { [lineId("Pass the pepper please")]: 1 };
  assert.deepEqual(pickLines(bank, { sounds: ["p"], length: 2, count: 2, said }).lines, ["Send Pam the plans", "Pass the pepper please"]);
});

test("history survives punctuation, case and a reordered bank", () => {
  assert.equal(lineId("It’s ready?"), lineId("it's ready"));
  const said = { [lineId("Pen")]: 1 };
  const turned = { ...toy, p: [[...toy.p[0]].reverse(), [], [], [], []] };
  assert.ok(!pickLines(turned, { sounds: ["p"], length: 0, count: 5, said }).lines.includes("Pen"));
});

test("near copies and words said with another sound are refused", () => {
  const row = (text) => ({ sound: "p", length: 2, text });
  assert.equal(keepFresh([row("Please pass the big pepper mill"), row("Please pass the pepper mill"), row("Put the plates away")]).kept.length, 2);
  assert.ok(problem("Once", "o", 0, "out") && problem("Chef", "ch", 0, "order") && problem("Giant", "g", 0, "out"));
  assert.equal(problem("Uncle Tony fixed the porch", "u", 2, "home"), "copy");  // a thin line still can't use a banned word
  assert.ok(problem("Um, two coffees", "u", 1, "order"));
});

const file = new URL("./bank/bank.json", import.meta.url);
test("the shipped bank follows every rule and lasts", { skip: !fs.existsSync(file) }, () => {
  const bank = JSON.parse(fs.readFileSync(file, "utf-8")), places = { o: "order", p: "phone", m: "meet", w: "work", s: "shop", h: "help", d: "doctor", x: "home", u: "out" };
  const ids = new Set();
  for (const [sound, lengths] of Object.entries(bank)) lengths.forEach((lines, length) => lines.forEach((l) => {
    assert.equal(problem(l.slice(1), sound, length, places[l[0]]), "", l);
    const id = lineId(l.slice(1));
    assert.ok(!ids.has(id), `twice: ${l}`);
    ids.add(id);
  }));
  // One sound, eight short sentences a day: how long before anything comes back.
  for (const sound of Object.keys(bank)) assert.ok(bank[sound][2].length >= 120, `${sound}: ${bank[sound][2].length}`);
});
