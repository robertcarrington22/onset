// Planned words against spoken words, the one mechanical signal for a swap. It
// only ever produces a question, because Whisper rewrites stuttered speech and
// a mismatch may be the software's.
import type { Word } from "./analysis";

export type Swap = { planned: string; said: string };

const plain = (w: string) => w.toLowerCase().replace(/[^a-z']/g, "");

export function swaps(line: string, words: Word[]): Swap[] {
  const planned = line.split(/\s+/).map(plain).filter(Boolean);
  const said = words.map((w) => plain(w.text)).filter(Boolean);

  // Longest common subsequence, then read the gaps between the matches.
  const n = planned.length;
  const m = said.length;
  const best = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      best[i][j] = planned[i] === said[j] ? best[i + 1][j + 1] + 1 : Math.max(best[i + 1][j], best[i][j + 1]);
    }
  }

  const out: Swap[] = [];
  let i = 0;
  let j = 0;
  let missing: string[] = [];
  let extra: string[] = [];
  const settle = () => {
    // Same count on both sides reads as a replacement. Repeats and dropped words don't.
    if (missing.length && missing.length === extra.length) {
      out.push({ planned: missing.join(" "), said: extra.join(" ") });
    }
    missing = [];
    extra = [];
  };
  while (i < n || j < m) {
    if (i < n && j < m && planned[i] === said[j]) {
      settle();
      i += 1;
      j += 1;
    } else if (j >= m || (i < n && best[i + 1][j] >= best[i][j + 1])) {
      missing.push(planned[i]);
      i += 1;
    } else {
      extra.push(said[j]);
      j += 1;
    }
  }
  settle();
  return out;
}
