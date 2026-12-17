// A run in Practice. The mic opens once and stays open while lines pass through.
// Tapping Next closes one line's file, starts the next, and works out what was in
// the first while the person carries on. Only a tap ends a line.
import { useEffect, useMemo, useRef, useState } from "react";
import OnsetMic from "../../modules/onset-mic";
import type { FaceRows } from "../../modules/onset-face";
import { getState, update } from "@/store";
import { addTurn, logTurn } from "@/tracking";
import { judge, learnFace, learnFrom, type Analysis, type Word } from "./analysis";
import { cancelFace, faceWanted, nextFace, startFace, stopFace } from "./face";
import { drop, micReady, stopMic, understand } from "./listen";
import { swaps, type Swap } from "./script";

// "off" is a microphone the person has turned off; "idle" is a mic that is closed.
export type RunPhase = "idle" | "opening" | "listening" | "off";

// One line, said and worked out. Text is empty when it couldn't be made into words.
export type Result = { id: number; uri: string; line: string | null; text: string; analysis: Analysis | null; swaps: Swap[]; stretching: boolean; again: boolean; shape: number[]; seconds: number; words: Word[] };

type Take = { id: number; uri: string; line: string | null; stretching: boolean; again: boolean; measure: boolean; face: FaceRows | null };

// A short, plain reason, shown small so a person can pass it on.
function describe(err: unknown): string {
  const m = err instanceof Error ? err.message : String(err);
  if (/transcribe 401/.test(m)) return "The service didn't accept the app's key.";
  if (/transcribe 429/.test(m)) return "The service is busy. Wait a minute, then send it again.";
  if (/transcribe 413/.test(m)) return "That one is too long for the service. It takes up to ten minutes.";
  if (/transcribe 5\d\d/.test(m)) return "The service had a problem with that recording.";
  if (/network|fetch|internet|offline|timed out/i.test(m)) return "The phone couldn't reach the service.";
  return m.slice(0, 120);
}

export function useRun(onResult?: (r: Result) => void) {
  const [phase, setPhase] = useState<RunPhase>("idle");
  const [results, setResults] = useState<Result[]>([]);
  const [waiting, setWaiting] = useState(0); // lines said but not worked out yet
  const [stuck, setStuck] = useState<Take[]>([]); // lines the service couldn't be reached for
  const [problem, setProblem] = useState("");
  const [playing, setPlaying] = useState<number | null>(null);
  const alive = useRef(true);
  const open = useRef(false); // the mic is recording right now
  const files = useRef(new Set<string>());
  const line = useRef<Promise<void>>(Promise.resolve()); // lines are worked out one at a time, in order
  const ids = useRef(0);
  const camera = useRef<Promise<boolean> | null>(null);
  const tell = useRef(onResult);
  tell.current = onResult;

  // Their recordings stay on the phone only until they leave this session.
  useEffect(() => {
    alive.current = true;
    const kept = files.current;
    return () => {
      alive.current = false;
      open.current = false;
      void OnsetMic.stopPlaying();
      void OnsetMic.cancel();
      kept.forEach(drop);
      kept.clear();
      const pending = camera.current;
      camera.current = null;
      cancelFace();
      void pending?.then(cancelFace);
    };
  }, []);

  const work = async (take: Take) => {
    try {
      if (!alive.current) return;
      let heard;
      try {
        heard = await understand(take.uri, take.measure);
      } catch (err) {
        if (!alive.current) return;
        setProblem(describe(err));
        setStuck((s) => [...s, take]);
        return;
      }
      if (!alive.current) return;
      let analysis: Analysis | null = null;
      if (heard.words.length) {
        // If the measuring trips, the line still counts, just without a note.
        try {
          if (take.measure) analysis = judge(heard.text, heard.words, heard.acoustic, take.stretching, take.face, getState().faceCalib ?? null);
        } catch (err) {
          console.error("judge", err);
        }
        let learned: { profile?: ReturnType<typeof learnFrom>; faceCalib?: ReturnType<typeof learnFace> } = {};
        try {
          if (analysis) learned = { profile: learnFrom(getState().profile, analysis), faceCalib: learnFace(getState().faceCalib ?? null, analysis, take.stretching) };
        } catch (err) {
          console.error("learn", err);
        }
        update((s) => ({
          log: logTurn(s.log ?? [], analysis),
          totals: addTurn(s.totals, analysis, take.line ? (s.lineLength ?? null) : null, take.stretching),
          ...learned,
        }));
      }
      const { id, uri, stretching, again } = take;
      const next: Result = { id, uri, line: take.line, text: heard.text, analysis, swaps: take.line && heard.words.length ? swaps(take.line, heard.words) : [], stretching, again, shape: heard.shape, seconds: heard.seconds, words: heard.words };
      setResults((r) => [...r, next].sort((a, b) => a.id - b.id));
      tell.current?.(next);
    } finally {
      if (alive.current) setWaiting((n) => n - 1);
    }
  };

  const send = (take: Take) => {
    setWaiting((n) => n + 1);
    line.current = line.current.then(() => work(take)).catch((err) => console.error("run", err));
  };

  const startCamera = () => {
    if (!faceWanted()) return;
    camera.current = startFace();
  };

  const begin = async () => {
    if (open.current) return;
    void OnsetMic.stopPlaying();
    setPlaying(null);
    setPhase("opening");
    try {
      if (!(await micReady())) throw new Error("mic off");
      await OnsetMic.start();
    } catch {
      if (alive.current) setPhase("off");
      return;
    }
    if (!alive.current) return void OnsetMic.cancel();
    open.current = true;
    setPhase("listening");
    void OnsetMic.showLine().catch(() => {});
    startCamera();
  };

  // Ends the line being said. `more` keeps the mic open for the next one.
  const busy = useRef(false);
  const said = async (text: string | null, opts: { stretching: boolean; more: boolean; again?: boolean; skip?: boolean; quiet?: boolean }) => {
    if (!open.current || busy.current) return;
    busy.current = true;
    try {
      const on = camera.current ? await camera.current : false;
      const face = !on ? null : opts.more ? await nextFace() : await stopFace();
      let uri: string | null = null;
      try {
        uri = opts.more ? await OnsetMic.next() : await stopMic();
      } catch {
        // The next file wouldn't open. What was said is still there to keep.
        uri = await stopMic().catch(() => null);
        open.current = false;
        if (alive.current) setPhase("off");
      }
      if (!opts.more) {
        open.current = false;
        camera.current = null;
        if (alive.current) setPhase("idle");
      }
      if (!uri) return;
      if (!alive.current || opts.skip) return drop(uri);
      files.current.add(uri);
      send({ id: ids.current++, uri, line: text, stretching: opts.stretching, again: Boolean(opts.again), measure: !getState().offRecord && !opts.quiet, face });
    } finally {
      busy.current = false;
    }
  };

  // Stops without keeping the line that was open.
  const close = () => {
    if (!open.current) return;
    open.current = false;
    void OnsetMic.cancel();
    const pending = camera.current;
    camera.current = null;
    cancelFace();
    void pending?.then(cancelFace);
    setPhase("idle");
  };

  const resend = () => {
    const again = stuck;
    setStuck([]);
    setProblem("");
    again.forEach(send);
  };

  // Their own line, played back. Tapping again stops it.
  const play = async (r: Result) => {
    if (playing === r.id) {
      setPlaying(null);
      void OnsetMic.stopPlaying();
      return;
    }
    setPlaying(r.id);
    await OnsetMic.play(r.uri).catch(() => false);
    if (alive.current) setPlaying((now) => (now === r.id ? null : now));
  };

  return useMemo(
    () => ({ phase, results, waiting, stuck: stuck.length, problem, playing, begin, said, close, resend, play }),
    // The functions read refs and setters only, apart from what is listed.
    [phase, results, waiting, stuck, problem, playing],
  );
}
