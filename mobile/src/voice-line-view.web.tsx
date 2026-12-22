// In the browser the line follows this computer's microphone, with the phone's
// maths. Only the line listens: nothing is recorded, kept or sent, and the mic
// closes when the line leaves the screen. A browser with no microphone at all
// (the screenshot checks) gets a made-up voice instead. A microphone that was
// refused gets a flat line, so the line never moves unless it is hearing something.
import { useEffect, useRef } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { at, BUCKET, hear, makeLine, makePeaks, peaks, roll } from "@/voice-line";

export const LINE_KEY = "onset.line.status";
const SPEED = 180;
const WINDOW = 4096; // samples the browser holds for us, about 85 ms

type Ear = { take: () => number[]; close: () => void };

// Opens the mic with the browser's echo and gain processing off, as the phone does.
async function openEar(): Promise<Ear> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  const audio = new AudioContext();
  const tap = audio.createAnalyser();
  tap.fftSize = WINDOW;
  audio.createMediaStreamSource(stream).connect(tap);
  void audio.resume().catch(() => {});
  const held = new Float32Array(WINDOW);
  const state = makePeaks(audio.sampleRate);
  let read = audio.currentTime;
  return {
    // Everything heard since the last call, each sample once.
    take: () => {
      const fresh = Math.min(WINDOW, Math.round((audio.currentTime - read) * audio.sampleRate));
      if (fresh <= 0) return [];
      read = audio.currentTime;
      tap.getFloatTimeDomainData(held);
      return peaks(state, held, WINDOW - fresh);
    },
    close: () => {
      stream.getTracks().forEach((t) => t.stop());
      void audio.close().catch(() => {});
    },
  };
}

const SAMPLE = [[0.9, 0.3, 1], [1.3, 0.14, 0.4], [1.5, 0.3, 0.7], [1.95, 0.26, 0.5], [2.3, 0.14, 0.3], [2.5, 0.42, 0.8], [4.1, 0.3, 2]];

export function VoiceLine({ color, style }: { color: string; style?: StyleProp<ViewStyle> }) {
  const host = useRef<View>(null);
  useEffect(() => {
    const el = host.current as unknown as HTMLElement;
    const canvas = document.createElement("canvas");
    const box = el.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = box.width * dpr;
    canvas.height = box.height * dpr;
    Object.assign(canvas.style, { width: "100%", height: "100%", maskImage: "linear-gradient(90deg, transparent, #000 34%)" });
    el.appendChild(canvas);
    const g = canvas.getContext("2d")!;
    g.scale(dpr, dpr);
    Object.assign(g, { strokeStyle: color, lineWidth: 1.6, lineJoin: "round" });
    const line = makeLine(0.05);
    let t = 0, last = 0, raf = 0;
    let ear: Ear | null = null, gone = false;
    let source: "waiting" | "mic" | "sample" | "flat" = "waiting";
    const opened = navigator.mediaDevices ? openEar() : Promise.reject(new Error("no microphone"));
    opened.then(
      (e) => {
        if (gone) return e.close();
        ear = e;
        source = "mic";
      },
      (err) => {
        source = err?.name === "NotAllowedError" || err?.name === "SecurityError" ? "flat" : "sample";
      },
    );
    const frame = (now: number) => {
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60;
      last = now;
      if (ear) hear(line, ear.take());
      for (const until = (last / 1000) % 1e6; source === "sample" && t < until; t += BUCKET) {
        if (until - t > 1) t = until - 1;
        const s = SAMPLE.reduce((v, [from, long, loud]) => { const u = (t % 5.5) - from; return u > 0 && u < long ? loud * Math.sin((u / long) * Math.PI) ** 0.5 : v; }, 0);
        hear(line, [0.05 * s * (0.8 + 0.2 * Math.random()) + 0.0004, -0.042 * s * (0.8 + 0.2 * Math.random()) - 0.0004]);
      }
      roll(line, dt);
      const w = box.width, h = box.height / 2, step = (SPEED * BUCKET) / 2, newest = Math.floor(line.shown);
      g.clearRect(0, 0, w, h * 2);
      g.beginPath();
      for (let n = newest, x = w - (line.shown - newest) * step; x > -step; x -= step, n--) g.lineTo(x, h - (h - 2) * at(line, n));
      g.stroke();
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      gone = true;
      ear?.close();
      cancelAnimationFrame(raf);
      canvas.remove();
    };
  }, [color]);
  return <View ref={host} style={[StyleSheet.absoluteFill, style]} accessible accessibilityLabel="Your voice" />;
}
