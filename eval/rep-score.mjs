import fs from "node:fs";
import { alignWords, analyzeTurn } from "../server/analyze.mjs";
import { withSound, LIMITS } from "../server/targets.mjs";
const data = JSON.parse(fs.readFileSync(import.meta.dirname + "/corpus-words.json", "utf8"));
const score = () => {
  const out = {};
  for (const name of ["fluent", "repeat"]) {
    let lines = 0, flagged = 0, events = 0, wordRep = 0, soundEvents = 0, confirmed = 0;
    const samples = [];
    for (const line of data[name]) {
      lines++;
      const a = withSound(analyzeTurn({ text: line.text, words: alignWords(line.words, line.acoustic), recordingStart: 0 }), line.acoustic, {});
      const reps = a.events.filter((e) => e.type === "sound_repetition" || e.type === "word_repetition");
      if (reps.length) flagged++;
      events += reps.length;
      for (const e of reps) {
        if (e.source === "sound") soundEvents++;
        else if (e.confirmedBySound) confirmed++;
        else wordRep++;
      }
      if (samples.length < 6) samples.push(line.text.slice(0, 60) + " :: " + reps.map((e) => `${e.type}/${e.word}/${e.times ?? ""}/${e.source ?? "words"}`).join(", "));
    }
    out[name] = { lines, flagged, events, soundEvents, wordRep, confirmed, samples };
  }
  return out;
};
const show = (label) => {
  const s = score();
  console.log(label, "fluent lines flagged", s.fluent.flagged, "of", s.fluent.lines, "(sound", s.fluent.soundEvents, "words", s.fluent.wordRep, ") | repeat flagged", s.repeat.flagged, "of", s.repeat.lines, "(sound", s.repeat.soundEvents, "words", s.repeat.wordRep, "both", s.repeat.confirmed, ")");
  return s;
};
const s = show(`minTimes${LIMITS.repetition.minTimes} extra${LIMITS.repetition.minExtra}`);
for (const [t, e] of [[3, 0.5], [3, 1.5], [3, 2], [4, 1], [4, 2], [2, 1], [2, 1.5]]) {
  LIMITS.repetition.minTimes = t;
  LIMITS.repetition.minExtra = e;
  show(`minTimes${t} extra${e}`);
}
console.log(s.repeat.samples.join("\n"));
console.log(s.fluent.samples.join("\n"));
