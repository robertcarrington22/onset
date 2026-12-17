// The browser stand-in for listening. It has no microphone, so each line comes
// back with the sample words and one of a few made-up measurements in turn: an
// eased start, a hard one, a sound that repeated, and nothing to point out.
// `localStorage.offline = 1` shows what a dropped connection does.
import type { Word } from "./analysis";
import { removeFile, transcribe } from "./api";

export type Heard = { text: string; words: Word[]; acoustic: unknown; shape: number[]; seconds: number };

export const micReady = async () => !globalThis.localStorage?.getItem("nomic");
export const stopMic = async (): Promise<string | null> => "sample://turn";
export const drop = (uri: string | null | undefined) => {
  if (uri) removeFile(uri);
};

const onset = (gentle: boolean) => ({ t: 0.5, kind: "voiced", rise_ms: gentle ? 140 : 12, early_db: gentle ? 14 : 1, by_100ms_db: 0, h2h1_db: gentle ? -8 : 6, h2h1_shift_db: gentle ? 9 : 0, contact_db: null, periodicity: 0.9 });
const phrase = (gentle: boolean) => ({ start: 0.5, end: 5.1, voiced_share: 0.8, onset: onset(gentle), offset: { t: 5.1, fall_ms: 200 }, contour: { nuclei: 3, range_db: 4, spikes: [], final_drop_db: 1, final_fade_db: 1, syllable_ms: 260 }, breaks: [], pitch_breaks: [], restarts: [] });
const repeat = [{ start: 3.0, end: 3.4, times: 5, unit_ms: 120, similarity: 0.9 }];

let turn = 0;
export async function understand(_uri: string, measure: boolean): Promise<Heard> {
  const { text, words } = await transcribe(new Uint8Array(0));
  const kind = turn++ % 4;
  const acoustic = { quality: { ok: true, reason: null, snr_db: 40, clipped: 0, speech_s: 4 }, phrases: [phrase(kind !== 1)], gaps: [], repetitions: kind === 2 ? repeat : [], held: [] };
  // A made-up voice: one bump for each word, a different one each time.
  const shape = Array.from({ length: 174 }, (_, i) => {
    const t = (i / 174) * 5.6;
    const w = words.find((x) => t >= x.start && t <= x.end);
    return w ? Math.sin((Math.PI * (t - w.start)) / (w.end - w.start)) * (0.35 + ((w.text.length * 7 + kind * 3) % 10) / 15) : 0.02;
  });
  return { text, words, acoustic: measure ? acoustic : null, shape, seconds: 5.6 };
}
