import { useEffect, useMemo, useRef, useState } from "react";
import {
  createBrowserListener,
  createBrowserSpeaker,
  createModelSpeaker,
  createRecorderListener,
  createSentenceSplitter,
  speakAll,
  type Listener,
  type Speaker,
  type Word,
} from "./speech";

type Turn = { role: "user" | "assistant"; content: string };
type Phase = "idle" | "listening" | "hearing" | "thinking" | "speaking";
type Mode = "talk" | "practice";

type StutterEvent = {
  type: "block" | "prolongation" | "sound_repetition" | "word_repetition" | "interjection";
  index: number;
  word: string;
  sound: string;
  cls: string;
  position: string;
  confidence: number;
  gap?: number;
  duration?: number;
  times?: number;
  fragment?: string;
};
type WordInfo = { index: number; raw: string; word: string; sound: string; cls: string; phraseInitial: boolean };
type TargetError = { type: string; t: number; confidence: number; index: number | null; word: string | null };
type Targets = {
  errors: TargetError[];
  onsets: { gentle: number; hard: number; between: number; checked: number };
  phrases: number;
  skipped: string | null;
  say: string;
};
type Analysis = {
  events: StutterEvent[];
  wordInfo: WordInfo[];
  summary: { words: number; wordsPerMinute: number; longestPause: number; events: number; eventsPer100Words: number; byType: Record<string, number> };
  targets?: Targets;
};
type Snapshot = {
  turns: number;
  emaEventsPer100: number | null;
  trend: string;
  hotSounds: { key: string; rate: number; exposures: number }[];
  hotClasses: { key: string; rate: number; exposures: number }[];
  byType: Record<string, number>;
};
type Coach = {
  noticed: string;
  pattern: string;
  drill: { title: string; why: string; technique: string; minutes: number; instructions: string; lines: string[] };
  caution: string;
};
type Review = { analysis?: Analysis; snapshot?: Snapshot; coach?: Coach; error?: string; pending: boolean };

type VoiceOption = { id: string; label: string; accent: string };

// One stretch of speech: its measurements, and where its clock starts in the
// joined turn.
type Segment = { acoustic: unknown; shift: number };

// A turn that is still open: said so far, but not yet answered for good.
type OpenTurn = { text: string; words: Word[]; segments: Segment[]; base: number; asked: boolean };

// One reply in flight, kept in a ref so that the voice finishing, Skip, and
// "I wasn't finished" can each end it exactly once.
type Reply = { streamed: boolean; muted: boolean; over: boolean; finish: () => void };

const OPENER = "Hey. What's going on today?";
const PRACTICE_OPENER = "Practice. Say anything, or read something aloud. Tap Done and I'll tell you what I heard.";
const PREVIEW_LINE = "Hey. This is what I sound like.";
const NOT_HEARD = "I couldn't turn that one into words. That's a limit of the software, not anything about how you spoke.";
const NOTHING_HEARD = "I didn't get any words from that one. Tap Talk to try again, or type it.";
const VOICE_KEY = "onset.voice";

function savedVoice(): string {
  try {
    return localStorage.getItem(VOICE_KEY) ?? "";
  } catch {
    return "";
  }
}

// Joins the next stretch of speech onto the turn it belongs to. The small fixed
// gap keeps the join from looking like a block to the analysis.
function joinShift(before: Word[]): number {
  return before.length ? before[before.length - 1].end + 0.3 : 0;
}

function joinWords(before: Word[], after: Word[]): Word[] {
  const shift = joinShift(before);
  return [...before, ...after.map((w) => ({ ...w, start: w.start + shift, end: w.end + shift }))];
}

async function* readEvents(res: Response) {
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    buffer += decoder.decode(value, { stream: true });
    for (let i = buffer.indexOf("\n"); i >= 0; i = buffer.indexOf("\n")) {
      const line = buffer.slice(0, i).trim();
      buffer = buffer.slice(i + 1);
      if (line) yield JSON.parse(line) as { type: string; text?: string; error?: string };
    }
  }
}

const EVENT_LABEL: Record<StutterEvent["type"], string> = {
  block: "probable block",
  prolongation: "prolongation",
  sound_repetition: "sound repetition",
  word_repetition: "word repetition",
  interjection: "interjection",
};

const ERROR_LABEL: Record<string, string> = {
  hard_onset: "hard onset",
  pressed_contact: "pressed contact",
  loudness_spike: "loudness spike",
  trail_off: "trailing off",
  cut_off: "cut-off ending",
  voicing_break: "voicing break",
};

export default function App() {
  const browserListener = useMemo(createBrowserListener, []);
  const modeRef = useRef<Mode>("talk");
  const recorderListener = useMemo(() => createRecorderListener(() => modeRef.current === "practice"), []);
  const browserSpeaker = useMemo(createBrowserSpeaker, []);
  const voiceRef = useRef(savedVoice());
  const modelSpeaker = useMemo(() => createModelSpeaker(browserSpeaker, () => voiceRef.current), [browserSpeaker]);

  const [phase, setPhase] = useState<Phase>("idle");
  const [mode, setMode] = useState<Mode>("talk");
  modeRef.current = mode;
  const [stretching, setStretching] = useState(false); // held sounds are the exercise, not a stutter
  const [turns, setTurns] = useState<Turn[]>([]);
  const [reviews, setReviews] = useState<Record<number, Review>>({});
  const [typed, setTyped] = useState("");
  const [voiceOn, setVoiceOn] = useState(true);
  const [live, setLive] = useState<boolean | null>(null);
  const [stt, setStt] = useState<string>("browser");
  const [tts, setTts] = useState<string>("browser");
  const [voices, setVoices] = useState<VoiceOption[]>([]);
  const [voice, setVoice] = useState(voiceRef.current);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [greeted, setGreeted] = useState(false);
  const [resumed, setResumed] = useState(false); // listening again on a turn already under way
  const [askedAboutDone, setAskedAboutDone] = useState(false); // the "tap Done again" line shows once
  const logRef = useRef<HTMLDivElement>(null);

  const turnsRef = useRef<Turn[]>([]);
  const openTurn = useRef<OpenTurn | null>(null);
  const chatStream = useRef<AbortController | null>(null);
  const reply = useRef<Reply | null>(null);

  const showTurns = (next: Turn[]) => {
    turnsRef.current = next;
    setTurns(next);
  };

  // The local engines take over from the browser's whenever the server reports
  // them; the browser is always the fallback.
  const listener: Listener =
    stt !== "browser" && recorderListener.available ? recorderListener : browserListener;
  const speaker: Speaker = tts !== "browser" && modelSpeaker.available ? modelSpeaker : browserSpeaker;
  const canAnalyze = listener.timed;

  useEffect(() => {
    fetch("/api/health")
      .then((r) => r.json())
      .then((h) => {
        setLive(Boolean(h.live));
        setStt(typeof h.stt === "string" ? h.stt : "browser");
        setTts(typeof h.tts === "string" ? h.tts : "browser");
        if (Array.isArray(h.voices)) setVoices(h.voices);
      })
      .catch(() => setLive(false));
  }, []);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: "smooth" });
  }, [turns, reviews]);

  const begin = () => {
    setGreeted(true);
    const opener = mode === "practice" ? PRACTICE_OPENER : OPENER;
    showTurns([{ role: "assistant", content: opener }]);
    if (!voiceOn || !speaker.available) return;
    setPhase("speaking");
    speakAll(speaker, opener, () => setPhase("idle"));
  };

  const chooseVoice = (id: string) => {
    voiceRef.current = id;
    setVoice(id);
    try {
      localStorage.setItem(VOICE_KEY, id);
    } catch {
      // a private window can refuse storage; the choice still holds for this visit
    }
    if (phase !== "idle" || !voiceOn) return;
    speaker.unlock();
    setPhase("speaking");
    speakAll(speaker, PREVIEW_LINE, () => setPhase("idle"));
  };

  // Analyzes a Practice turn. With `speakBack`, the partner says what it heard
  // the moment the analysis lands, and the written review fills in behind it,
  // so the person can go straight into another try without waiting on the coach.
  const review = async (turnIndex: number, text: string, words: Word[], segments: Segment[] = [], speakBack = false) => {
    setReviews((r) => ({ ...r, [turnIndex]: { pending: true } }));
    let waiting = speakBack; // true until the phase has been handed on
    const hearBack = (line: string) => {
      waiting = false;
      if (!voiceOn || !speaker.available) return setPhase("idle");
      setPhase("speaking");
      speakAll(speaker, line, () => setPhase("idle"));
    };
    try {
      const a = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, words, segments, context: { stretching } }),
      });
      const ad = await a.json();
      if (!a.ok) throw new Error(ad.error || `HTTP ${a.status}`);
      setReviews((r) => ({ ...r, [turnIndex]: { pending: true, analysis: ad.analysis, snapshot: ad.snapshot } }));
      if (speakBack) hearBack(ad.analysis.targets?.say ?? "");
      const c = await fetch("/api/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ analysis: ad.analysis, snapshot: ad.snapshot, transcript: text }),
      });
      const cd = await c.json();
      if (!c.ok) throw new Error(cd.error || `HTTP ${c.status}`);
      setReviews((r) => ({ ...r, [turnIndex]: { pending: false, analysis: ad.analysis, snapshot: ad.snapshot, coach: cd } }));
    } catch (e) {
      setReviews((r) => ({ ...r, [turnIndex]: { ...r[turnIndex], pending: false, error: e instanceof Error ? e.message : "Review failed." } }));
      if (waiting) setPhase("idle");
    }
  };

  // A spoken Practice turn. There is no conversational reply: say it, hear what
  // it heard, go again. Done ends the turn here, since nothing is waiting on a
  // sentence to finish.
  const practiceTurn = (turn: OpenTurn) => {
    openTurn.current = null;
    setError(null);
    setNote(null);
    setTyped("");
    setResumed(false);
    setPhase("thinking");
    showTurns([...turnsRef.current.slice(0, turn.base), { role: "user", content: turn.text }]);
    void review(turn.base, turn.text, turn.words, turn.segments, true);
  };

  // A canned timed transcript so the review can be seen before a listening
  // key is set up. Runs through the real analysis and coach.
  const showSample = () => {
    const text = "I I I had a p-p-pretty rough day. my b- boss wants the the deck by Friday";
    const words: Word[] = [
      ["I", 0.5, 0.7], ["I", 0.8, 1.0], ["I", 1.1, 1.3], ["had", 1.4, 1.6], ["a", 1.7, 1.8], ["p-p-pretty", 1.9, 2.7],
      ["rough", 2.8, 3.1], ["day.", 3.2, 3.5], ["my", 4.1, 4.3], ["b-", 4.4, 4.6], ["boss", 4.8, 5.1], ["wants", 7.3, 7.6],
      ["the", 7.7, 7.8], ["the", 7.9, 8.0], ["deck", 8.1, 8.4], ["by", 8.5, 8.6], ["Friday", 8.7, 9.2],
    ].map(([t, s, e]) => ({ text: t as string, start: s as number, end: e as number }));
    speaker.cancel();
    setGreeted(true);
    const next: Turn[] = [...turnsRef.current, { role: "user", content: text }];
    showTurns(next);
    setPhase("idle");
    void review(next.length - 1, text, words);
  };

  // Sends the open turn. `final` means the person has said it is complete, so
  // the partner has to answer what is there. Otherwise it may hold its reply.
  const converse = async (final: boolean) => {
    const open = openTurn.current;
    if (!open) return;
    setError(null);
    setNote(null);
    setTyped("");
    setResumed(false);
    setPhase("thinking");

    const history: Turn[] = [...turnsRef.current.slice(0, open.base), { role: "user", content: open.text }];
    const spoken = voiceOn && speaker.available;

    const current: Reply = {
      streamed: false,
      muted: !spoken,
      over: false,
      finish() {
        if (current.over) return;
        current.over = true;
        openTurn.current = null;
        setPhase("idle");
      },
    };
    reply.current = current;

    const splitter = createSentenceSplitter((line) => {
      if (!current.muted) speaker.push(line);
    });
    if (spoken) speaker.open(current.finish);

    const stream = new AbortController();
    chatStream.current = stream;
    let text = "";
    try {
      const r = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history, final }),
        signal: stream.signal,
      });
      if (!r.ok) {
        const data = await r.json().catch(() => ({}));
        throw new Error(data.error || `HTTP ${r.status}`);
      }
      for await (const event of readEvents(r)) {
        if (event.type === "wait") {
          // The sentence stopped partway. Nothing is shown and nothing is said.
          speaker.cancel();
          current.over = true;
          open.asked = true;
          startListening(true);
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
    } catch (e) {
      if (stream.signal.aborted) return;
      speaker.cancel();
      current.over = true;
      openTurn.current = null;
      showTurns(history); // their words stay on screen even if the reply didn't come
      setError(e instanceof Error ? e.message : "Something went wrong.");
      setPhase("idle");
    }
  };

  // What the person just said joins any turn still open.
  const take = (text: string, words: Word[], final: boolean, acoustic: unknown = null) => {
    const content = text.trim();
    const open = openTurn.current;
    if (!open && !content) {
      setPhase("idle");
      setNote(NOTHING_HEARD);
      return;
    }
    if (open) {
      if (content) {
        open.text = `${open.text} ${content}`;
        open.segments.push({ acoustic, shift: joinShift(open.words) });
        open.words = joinWords(open.words, words);
      }
    } else {
      openTurn.current = { text: content, words, segments: [{ acoustic, shift: 0 }], base: turnsRef.current.length, asked: false };
    }
    const turn = openTurn.current!;
    if (mode === "practice" && turn.words.length > 0) return practiceTurn(turn);
    // A second Done always ends the turn, even if nothing new was said.
    void converse(final || Boolean(open?.asked));
  };

  const startListening = (again = false) => {
    if (!listener.available) return;
    speaker.cancel();
    setError(null);
    setNote(null);
    setResumed(again);
    setPhase("listening");
    // Nothing is shown while they speak. Watching software mangle a block live
    // is its own small insult.
    listener.start(() => {}, (message) => {
      setError(message);
      listener.discard();
      setPhase("idle");
    });
  };

  const stopListening = async () => {
    setPhase("hearing");
    if (resumed) setAskedAboutDone(true);
    const t = await listener.stop();
    if (t.failed) {
      setError(NOT_HEARD);
      setPhase("idle");
      return;
    }
    take(t.text, t.words, false, t.acoustic ?? null);
  };

  // Let this one go: the turn is thrown away, unsaid and unreviewed.
  const letGo = () => {
    listener.discard();
    openTurn.current = null;
    setResumed(false);
    setPhase("idle");
  };

  // The reply vanishes from the screen and the history, and the next stretch
  // of speech joins the same turn.
  const notFinished = () => {
    const open = openTurn.current;
    if (!open) return;
    speaker.unlock();
    if (reply.current) reply.current.over = true;
    chatStream.current?.abort();
    speaker.cancel();
    showTurns(turnsRef.current.slice(0, open.base));
    startListening(true);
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

  const mainAction = () => {
    speaker.unlock();
    if (!greeted) return begin();
    if (phase === "listening") return void stopListening();
    if (phase === "speaking") return skipVoice();
    if (phase === "idle") return startListening();
  };

  const busy = phase === "thinking" || phase === "hearing";

  const label =
    !greeted ? "Start" :
    phase === "listening" ? "Done" :
    busy ? "\u2026" :
    phase === "speaking" ? "Skip" :
    "Talk";

  const hint =
    !greeted ? "Tap start. It says hello, then it's your turn." :
    phase === "listening" ? (resumed ? (askedAboutDone ? "Still listening." : "Still listening. Tap Done again if that was everything.") : "Tap Done when you're done.") :
    phase === "hearing" ? "" :
    phase === "thinking" ? "" :
    phase === "speaking" ? "Tap to skip the voice." :
    "Tap to talk. Or type below.";

  return (
    <div className="app">
      <header>
        <div className="brand">
          <span className="mark" aria-hidden="true" />
          <span>Onset</span>
        </div>
        <div className="status">
          <span className={`dot ${live === null ? "" : live ? "on" : "off"}`} aria-hidden="true" />
          {live === null ? "connecting" : live ? "live" : "mock mode"}
          <span className="sep" aria-hidden="true">·</span>
          <span title="speech-to-text engine">ears: {stt}</span>
          <span className="sep" aria-hidden="true">·</span>
          <span title="text-to-speech engine">voice: {tts}</span>
          <label className="toggle">
            <input type="checkbox" checked={voiceOn} onChange={(e) => setVoiceOn(e.target.checked)} />
            voice
          </label>
          {voices.length > 0 && (
            <select
              className="voice-pick"
              aria-label="Choose a voice"
              value={voice || voices[0].id}
              onChange={(e) => chooseVoice(e.target.value)}
            >
              {voices.map((v) => (
                <option key={v.id} value={v.id}>{v.label} ({v.accent})</option>
              ))}
            </select>
          )}
        </div>
      </header>

      <div className="modes" role="tablist" aria-label="Mode">
        <button role="tab" aria-selected={mode === "talk"} className={mode === "talk" ? "on" : ""} onClick={() => setMode("talk")} disabled={phase !== "idle"}>
          Talk
        </button>
        <button role="tab" aria-selected={mode === "practice"} className={mode === "practice" ? "on" : ""} onClick={() => setMode("practice")} disabled={phase !== "idle"}>
          Practice
        </button>
        <span className="mode-hint">
          {mode === "talk" ? "Just a conversation. No feedback, ever." : "It tells you what it heard, then you go again."}
        </span>
        {mode === "practice" && (
          <label className="toggle">
            <input type="checkbox" checked={stretching} onChange={(e) => setStretching(e.target.checked)} disabled={phase !== "idle"} />
            I'm stretching on purpose
          </label>
        )}
      </div>

      {!listener.available && (
        <div className="notice">
          This browser can't listen. Chrome or Edge on desktop, or Safari on iPhone, can. You can still type.
        </div>
      )}
      {mode === "practice" && !canAnalyze && (
        <div className="notice">
          Practice review needs word timings, and local listening isn't running. The server log says why.{" "}
          <button type="button" className="linkish" onClick={showSample} disabled={phase !== "idle" && phase !== "speaking"}>
            See a sample review
          </button>
        </div>
      )}
      {mode === "talk" && live && (stt === "browser" || tts === "browser") && (
        <div className="notice">
          {stt === "browser" && tts === "browser"
            ? "Using the browser's own ears and voice. "
            : stt === "browser"
              ? "Using the browser's own recognizer. "
              : "Using the browser's own voice. "}
          The local engines didn't start. The server log says why.
        </div>
      )}
      {note && <div className="notice">{note}</div>}
      {error && <div className="notice error">{error}</div>}

      <div className="log" ref={logRef} aria-live="polite">
        {turns.map((t, i) => (
          <div key={i} className={`turn-wrap ${t.role}`}>
            <div className={`turn ${t.role}`}>
              <p>{t.role === "user" && reviews[i]?.analysis ? <Highlighted analysis={reviews[i].analysis!} /> : t.content}</p>
            </div>
            {t.role === "user" && reviews[i] && <ReviewCard review={reviews[i]} />}
          </div>
        ))}
      </div>

      <div className="controls">
        <p className="hint">{hint}</p>
        <button
          className={`talk ${phase}`}
          onClick={mainAction}
          disabled={busy}
          aria-label={busy ? "Working on it" : label}
        >
          <span className="ring" aria-hidden="true" />
          <span className="txt">{label}</span>
        </button>
        {phase === "listening" && (
          <button type="button" className="quiet" onClick={letGo}>Let this one go</button>
        )}
        {(phase === "thinking" || phase === "speaking") && openTurn.current && (
          <button type="button" className="quiet" onClick={notFinished}>I wasn't finished</button>
        )}
        {greeted && phase !== "listening" && (
          <form
            className="typed"
            onSubmit={(e) => {
              e.preventDefault();
              if (phase !== "idle" || !typed.trim()) return;
              speaker.unlock();
              take(typed, [], true);
            }}
          >
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder="or type it…"
              disabled={phase !== "idle"}
              aria-label="Type a message"
            />
          </form>
        )}
      </div>
    </div>
  );
}

// The user's words with each detected event marked in place.
function Highlighted({ analysis }: { analysis: Analysis }) {
  const byIndex = new Map<number, StutterEvent>();
  for (const e of analysis.events) byIndex.set(e.index, e);
  const missed = new Map<number, TargetError>();
  for (const e of analysis.targets?.errors ?? []) {
    if (e.index !== null && !missed.has(e.index)) missed.set(e.index, e);
  }
  return (
    <>
      {analysis.wordInfo.map((w, i) => {
        const e = byIndex.get(w.index);
        const title = e
          ? `${EVENT_LABEL[e.type]} · /${e.sound}/ ${e.cls} · ${e.position} · ${Math.round(e.confidence * 100)}%` +
            (e.gap ? ` · ${e.gap}s pause` : "") +
            (e.duration ? ` · held ${e.duration}s` : "") +
            (e.times ? ` · ×${e.times}` : "")
          : undefined;
        const m = missed.get(w.index);
        return (
          <span key={w.index}>
            {i > 0 ? " " : ""}
            <span
              className={[e ? `ev ${e.type}` : "", m ? "target-miss" : ""].filter(Boolean).join(" ") || undefined}
              title={[title, m && ERROR_LABEL[m.type]].filter(Boolean).join(" · ") || undefined}
            >
              {w.raw}
            </span>
          </span>
        );
      })}
    </>
  );
}

function ReviewCard({ review }: { review: Review }) {
  const a = review.analysis;
  const s = review.snapshot;
  const c = review.coach;
  const t = a?.targets;
  const errorCounts: Record<string, number> = {};
  for (const e of t?.errors ?? []) errorCounts[e.type] = (errorCounts[e.type] ?? 0) + 1;
  return (
    <div className="review">
      {review.error && <p className="review-error">{review.error}</p>}
      {t?.say && <p className="heard">{t.say}</p>}
      {a && (
        <div className="chips">
          <span className="chip n">{a.summary.words} words</span>
          {a.summary.longestPause >= 0.7 && <span className="chip n">longest pause {a.summary.longestPause}s</span>}
          {Object.entries(a.summary.byType).map(([k, v]) => (
            <span key={k} className={`chip ${k}`}>{v} {EVENT_LABEL[k as StutterEvent["type"]]}{v > 1 ? "s" : ""}</span>
          ))}
          {Object.entries(errorCounts).map(([k, v]) => (
            <span key={k} className="chip target">{v} {ERROR_LABEL[k] ?? k}{v > 1 ? "s" : ""}</span>
          ))}
          {t && t.onsets.gentle > 0 && <span className="chip clean">{t.onsets.gentle} gentle onset{t.onsets.gentle > 1 ? "s" : ""}</span>}
          {a.events.length === 0 && !t?.errors.length && <span className="chip clean">nothing flagged</span>}
        </div>
      )}
      {s && s.hotSounds.length > 0 && (
        <p className="pattern">
          Over {s.turns} turn{s.turns === 1 ? "" : "s"}: hot sounds {s.hotSounds.slice(0, 3).map((h) => `/${h.key}/`).join(", ")}
          {s.hotClasses[0] ? `, mostly ${s.hotClasses[0].key}s` : ""}.
        </p>
      )}
      {review.pending && !c && <p className="faint">Writing your review…</p>}
      {c && (
        <div className="coach">
          <p className="noticed">{c.noticed}</p>
          {c.pattern && <p className="faint">{c.pattern}</p>}
          <div className="drill">
            <div className="drill-head">
              <strong>{c.drill.title}</strong>
              <span className="faint">{c.drill.minutes} min{c.drill.technique !== "none" ? ` · try: ${c.drill.technique}` : ""}</span>
            </div>
            <p>{c.drill.why}</p>
            <p>{c.drill.instructions}</p>
            <ol>
              {c.drill.lines.map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ol>
            <p className="faint">Tap Talk and read these aloud. It'll tell you what it heard.</p>
          </div>
          {c.caution && <p className="caution">{c.caution}</p>}
        </div>
      )}
    </div>
  );
}
