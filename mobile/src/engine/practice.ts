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

// A short, plain reason, shown small so a person can pass it on.
function describe(err: unknown): string {
  const m = err instanceof Error ? err.message : String(err);
  if (/transcribe 401/.test(m)) return "The service didn't accept the app's key.";
  if (/transcribe 429/.test(m)) return "Too many tries in a minute. Wait a moment.";
  if (/transcribe 5\d\d/.test(m)) return "The service had a problem with that recording.";
  if (/network|fetch|internet|offline|timed out/i.test(m)) return "The phone couldn't reach the service.";
  return m.slice(0, 120);
}

export type Result = { line: string | null; text: string; analysis: Analysis | null; swaps: Swap[]; stretching: boolean };

export function usePractice() {
  const speaker = useMemo(createSpeaker, []);
  const [phase, setPhase] = useState<PracticePhase>("ready");
  const [result, setResult] = useState<Result | null>(null);
  const [results, setResults] = useState<Result[]>([]);
  const [watching, setWatching] = useState(false);
  const [problem, setProblem] = useState("");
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
    // Only a failure to get the words back is a connection problem. If the
    // words come back and the measuring trips, the turn still counts and
    // shows what was heard, just without the analysis.
    let heard: Awaited<ReturnType<typeof hear>>;
    try {
      heard = await hear(measure);
    } catch (err) {
      if (alive.current) {
        setProblem(describe(err));
        setPhase("offline");
      }
      return;
    }
    if (!alive.current) return;
    if (!heard?.words.length) {
      setPhase("nowords");
      return;
    }
    const said = heard;
    let analysis: Analysis | null = null;
    try {
      analysis = measure ? judge(said.text, said.words, said.acoustic, stretching, face, getState().faceCalib ?? null) : null;
    } catch (err) {
      console.error("judge", err);
    }
    let learned: { profile?: ReturnType<typeof learnFrom>; faceCalib?: ReturnType<typeof learnFace> } = {};
    try {
      if (analysis) learned = { profile: learnFrom(getState().profile, analysis), faceCalib: learnFace(getState().faceCalib ?? null, analysis, stretching) };
    } catch (err) {
      console.error("learn", err);
    }
    update((s) => ({
      log: logTurn(s.log ?? [], analysis),
      totals: addTurn(s.totals, analysis, line ? (s.lineLength ?? null) : null, stretching),
      ...learned,
    }));
    const next: Result = { line, text: said.text, analysis, swaps: line ? swaps(line, said.words) : [], stretching };
    setResult(next);
    setResults((r) => [...r, next]);
    setPhase("heard");
    const say = analysis?.targets?.say;
    if (say && getState().voiceOn && shows(getState(), "say")) speakAll(speaker, say, () => {});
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

  return { phase, result, results, watching, problem, start, done, letGo, again };
}
