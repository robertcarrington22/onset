// The browser build has no microphone, so the line follows a made-up voice: a
// few syllables, some louder than others. The maths is the phone's.
import { useEffect, useRef } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { at, BUCKET, hear, makeLine, roll } from "@/voice-line";

const SPEED = 180;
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
    const frame = (now: number) => {
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60;
      last = now;
      for (const until = (last / 1000) % 1e6; t < until; t += BUCKET) {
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
      cancelAnimationFrame(raf);
      canvas.remove();
    };
  }, [color]);
  return <View ref={host} style={[StyleSheet.absoluteFill, style]} accessible accessibilityLabel="Your voice" />;
}
