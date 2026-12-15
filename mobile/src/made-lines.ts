// Lines Claude wrote for the sounds someone chose, kept on the phone until
// they're said. Fetched ahead, when sounds or length change on the Practice
// tab, so a session never waits on the network. With no connection the bank
// covers it, so nothing here is ever required.
import { makeLines } from "@/engine/api";
import { keepGood } from "@/engine/shared/lines.mjs";
import { DEFAULT_LENGTH, type Length } from "@/lines";
import { getState, update, type State } from "@/store";

const KEYS = 12; // sets of sounds remembered at once
const USED = 60;

const keyOf = (sounds: string[], length: number) => `${length}|${[...sounds].sort().join(",")}`;

export const madeFor = (s: State, length: number = s.lineLength ?? DEFAULT_LENGTH): string[] =>
  s.focus?.length ? (s.madeLines?.[keyOf(s.focus, length)] ?? []) : [];

const pending = new Map<string, Promise<void>>();

// Enough written lines for a session and a few swaps. Safe to call often.
export function topUp(length?: Length): Promise<void> {
  const s = getState();
  if (!s.focus?.length) return Promise.resolve();
  const len = length ?? s.lineLength ?? DEFAULT_LENGTH;
  const sounds = [...s.focus];
  const key = keyOf(sounds, len);
  const have = s.madeLines?.[key] ?? [];
  const want = (s.sessionLines ?? 8) + 4;
  if (have.length >= want) return Promise.resolve();
  const already = pending.get(key);
  if (already) return already;
  const avoid = [...have, ...(s.madeUsed ?? []).slice(-30)];
  const job = makeLines({
    sounds,
    length: len,
    count: Math.min(16, want - have.length + 2),
    avoid,
    situations: (s.ladder ?? []).slice(0, 6).map((r) => r.title),
  })
    .then((lines) => {
      const good = keepGood(lines, { sounds, length: len, avoid }) as string[];
      if (!good.length) return;
      update((x) => {
        const kept = Object.entries({ ...x.madeLines, [key]: [...(x.madeLines?.[key] ?? []), ...good].slice(-40) });
        return { madeLines: Object.fromEntries(kept.slice(-KEYS)) };
      });
    })
    .catch(() => {})
    .finally(() => pending.delete(key));
  pending.set(key, job);
  return job;
}

// A written line, once said, leaves the cache and won't be written again soon.
export function markSaid(line: string) {
  update((x) => {
    const written = Object.values(x.madeLines ?? {}).some((ls) => ls.includes(line));
    if (!written) return {};
    return {
      madeLines: Object.fromEntries(Object.entries(x.madeLines).map(([k, ls]) => [k, ls.filter((l) => l !== line)])),
      madeUsed: [...(x.madeUsed ?? []), line].slice(-USED),
    };
  });
}
