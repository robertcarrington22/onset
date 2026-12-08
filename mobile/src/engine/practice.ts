// A turn in Practice: say it, hear what it heard, go again. There is no
// conversational reply, and Done ends the turn.
import { useEffect, useMemo, useRef, useState } from "react";
import OnsetMic from "../../modules/onset-mic";
import { getState, update } from "@/store";
import { addTurn, logTurn, shows } from "@/tracking";
import { judge, learnFace, learnFrom, type Analysis } from "./analysis";
import { cancelFace, faceWanted, startFace, stopFace } from "./face";
import { hear, micReady } from "./listen";
import { swaps, type Swap } from "./script";
import { createSpeaker, speakAll } from "./voice";

export type PracticePhase = "ready" | "listening" | "thinking" | "heard" | "nowords" | "offline" | "nomic";

export type Result = { line: string | null; text: string; analysis: Analysis | null; swaps: Swap[]; stretching: boolean };

export function usePractice() {
  const speaker = useMemo(createSpeaker, []);
  const [phase, setPhase] = useState<PracticePhase>("ready");
  const [result, setResult] = useState<Result | null>(null);
  const [results, setResults] = useState<Result[]>([]);
  const [watching, setWatching] = useState(false);
  const alive = useRef(true);
  // The camera starts after the mic and may still be starting when Done is
  // tapped, so the turn holds on to the start and settles it before stopping.
  const camera = useRef<Promise<boolean> | null>(null);
  const dropCamera = () => {
    const pending = camera.current;
    camera.current = null;
    setWatching(false);
    cancelFace();
    void pending?.then(cancelFace);
  };

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      speaker.cancel();
      void OnsetMic.cancel();
      const pending = camera.current;
      camera.current = null;
      cancelFace();
      void pending?.then(cancelFace);
    };
  }, [speaker]);

  const start = async () => {
    speaker.cancel();
    setResult(null);
    setPhase("listening");
    try {
      if (!(await micReady())) throw new Error("mic off");
      await OnsetMic.start();
    } catch {
      setPhase("nomic");
      return;
    }
    if (faceWanted()) {
      const starting = startFace();
      camera.current = starting;
      void starting.then((on) => {
        if (alive.current && camera.current === starting) setWatching(on);
      });
    }
  };

  const done = async (line: string | null, stretching: boolean) => {
    setPhase("thinking");
    const measure = !getState().offRecord;
    const starting = camera.current;
    camera.current = null;
    setWatching(false);
    const face = starting && (await starting) ? await stopFace() : null;
    try {
      const heard = await hear(measure);
      if (!alive.current) return;
      if (!heard?.words.length) {
        setPhase("nowords");
        return;
      }
      const analysis = measure ? judge(heard.text, heard.words, heard.acoustic, stretching, face, getState().faceCalib ?? null) : null;
      update((s) => ({
        log: logTurn(s.log ?? [], analysis),
        totals: addTurn(s.totals, analysis, line ? (s.lineLength ?? null) : null, stretching),
        ...(analysis ? { profile: learnFrom(s.profile, analysis), faceCalib: learnFace(s.faceCalib ?? null, analysis, stretching) } : {}),
      }));
      const next: Result = { line, text: heard.text, analysis, swaps: line ? swaps(line, heard.words) : [], stretching };
      setResult(next);
      setResults((r) => [...r, next]);
      setPhase("heard");
      const say = analysis?.targets?.say;
      if (say && getState().voiceOn && shows(getState(), "say")) speakAll(speaker, say, () => {});
    } catch {
      if (alive.current) setPhase("offline");
    }
  };

  const letGo = () => {
    void OnsetMic.cancel();
    dropCamera();
    setPhase("ready");
  };

  const again = () => {
    speaker.cancel();
    setPhase("ready");
  };

  return { phase, result, results, watching, start, done, letGo, again };
}
