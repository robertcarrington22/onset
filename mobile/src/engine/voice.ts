// The partner's voice. A reply arrives a sentence at a time while it is still
// being written. Each sentence is fetched as soon as it exists, and they play in
// order, so the first one starts long before the last one is known.
import OnsetMic from "../../modules/onset-mic";
import { getState } from "@/store";
import { removeFile, saveVoice, speak } from "./api";

// Whole sentences out of a stream of text. A very short fragment such as "Oh."
// rides along with the next sentence, because a voice model renders a lone
// syllable badly.
const SHORTEST_LINE = 12;

export function createSentenceSplitter(emit: (sentence: string) => void) {
  let buffer = "";
  return {
    push(delta: string) {
      buffer += delta;
      for (;;) {
        let cut = -1;
        for (const m of buffer.matchAll(/[.!?…]+["')\]]*\s+/g)) {
          const end = (m.index ?? 0) + m[0].length;
          if (end >= SHORTEST_LINE) {
            cut = end;
            break;
          }
        }
        if (cut < 0) return;
        emit(buffer.slice(0, cut).trim());
        buffer = buffer.slice(cut);
      }
    },
    flush() {
      const rest = buffer.trim();
      buffer = "";
      if (rest) emit(rest);
    },
  };
}

export type Speaker = {
  open(onDone: () => void): void;
  push(sentence: string): void;
  close(): void;
  cancel(): void;
};

export function createSpeaker(as?: () => string): Speaker {
  let run = 0; // bumps on cancel, so anything still in flight knows it is stale
  let queue: Promise<void> = Promise.resolve();
  let aborter = new AbortController();
  let onDone: (() => void) | null = null;

  return {
    open(done) {
      run += 1;
      aborter = new AbortController();
      queue = Promise.resolve();
      onDone = done;
    },
    push(sentence) {
      const mine = run;
      const voice = as?.() ?? getState().voice;
      // A sentence that can't be voiced is still on screen, so it is skipped.
      const audio = speak(sentence, voice, aborter.signal).then(saveVoice).catch(() => null);
      queue = queue.then(async () => {
        const uri = await audio;
        if (!uri) return;
        if (mine === run) await OnsetMic.play(uri).catch(() => false);
        removeFile(uri);
      });
    },
    close() {
      const mine = run;
      queue = queue.then(() => {
        if (mine !== run) return;
        const done = onDone;
        onDone = null;
        done?.();
      });
    },
    cancel() {
      run += 1;
      onDone = null;
      aborter.abort();
      void OnsetMic.stopPlaying();
    },
  };
}

export function speakAll(speaker: Speaker, text: string, onDone: () => void) {
  speaker.open(onDone);
  const splitter = createSentenceSplitter((line) => speaker.push(line));
  splitter.push(`${text} `);
  splitter.flush();
  speaker.close();
}
