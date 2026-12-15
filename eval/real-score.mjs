// Scores the detector on real recordings from the app's recorder. Put the
// shared file in eval/real/ (git ignores that folder) and run:
//
//     node eval/real-score.mjs
//
// Sound is measured again from each recording, so a change to acoustics.ts shows
// up here too. It prints what each kind of take was called, then the numbers
// the limits in server/targets.mjs and server/face.mjs are set from.
import fs from "node:fs";
import path from "node:path";
import { analyze } from "../mobile/src/engine/acoustics.ts";
import { samplesFrom } from "../mobile/src/engine/wav.ts";
import { alignWords, analyzeTurn } from "../server/analyze.mjs";
import { faceDuring, readFace } from "../server/face.mjs";
import { withSound } from "../server/targets.mjs";

const dir = path.join(import.meta.dirname, "real");
const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /\.jsonl?$/.test(f)) : [];
if (!files.length) {
  console.log("No recordings yet. Put onset-lab.jsonl in eval/real/.");
  process.exit(0);
}
const takes = files.flatMap((f) => fs.readFileSync(path.join(dir, f), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)));

const scored = takes.map((t) => {
  const acoustic = t.wav ? analyze(samplesFrom(new Uint8Array(Buffer.from(t.wav, "base64")))) : t.acoustic;
  const a = t.words?.length ? withSound(analyzeTurn({ text: t.text ?? "", words: alignWords(t.words, acoustic), recordingStart: 0 }), acoustic, { face: t.face ?? null }) : null;
  return { ...t, acoustic, a };
});

const kinds = [...new Set(scored.map((t) => t.kind))];
const share = (list, hit) => `${list.filter(hit).length} of ${list.length}`;
const has = (type) => (t) => [...(t.a?.events ?? []), ...(t.a?.targets?.errors ?? [])].some((e) => e.type === type);
console.log("\nWhat each kind of take was called");
console.table(
  Object.fromEntries(
    kinds.map((k) => {
      const list = scored.filter((t) => t.kind === k && t.a);
      return [k, { "hard onset": share(list, has("hard_onset")), "eased in": share(list, (t) => t.a.targets.onsets.gentle > 0), block: share(list, has("block")), "seen by camera": share(list, (t) => t.a.events.some((e) => e.seen)), "repeated sound": share(list, has("sound_repetition")), held: share(list, has("prolongation")) }];
    }),
  ),
);
const untranscribed = scored.filter((t) => !t.a).length;
if (untranscribed) console.log(`${untranscribed} takes have no words and aren't in the table.`);

const spread = (xs) => {
  const s = xs.filter((x) => typeof x === "number").sort((a, b) => a - b);
  return s.length ? [0.1, 0.5, 0.9].map((p) => s[Math.floor((s.length - 1) * p)]).join(" / ") : "none";
};
console.log("\nFirst start in each take, 10th / 50th / 90th percentile");
console.table(
  Object.fromEntries(
    kinds.map((k) => {
      const on = scored.filter((t) => t.kind === k).map((t) => t.acoustic?.phrases?.[0]?.onset).filter((o) => o?.kind === "voiced");
      return [k, { n: on.length, rise_ms: spread(on.map((o) => o.rise_ms)), early_db: spread(on.map((o) => o.early_db)), h2h1_db: spread(on.map((o) => o.h2h1_db)), h2h1_shift_db: spread(on.map((o) => o.h2h1_shift_db)) }];
    }),
  ),
);

console.log("\nThe face in each take's longest silence, 10th / 50th / 90th percentile");
console.table(
  Object.fromEntries(
    kinds.map((k) => {
      const seen = scored
        .filter((t) => t.kind === k && t.face?.rows?.length)
        .map((t) => {
          const first = t.acoustic?.phrases?.[0]?.start ?? 0;
          const gap = [{ start: 0, end: first }, ...(t.acoustic?.gaps ?? [])].sort((x, y) => y.end - y.start - (x.end - x.start))[0];
          return faceDuring(readFace(t.face), gap.start, gap.end)?.stats ?? null;
        })
        .filter(Boolean);
      return [k, { n: seen.length, motion: spread(seen.map((x) => x.motion)), pressed: spread(seen.map((x) => x.pressedPeak)), tense: spread(seen.map((x) => x.tensePeak)), "eyes shut": spread(seen.map((x) => x.eyesShare)) }];
    }),
  ),
);
