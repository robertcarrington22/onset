// The line that follows a voice while the mic is on. On the phone it's drawn by
// modules/onset-mic, straight from the microphone.
import { requireNativeView } from "expo";
import { useEffect, useRef, useState, type Ref } from "react";
import type { StyleProp, ViewProps, ViewStyle } from "react-native";
import OnsetMic from "../modules/onset-mic";
import { writeValue } from "@/kv";
import { getState, update } from "@/store";

export const LINE_KEY = "onset.line.status";

type Native = { measured: () => Promise<number> };
const NativeLine = requireNativeView<ViewProps & { usual: number; color: string; ref?: Ref<Native> }>("OnsetMic");

export function VoiceLine({ color, style }: { color: string; style?: StyleProp<ViewStyle> }) {
  const view = useRef<Native>(null);
  const [usual] = useState(() => getState().voiceUsual ?? 0);
  // What their voice measured is kept, so the next run starts at the right scale.
  useEffect(() => {
    const timer = setInterval(() => {
      view.current
        ?.measured()
        .then((v) => {
          const was = getState().voiceUsual ?? 0;
          if (v > 0 && Math.abs(v - was) > was * 0.1) update({ voiceUsual: v });
        })
        .catch(() => {});
    }, 8000);
    return () => {
      clearInterval(timer);
      // What the line followed this time, kept for the Lab page. Builds before 6
      // can't say.
      void OnsetMic.lineStatus?.()
        .then((status) => writeValue(LINE_KEY, JSON.stringify({ ...status, at: Date.now() })))
        .catch(() => {});
    };
  }, []);
  return <NativeLine ref={view} usual={usual} color={color} style={style} pointerEvents="none" accessible accessibilityLabel="Your voice" />;
}
