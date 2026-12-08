// Speech layer, kept behind two small interfaces so the conversation code does
// not care which engine is listening or speaking.
//
// Design rule from the dossier: the person decides when their turn is over.
// No voice-activity detector ever ends a turn, and neither does silence or time.
// Browser recognizers stop themselves after a few seconds of silence, so the
// browser listener restarts recognition until the person taps Done, and
// stitches the pieces together.

export interface Word {
  text: string;
  start: number; // seconds from the start of the turn
  end: number;
}

export interface Transcript {
  text: string;
  /** Word timings when the engine provides them; empty from the browser recognizer. */
  words: Word[];
  /** Waveform measurements from local listening, passed through untouched. */
  acoustic?: unknown;
  /** Set when the audio could not be turned into words. Never shown as their words. */
  failed?: boolean;
}

export interface Listener {
  /** Whether this browser can listen at all. */
  readonly available: boolean;
  /** Whether stop() can return word timings (needed for stutter analysis). */
  readonly timed: boolean;
  /**
   * Begin listening. `onError` fires when listening cannot continue (mic
   * blocked, no audio device, recognizer offline); the listener has already
   * stopped by then, and `stop()` will resolve with whatever was captured.
   */
  start(onPartial: (text: string) => void, onError?: (message: string) => void): void;
  /** Resolves with the full transcript once the engine has flushed. */
  stop(): Promise<Transcript>;
  /** Drops the turn: no transcript, and nothing leaves the browser. */
  discard(): void;
}

// Human explanations for the Web Speech API's error codes.
const RECOGNIZER_ERRORS: Record<string, string> = {
  "not-allowed": "The microphone is blocked. Allow mic access for this site (click the lock icon by the address), then try again.",
  "service-not-allowed": "This browser won't allow speech recognition here. Try Chrome or Edge.",
  "audio-capture": "No microphone was found. Plug one in or check the system sound settings.",
  "network": "The speech service couldn't be reached. Check the connection and the local listening worker.",
  "language-not-supported": "This language isn't supported by the browser recognizer.",
};

// A reply reaches the speaker one sentence at a time, while it is still being
// written, so the first sentence plays long before the last one exists.
export interface Speaker {
  readonly available: boolean;
  /** Call inside a tap. Browsers only let audio start from a user gesture. */
  unlock(): void;
  /** Start a reply. `onDone` fires after close(), once everything has played. */
  open(onDone: () => void): void;
  push(sentence: string): void;
  close(): void;
  /** Stop at once and forget the reply. `onDone` does not fire. */
  cancel(): void;
}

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
        for (const m of buffer.matchAll(/[.!?\u2026]+["')\]]*\s+/g)) {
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

export function speakAll(speaker: Speaker, text: string, onDone: () => void) {
  speaker.open(onDone);
  const splitter = createSentenceSplitter((line) => speaker.push(line));
  splitter.push(text);
  splitter.flush();
  speaker.close();
}

function recognizerCtor(): typeof SpeechRecognition | undefined {
  return window.SpeechRecognition ?? window.webkitSpeechRecognition;
}

export function createBrowserListener(): Listener {
  const Ctor = recognizerCtor();
  let rec: SpeechRecognition | null = null;
  let active = false;
  let finals: string[] = [];
  let interim = "";
  let onPartial: (t: string) => void = () => {};
  let onError: (m: string) => void = () => {};
  let resolveStop: ((t: Transcript) => void) | null = null;

  const compose = () => [...finals, interim].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();

  const begin = () => {
    if (!Ctor) return;
    rec = new Ctor();
    rec.lang = navigator.language || "en-US";
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    rec.onresult = (ev: SpeechRecognitionEvent) => {
      interim = "";
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const r = ev.results[i];
        const t = r[0].transcript.trim();
        if (!t) continue;
        if (r.isFinal) finals.push(t);
        else interim += (interim ? " " : "") + t;
      }
      onPartial(compose());
    };

    rec.onerror = (ev: SpeechRecognitionErrorEvent) => {
      // "no-speech" and "aborted" are routine between restarts. Anything
      // else means listening cannot continue: stop, and say why.
      if (ev.error === "no-speech" || ev.error === "aborted") return;
      active = false;
      onError(RECOGNIZER_ERRORS[ev.error] ?? `Listening stopped (${ev.error}).`);
    };

    // The engine ends on its own after silence. While the person has not
    // tapped Done, start it again, however long that takes. A long silence
    // never ends a turn here, even if it looks like nothing is coming through.
    rec.onend = () => {
      if (active) {
        try {
          begin();
        } catch {
          active = false;
          finish();
        }
      } else {
        finish();
      }
    };

    rec.start();
  };

  const finish = () => {
    const text = compose();
    const r = resolveStop;
    resolveStop = null;
    rec = null;
    if (r) r({ text, words: [] });
  };

  return {
    available: Boolean(Ctor),
    timed: false,
    start(cb, err) {
      finals = [];
      interim = "";
      onPartial = cb;
      onError = err ?? (() => {});
      active = true;
      try {
        begin();
      } catch (e) {
        active = false;
        onError(`Couldn't start listening: ${e instanceof Error ? e.message : "unknown error"}`);
      }
    },
    stop() {
      return new Promise<Transcript>((resolve) => {
        resolveStop = resolve;
        active = false;
        if (rec) {
          try {
            rec.stop(); // flushes pending finals, then onend → finish()
          } catch {
            finish();
          }
          // Safety net: some engines never fire onend after stop().
          setTimeout(() => {
            if (resolveStop) finish();
          }, 1500);
        } else {
          finish();
        }
      });
    },
    discard() {
      active = false;
      resolveStop = null;
      finals = [];
      interim = "";
      rec?.abort();
      rec = null;
    },
  };
}

// Records the microphone with MediaRecorder and sends the whole turn to the
// server's /api/transcribe once the person taps Done. Nothing on the client
// decides when a turn ends; the recorder runs until told to stop, so a
// twenty-second block is just twenty seconds of audio. Nothing shows a clock
// or a level meter either, because a timer during a block is a clock on
// someone's hardest moment.
// `measured` says whether this turn's sound should be analyzed. Practice says
// yes. Talk says no, so a Talk turn is transcribed and nothing else.
export function createRecorderListener(measured: () => boolean = () => false): Listener {
  const supported = typeof MediaRecorder !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);
  let rec: MediaRecorder | null = null;
  let stream: MediaStream | null = null;
  let chunks: BlobPart[] = [];
  let turn = 0; // bumped on every start and stop, so a slow mic prompt can't reopen a closed turn

  const pickMime = () => {
    const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
    return candidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
  };

  const cleanup = () => {
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    rec = null;
  };

  return {
    available: supported,
    timed: true,
    start(onPartial, onError) {
      chunks = [];
      const mine = ++turn;
      onPartial("");
      // All three processors stay off, because the analysis measures this signal.
      // Gain control rewrites the loudness curve, noise suppression gates a soft
      // start so it reads as hard and can eat a held "ssss", and echo cancellation
      // ducks quiet speech. The partner never speaks while the mic is open, so
      // there is no echo to cancel.
      navigator.mediaDevices
        .getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
        .then((s) => {
          if (mine !== turn) {
            s.getTracks().forEach((t) => t.stop());
            return;
          }
          stream = s;
          const mime = pickMime();
          rec = new MediaRecorder(s, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 128000 });
          rec.ondataavailable = (e) => {
            if (e.data.size) chunks.push(e.data);
          };
          rec.start(500);
        })
        .catch((e: unknown) => {
          cleanup();
          const name = e instanceof Error ? e.name : "";
          onError?.(
            name === "NotAllowedError"
              ? RECOGNIZER_ERRORS["not-allowed"]
              : name === "NotFoundError"
                ? RECOGNIZER_ERRORS["audio-capture"]
                : `Couldn't open the microphone (${name || "unknown"}).`,
          );
        });
    },
    stop() {
      turn += 1;
      return new Promise<Transcript>((resolve) => {
        const r = rec;
        const none: Transcript = { text: "", words: [] };
        if (!r || r.state === "inactive") {
          cleanup();
          return resolve(none);
        }
        const mime = r.mimeType || "audio/webm";
        r.onstop = async () => {
          cleanup();
          const blob = new Blob(chunks, { type: mime });
          if (!blob.size) return resolve(none);
          try {
            const res = await fetch("/api/transcribe", {
              method: "POST",
              headers: { "Content-Type": mime, ...(measured() ? { "X-Onset-Measure": "1" } : {}) },
              body: blob,
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
            resolve({ text: (data.text ?? "").trim(), words: Array.isArray(data.words) ? data.words : [], acoustic: data.acoustic ?? null });
          } catch (e) {
            console.error(e);
            resolve({ ...none, failed: true });
          }
        };
        r.stop();
      });
    },
    discard() {
      turn += 1;
      const r = rec;
      if (r && r.state !== "inactive") {
        r.onstop = null;
        r.stop();
      }
      chunks = [];
      cleanup();
    },
  };
}

// Plays replies rendered by the server's voice model. Each sentence is fetched
// as soon as it arrives and played in order, so the next line is usually ready
// before the last one ends. If one line fails, the browser voice reads it, so
// a voice problem never silences the conversation.
const GAP_MS = 90;

type Line = { text: string; audio: Promise<AudioBuffer> };
type Job = {
  lines: Line[];
  closed: boolean;
  playing: boolean;
  onDone: () => void;
  stopFetching: AbortController;
  source: AudioBufferSourceNode | null;
};

export function createModelSpeaker(fallback: Speaker, getVoice: () => string): Speaker {
  let ctx: AudioContext | null = null;
  let job: Job | null = null;

  const render = async (text: string, signal: AbortSignal) => {
    const r = await fetch("/api/speak", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, voice: getVoice() }),
      signal,
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return ctx!.decodeAudioData(await r.arrayBuffer());
  };

  const pump = (j: Job) => {
    if (job !== j || j.playing) return;
    const line = j.lines.shift();
    if (!line) {
      if (j.closed) {
        job = null;
        j.onDone();
      }
      return;
    }
    j.playing = true;
    const next = () => {
      j.playing = false;
      pump(j);
    };
    line.audio
      .then((buffer) => {
        if (job !== j) return;
        if (ctx!.state !== "running") throw new Error("Audio is not unlocked.");
        const source = ctx!.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx!.destination);
        j.source = source;
        let ended = false;
        const end = () => {
          if (ended) return;
          ended = true;
          clearTimeout(guard);
          j.source = null;
          if (job === j) setTimeout(next, GAP_MS);
        };
        const guard = setTimeout(end, buffer.duration * 1000 + 1500); // never trap the screen
        source.onended = end;
        source.start();
      })
      .catch(() => {
        if (job !== j) return;
        fallback.open(next);
        fallback.push(line.text);
        fallback.close();
      });
  };

  const cancel = () => {
    if (job) {
      job.stopFetching.abort();
      if (job.source) {
        job.source.onended = null;
        job.source.stop();
      }
      job = null;
    }
    fallback.cancel();
  };

  return {
    available: typeof AudioContext !== "undefined",
    unlock() {
      ctx ??= new AudioContext();
      void ctx.resume();
      fallback.unlock();
    },
    open(onDone) {
      cancel();
      ctx ??= new AudioContext();
      job = { lines: [], closed: false, playing: false, onDone, stopFetching: new AbortController(), source: null };
    },
    push(sentence) {
      if (!job) return;
      const audio = render(sentence, job.stopFetching.signal);
      audio.catch(() => {}); // handled when its turn comes to play
      job.lines.push({ text: sentence, audio });
      pump(job);
    },
    close() {
      if (!job) return;
      job.closed = true;
      pump(job);
    },
    cancel,
  };
}

export function createBrowserSpeaker(): Speaker {
  const synth = window.speechSynthesis;
  let voice: SpeechSynthesisVoice | null = null;
  let queue: string[] = [];
  let closed = false;
  let busy = false;
  let reply = 0; // bumped on every open and cancel, so a late callback can't act on a dead reply
  let onDone = () => {};

  const pickVoice = () => {
    if (!synth) return;
    const voices = synth.getVoices();
    if (!voices.length) return;
    const lang = (navigator.language || "en-US").toLowerCase();
    // Prefer a natural-sounding local voice in the user's language.
    const preferred = [
      /natural/i, /neural/i, /premium/i, /enhanced/i, /Google US English/i, /Samantha/i, /Aria/i, /Jenny/i,
    ];
    const inLang = voices.filter((v) => v.lang.toLowerCase().startsWith(lang.slice(0, 2)));
    const pool = inLang.length ? inLang : voices;
    for (const re of preferred) {
      const hit = pool.find((v) => re.test(v.name));
      if (hit) {
        voice = hit;
        return;
      }
    }
    voice = pool[0];
  };

  if (synth) {
    pickVoice();
    synth.onvoiceschanged = pickVoice;
  }

  const next = () => {
    if (busy) return;
    const text = queue.shift();
    if (text === undefined) {
      if (closed) {
        closed = false;
        onDone();
      }
      return;
    }
    if (!synth) return next();
    const mine = reply;
    busy = true;
    const u = new SpeechSynthesisUtterance(text);
    if (voice) u.voice = voice;
    // Some engines never fire onend (or audio is unavailable); never let
    // that trap the screen in "speaking". Budget about 70 ms per character.
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(guard);
      if (mine !== reply) return;
      busy = false;
      next();
    };
    const guard = setTimeout(finish, 2000 + text.length * 70);
    u.onend = finish;
    u.onerror = finish;
    synth.speak(u);
  };

  const cancel = () => {
    reply += 1;
    queue = [];
    closed = false;
    busy = false;
    synth?.cancel();
  };

  return {
    available: Boolean(synth),
    unlock() {},
    open(done) {
      cancel();
      onDone = done;
    },
    push(sentence) {
      queue.push(sentence);
      next();
    },
    close() {
      closed = true;
      next();
    },
    cancel,
  };
}
