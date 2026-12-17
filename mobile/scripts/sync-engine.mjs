// EAS uploads only mobile/, so the shared engine is copied in. server/ stays the
// one place to edit it. Run with `npm run sync`.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const from = path.join(here, "..", "..", "server");
const to = path.join(here, "..", "src", "engine", "shared");

fs.mkdirSync(to, { recursive: true });
for (const name of ["analyze.mjs", "targets.mjs", "profile.mjs", "copy-rules.mjs", "reply.mjs", "face.mjs", "lines.mjs", "advice.mjs", "scenes.mjs", "checkin.mjs", "wins.mjs"]) {
  const body = fs.readFileSync(path.join(from, name), "utf-8");
  fs.writeFileSync(
    path.join(to, name),
    `// Copied from server/${name} by scripts/sync-engine.mjs. Edit it there.\n${body}`,
    "utf-8",
  );
}
// The practice bank, and what picks from it.
const pick = fs.readFileSync(path.join(from, "bank", "pick.mjs"), "utf-8").replace('"../analyze.mjs"', '"./analyze.mjs"');
fs.writeFileSync(path.join(to, "pick.mjs"), `// Copied from server/bank/pick.mjs by scripts/sync-engine.mjs. Edit it there.\n${pick}`, "utf-8");
fs.copyFileSync(path.join(from, "bank", "bank.json"), path.join(to, "bank.json"));
console.log("synced");
