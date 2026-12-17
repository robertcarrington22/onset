// Copied from server/bank/pick.mjs by scripts/sync-engine.mjs. Edit it there.
// Choosing what to practice, so nobody reads the same line twice.
//
//   1. Lines never said come first, always. When the ones that open on a chosen sound run
//      out, unsaid lines from other sounds with at least two chosen-sound words follow.
//      Only then does an old one come back, and the oldest goes first.
//      Words someone chose to go back to are handled elsewhere; that is their choice.
//   2. Chosen sounds take turns, so picking p and s gives both.
//   3. A session doesn't open two lines with the same word while there's another option.
//   4. The order is different for each person and each day, but settled: leaving the
//      screen and coming back shows the same lines.
//
// A line is remembered by a number made from its words, so the bank can grow, shrink
// or be reordered in an update without anyone's history going wrong.
import { initialSound } from "./analyze.mjs";

const plain = (text) => text.toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9]+/g, " ").trim();

export function lineId(text) {
  let h = 2166136261;
  for (const ch of plain(text)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

const mixed = (id, seed) => {
  let h = Math.imul(id ^ seed, 2654435761);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  return (h ^ (h >>> 13)) >>> 0;
};
const first = (text) => plain(text).split(" ")[0];

/**
 * @param {Record<string, string[][]>} bank  sound, then length, then lines; each line starts with its place letter
 * @param {{ sounds: string[], length: number, count: number, said?: Record<string, number>, place?: string, seed?: number }} want
 *   `said` maps a line's id to when it was last said; any number that grows with time.
 * @returns {{ lines: string[], left: number }}  `left` is how many unsaid lines open on a chosen sound, before this pick.
 *   Only sounds that were needed are counted, so it's exact when it's under `count` and at least `count` otherwise.
 */
export function pickLines(bank, { sounds, length, count, said = {}, place = "", seed = 0 }) {
  const chosen = new Set(sounds);
  // Built when a turn reaches it: picking eight lines from all 26 sounds reads eight of them.
  const built = new Map();
  const pool = (i) => {
    if (!built.has(i)) built.set(i, fill(sounds[i]));
    return built.get(i);
  };
  const fill = (sound) => {
    const all = (bank[sound]?.[length] ?? []).filter((l) => !place || l[0] === place).map((l) => ({ text: l.slice(1), id: lineId(l.slice(1)) }));
    const fresh = all.filter((l) => said[l.id] === undefined);
    for (const l of fresh) l.turn = mixed(l.id, seed);
    fresh.sort((a, b) => a.turn - b.turn);
    // Among the next few, lines that carry more of the chosen sounds go first.
    if (sounds.length > 1) {
      const hits = (l) => l.text.split(/\s+/).filter((w) => chosen.has(initialSound(w).sound)).length;
      const front = fresh.splice(0, count * 2).sort((a, b) => hits(b) - hits(a));
      fresh.unshift(...front);
    }
    return { start: fresh.length, fresh, old: all.filter((l) => said[l.id] !== undefined).sort((a, b) => said[a.id] - said[b.id]) };
  };
  const out = [], words = new Set();

  const take = (kind) => {
    let stuck = 0, turn = seed % Math.max(1, sounds.length);
    while (out.length < count && stuck < sounds.length) {
      const list = pool(turn++ % sounds.length)[kind];
      if (!list.length) { stuck++; continue; }
      stuck = 0;
      const at = Math.max(0, list.slice(0, 40).findIndex((l) => !words.has(first(l.text))));
      const [line] = list.splice(at, 1);
      words.add(first(line.text));
      out.push(line.text);
    }
  };
  take("fresh");
  const left = [...built.values()].reduce((n, p) => n + p.start, 0);
  if (out.length < count && length > 0) {
    // Said lines stay out, and so do ones that open on a chosen sound: those are the pools.
    const near = [];
    for (const [sound, lengths] of Object.entries(bank)) {
      if (chosen.has(sound)) continue;
      for (const l of lengths[length] ?? []) {
        if (place && l[0] !== place) continue;
        const text = l.slice(1), id = lineId(text);
        if (said[id] !== undefined) continue;
        if (text.split(/\s+/).filter((w) => chosen.has(initialSound(w).sound)).length >= Math.min(2, length)) near.push({ text, id });
      }
    }
    near.sort((a, b) => mixed(a.id, seed) - mixed(b.id, seed));
    out.push(...near.slice(0, count - out.length).map((l) => l.text));
  }
  take("old");
  return { lines: out, left };
}
