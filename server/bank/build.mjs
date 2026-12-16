// raw/*.tsv in, the bank the app ships out. Run after the raw files change:
//   node server/bank/build.mjs
import fs from "node:fs";
import { keepFresh, parse, PLACES, problem, SOUNDS } from "./rules.mjs";

export const LETTER = Object.fromEntries(PLACES.map((p, n) => [p, "opmwshdxu"[n]]));

export function buildBank() {
  const rows = [];
  let rejected = 0;
  for (const sound of SOUNDS) {
    const file = new URL(`./raw/${sound}.tsv`, import.meta.url);
    if (!fs.existsSync(file)) continue;
    for (const row of parse(fs.readFileSync(file, "utf-8"), sound)) problem(row.text, sound, row.length, row.place) ? rejected++ : rows.push(row);
  }
  const { kept, dropped } = keepFresh(rows);  // across every sound this time
  const bank = Object.fromEntries(SOUNDS.map((s) => [s, [[], [], [], [], []]]));
  for (const r of kept) bank[r.sound][r.length].push(LETTER[r.place] + r.text);
  return { bank, kept, rejected: rejected + dropped.length };
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("bank/build.mjs")) {
  const { bank, kept, rejected } = buildBank();
  const body = JSON.stringify(bank);
  fs.writeFileSync(new URL("./bank.json", import.meta.url), body, "utf-8");
  console.log(`${kept.length} lines, ${rejected} left out, ${(Buffer.byteLength(body) / 1024).toFixed(0)} KB`);
  for (const s of SOUNDS) console.log(`  ${s.padEnd(3)}${bank[s].map((l) => String(l.length).padStart(5)).join("")}`);
}
