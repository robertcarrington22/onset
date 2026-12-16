// node server/bank/check.mjs p b      what's short and what was rejected, per sound
// node server/bank/check.mjs --clean p   also rewrites raw/p.tsv without the rejects
import fs from "node:fs";
import { keepFresh, parse, problem, target } from "./rules.mjs";
const args = process.argv.slice(2), clean = args.includes("--clean");
for (const sound of args.filter((a) => a !== "--clean")) {
  const file = new URL(`./raw/${sound}.tsv`, import.meta.url);
  if (!fs.existsSync(file)) { console.log(`${sound}: no file yet`); continue; }
  const bad = [], good = [];
  for (const row of parse(fs.readFileSync(file, "utf-8"), sound)) {
    const why = problem(row.text, sound, row.length, row.place);
    (why ? bad : good).push({ ...row, why });
  }
  const { kept, dropped } = keepFresh(good), all = [...bad, ...dropped], want = target(sound);
  const have = want.map((_, n) => kept.filter((r) => r.length === n).length);
  console.log(`\n${sound}: ${kept.length} good, ${all.length} rejected`);
  console.log("  length  " + want.map((w, n) => `${n}: ${have[n]}/${w}${have[n] < w ? ` SHORT ${w - have[n]}` : " ok"}`).join("   "));
  const by = {}; for (const r of all) (by[r.why.startsWith("nearly") ? "near copy" : r.why] ??= []).push(r);
  for (const [why, rs] of Object.entries(by)) console.log(`  ${why} (${rs.length}): ${rs.slice(0, 6).map((r) => `[${r.length}] ${r.text}${r.why.startsWith("nearly") ? " <> " + r.why.slice(19) : ""}`).join(" | ").slice(0, 900)}`);
  if (clean && all.length) { fs.writeFileSync(file, kept.map((r) => `${r.length}\t${r.place}\t${r.text}`).join("\n") + "\n", "utf-8"); console.log("  cleaned"); }
}
