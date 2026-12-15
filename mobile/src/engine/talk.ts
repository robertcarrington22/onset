// A turn in Talk. The hard rule: no silence, timer, or voice-activity detector
// ever ends a turn. Only a tap does, and the only state change without a tap is
// the partner finishing its own reply.
import { useEffect, useMemo, useRef, useState } from "react";
import OnsetMic from "../../modules/onset-mic";
import { getState } from "@/store";
import type { Word } from "./analysis";
import { chat, type Message } from "./api";
import { hear, micReady } from "./listen";
import { createSentenceSplitter, createSpeaker } from "./voice";

export type Phase = "idle" | "listening" | "hearing" | "thinking" | "speaking";

export const OPENER = "Hey. What's going on today?";

const NOTHING_HEARD = "I didn't get any words from that one. Tap Talk to try again, or type it.";
const NOT_HEARD = "I couldn't turn that one into words. That's a limit of the software, not anything about how you spoke.";
const NO_REPLY = "I can't reach the service right now. Your words are still here.";

// A turn that is still open: said so far, but not yet answered for good.
type OpenTurn = { text: string; words: Word[]; base: number; asked: boolean };

// One reply in flight, kept in a ref so that the voice finishing, Skip, and
// "I wasn't finished" can each end it exactly once.
type Reply = { streamed: boolean; muted: boolean; over: boolean; finish: () => void };

// The small fixed gap keeps a join from reading as a pause.
function joinWords(before: Word[], after: Word[]): Word[] {
  const shift = before.length ? before[before.length - 1].end + 0.3 : 0;
  return [...before, ...after.map((w) => ({ ...w, start: w.start + shift, end: w.end + shift }))];
}

export function useTalk() {
  const speaker = useMemo(createSpeaker, []);
  const [phase, setPhase] = useState<Phase>("idle");
  const [turns, setTurns] = useState<Message[]>([{ role: "assistant", content: OPENER }]);
  const [held, setHeld] = useState(false); // listening again on a turn already under way
  const [askedAboutDone, setAskedAboutDone] = useState(false); // "tap Done again" shows once
  const [note, setNote] = useState<string | null>(null);

  const turnsRef = useRef(turns);
  const open = useRef<OpenTurn | null>(null);
  const stream = useRef<AbortController | null>(null);
  const reply = useRef<Reply | null>(null);
  const pending = useRef<Promise<void> | null>(null); // words still on their way
  const joinOnly = useRef(false); // they reopened the turn while it was transcribing

  const showTurns = (next: Message[]) => {
    turnsRef.current = next;
    setTurns(next);
  };

  useEffect(
    () => () => {
      stream.current?.abort();
      speaker.cancel();
      void OnsetMic.cancel();
    },
    [speaker],
  );

  const startListening = async (again = false) => {
    speaker.cancel();
    setNote(null);
    setHeld(again);
    setPhase("listening");
    try {
      if (!(await micReady())) throw new Error("mic off");
      await OnsetMic.start();
    } catch {
      setNote("The microphone is off for Onset. Turn it on in your phone's settings, or type this one.");
      setPhase("idle");
    }
  };

  // Sends the open turn. `final` means the person has said it is complete, so
  // the partner has to answer what is there. Otherwise it may hold its reply.
  const converse = async (final: boolean) => {
    const turn = open.current;
    if (!turn) return;
    setNote(null);
    setHeld(false);
    setPhase("thinking");

    const history: Message[] = [...turnsRef.current.slice(0, turn.base), { role: "user", content: turn.text }];
    const spoken = getState().voiceOn;

    const current: Reply = {
      streamed: false,
      muted: !spoken,
      over: false,
      finish() {
        if (current.over) return;
        current.over = true;
        open.current = null;
        setPhase("idle");
      },
    };
    reply.current = current;

    const splitter = createSentenceSplitter((line) => {
      if (!current.muted) speaker.push(line);
    });
    if (spoken) speaker.open(current.finish);

    const aborter = new AbortController();
    stream.current = aborter;
    let text = "";
    try {
      for await (const event of chat(history, final, aborter.signal)) {
        if (current.over) return;
        if (event.type === "wait") {
          // The sentence stopped partway. Nothing is shown and nothing is said.
          speaker.cancel();
          current.over = true;
          turn.asked = true;
          void startListening(true);
          return;
        }
        if (event.type === "error") throw new Error(event.error);
        if (event.type === "delta" && event.text) {
          text += event.text;
          showTurns([...history, { role: "assistant", content: text.trim() }]);
          setPhase((p) => (p === "thinking" && !current.muted ? "speaking" : p));
          splitter.push(event.text);
        }
      }
      if (current.over) return;
      if (!text) showTurns(history); // no reply is fine; the turn itself still happened
      splitter.flush();
      current.streamed = true;
      if (current.muted) current.finish();
      else speaker.close();
    } catch {
      if (aborter.signal.aborted) return;
      speaker.cancel();
      current.over = true;
      open.current = null;
      showTurns(history); // their words stay on screen even if the reply didn't come
      setNote(NO_REPLY);
      setPhase("idle");
    }
  };

  // What the person just said joins any turn still open.
  const take = (text: string, words: Word[], final: boolean) => {
    const content = text.trim();
    const turn = open.current;
    if (turn) {
      if (content) {
        turn.text = `${turn.text} ${content}`;
        turn.words = joinWords(turn.words, words);
      }
    } else if (content) {
      open.current = { text: content, words, base: turnsRef.current.length, asked: false };
    }
    if (joinOnly.current) {
      joinOnly.current = false;
      return;
    }
    if (!open.current) {
      setPhase("idle");
      setNote(NOTHING_HEARD);
      return;
    }
    // A second Done always ends the turn, even if nothing new was said.
    void converse(final || Boolean(turn?.asked));
  };

  const done = async () => {
    setPhase("hearing");
    if (held) setAskedAboutDone(true);
    await pending.current;
    const job = (async () => {
      try {
        const heard = await hear(false);
        take(heard?.text ?? "", heard?.words ?? [], false);
      } catch {
        joinOnly.current = false;
        setNote(NOT_HEARD);
        if (open.current) void converse(true);
        else setPhase("idle");
      }
    })();
    pending.current = job.finally(() => {
      pending.current = null;
    });
  };

  // Let this one go: the turn is thrown away, unsaid and unreviewed.
  const letGo = () => {
    void OnsetMic.cancel();
    open.current = null;
    setHeld(false);
    setPhase("idle");
  };

  // The reply vanishes from the screen and the history, and the next stretch of
  // speech joins the same turn.
  const notFinished = () => {
    if (phase === "hearing") {
      joinOnly.current = true;
      void startListening(true);
      return;
    }
    const turn = open.current;
    if (!turn) return;
    if (reply.current) reply.current.over = true;
    stream.current?.abort();
    speaker.cancel();
    showTurns(turnsRef.current.slice(0, turn.base));
    void startListening(true);
  };

  const skipVoice = () => {
    speaker.cancel();
    const current = reply.current;
    if (!current || current.over) {
      setPhase("idle");
      return;
    }
    current.muted = true;
    if (current.streamed) current.finish();
    else setPhase("thinking");
  };

  const send = (typed: string) => take(typed, [], true);

  // A clean page: nothing kept, nothing still talking.
  const reset = () => {
    if (reply.current) reply.current.over = true;
    stream.current?.abort();
    speaker.cancel();
    void OnsetMic.cancel();
    open.current = null;
    reply.current = null;
    pending.current = null;
    joinOnly.current = false;
    setHeld(false);
    setNote(null);
    setAskedAboutDone(false);
    showTurns([{ role: "assistant", content: OPENER }]);
    setPhase("idle");
  };

  return { phase, turns, held, askedAboutDone, note, start: () => startListening(), done, letGo, notFinished, skipVoice, send, reset };
}
