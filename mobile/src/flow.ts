// The flow theme: its colours, and where the water goes on each screen. Heights
// are on an 844 tall screen and stretch to fit the phone.
import { useEffect, useMemo, useState } from "react";
import { AccessibilityInfo, useColorScheme, useWindowDimensions } from "react-native";
import { useStore } from "@/store";
import type { Palette, Scene } from "@/water/sim";

const light = {
  bg: "#EEF5F5", ink: "#10262B", ink2: "#43575C", tint: "#0E6E7E",
  on: "#FFFFFF", on2: "#E1F0F1", button: "#FFFFFF", onButton: "#0A4A56",
  glass: "rgba(255, 255, 255, 0.7)", glassOn: "rgba(255, 255, 255, 0.18)",
  stoneInk: "#10262B", bar: "rgba(255, 255, 255, 0.9)", dark: false,
  water: { layers: ["#C5E0E2", "#6FB2BB", "#0E6E7E", "#0B6271", "#085463", "#064653"], stone: "#E9F0EE" } as Palette,
};
const dark: typeof light = {
  bg: "#061113", ink: "#EAF2F2", ink2: "#A9BABD", tint: "#86D3DD",
  on: "#FFFFFF", on2: "#D3E7E9", button: "#EAF5F5", onButton: "#0A3A44",
  glass: "rgba(40, 62, 68, 0.75)", glassOn: "rgba(255, 255, 255, 0.18)",
  stoneInk: "#0B1E22", bar: "rgba(20, 38, 43, 0.86)", dark: true,
  water: { layers: ["#12343B", "#17505B", "#0D4F5C", "#0A4450", "#083943", "#062E37"], stone: "#C9D6D6" } as Palette,
};

export type Flow = typeof light;
export const useFlow = (): Flow => (useColorScheme() === "dark" ? dark : light);

export const face = { big: "HankenGrotesk_500Medium", strong: "HankenGrotesk_600SemiBold" };

// Turns a spot on the 390 by 844 design into one on this phone, at its text size.
export function useFrame() {
  const { width, height, fontScale } = useWindowDimensions();
  return useMemo(() => {
    const k = width / 390;
    const y = (v: number) => (v / 844) * height;
    // With large text, things side by side go one under the other. With the largest,
    // pages that hold still become pages that scroll.
    return { k, y, x: (v: number) => v * k, width, height, tall: height / 844, text: fontScale, large: fontScale / k > 1.2, huge: fontScale > 1.5, tight: fontScale > 1.5 || (fontScale / k > 1.2 && height < 760) };
  }, [width, height, fontScale]);
}

// Reduced motion, from the phone or from Onset's own setting.
export function useCalm() {
  const mine = useStore((s) => s.reduceMotion);
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setPhone).catch(() => {});
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setPhone);
    return () => sub.remove();
  }, []);
  return mine || phone;
}

const DEEP = [-320, -300, -280, 90, 330, 560];
const level = (y: number) => [y - 34, y - 15, y, y + 150, y + 300, y + 620];
const BUTTON: Scene["rock"] = [195, 726, 171, 50];

export type Place = "today" | "run" | "sea" | "them" | "mind" | "word" | "hardword" | "swap" | "result" | "still";

const PLACES: Record<Place, Omit<Scene, "name">> = {
  today: { levels: [178, 196, 210, 372, 500, 640], clear: [560, 640], rise: 70, keen: 0.5 },
  sea: { levels: DEEP, clear: [180, 240], keen: 0.4 },
  them: { levels: level(470), clear: [700, 770], keen: 0.6, rock: BUTTON },
  mind: { levels: [-420, -400, -380, -360, -340, -320], clear: [700, 780], keen: 0.4 },
  still: { levels: [-420, -400, -380, -360, -340, -320], clear: [780, 844], keen: 0.12 }, // behind lists and long text
  result: { levels: [222, 240, 254, 412, 425, 438], clear: [650, 710], rise: 64, rock: BUTTON },
  run: { levels: DEEP, clear: [650, 705], rock: BUTTON },
  word: { levels: level(262), clear: [570, 640], rock: BUTTON },
  hardword: { levels: level(262), clear: [570, 640], rock: BUTTON, steep: 0.184 },
  swap: { levels: DEEP, clear: [380, 480], rock: BUTTON },
};

// The same scene on this phone, in the water's own units: 390 wide, any height.
export function useScene(place: Place): Scene {
  const { width, height } = useWindowDimensions();
  return useMemo(() => {
    const p = PLACES[place];
    const f = height / (width / 390) / 844;
    return {
      ...p,
      name: place,
      levels: p.levels.map((v) => v * f),
      clear: [p.clear[0] * f, p.clear[1] * f],
      rock: p.rock ? [p.rock[0], p.rock[1] * f, p.rock[2], p.rock[3] * f] : null,
      stream: null,
    };
  }, [place, width, height]);
}

// The check-in's scale is the water itself: flat, and higher for more.
export const askY = (v: number) => 566 - v * 23;
export function useAskScene(v: number): Scene {
  const { width, height } = useWindowDimensions();
  return useMemo(() => {
    const f = height / (width / 390) / 844;
    const y = askY(v);
    return { name: `ask${v}`, levels: [y - 54, y - 35, y - 20, y + 130, y + 270, y + 420].map((n) => n * f), clear: [600 * f, 670 * f], rise: 0, rock: [195, 726 * f, 171, 50 * f], stones: undefined, stream: null };
  }, [v, width, height]);
}
