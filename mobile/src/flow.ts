// The flow theme: its colours, and where the water goes on each screen. Heights
// are on an 844 tall screen and stretch to fit the phone.
import { useEffect, useMemo, useState } from "react";
import { AccessibilityInfo, useColorScheme, useWindowDimensions } from "react-native";
import { useStore } from "@/store";
import type { Palette, Scene, Stone } from "@/water/sim";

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

// Turns a spot on the 390 by 844 design into one on this phone.
export function useFrame() {
  const { width, height } = useWindowDimensions();
  return useMemo(() => {
    const k = width / 390;
    const y = (v: number) => (v / 844) * height;
    return { k, y, x: (v: number) => v * k, width, height, tall: height / 844 };
  }, [width, height]);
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
const GONE = [900, 900, 900, 900, 900, 900];
const level = (y: number) => [y - 34, y - 15, y, y + 150, y + 300, y + 620];
const BUTTON: Scene["rock"] = [195, 726, 171, 50];

export type Place = "today" | "done" | "run" | "river" | "word" | "hardword" | "feel" | "widened" | "close";

const PLACES: Record<Place, Omit<Scene, "name">> = {
  today: { levels: level(288), clear: [500, 570], rock: [195, 548, 171, 42] },
  done: { levels: level(330), clear: [560, 640] },
  run: { levels: DEEP, clear: [650, 705], rock: BUTTON },
  river: { levels: DEEP, clear: [218, 290], down: true },
  word: { levels: level(262), clear: [570, 640], rock: BUTTON },
  hardword: { levels: level(262), clear: [570, 640], rock: BUTTON, steep: 0.184 },
  feel: { levels: [190, 148, 352, 572, 572, 556], clear: [742, 800] },
  close: { levels: DEEP, clear: [380, 480], rock: BUTTON },
  widened: { levels: GONE, clear: [900, 960], stream: { from: 8, spread: 104, x: 345, reach: 360, wait: 0.95 } },
};

// The same scene on this phone, in the water's own units: 390 wide, any height.
export function useScene(place: Place, stones?: Stone[]): Scene {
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
      stones: stones?.map((s) => ({ ...s, y: s.y * f })),
      stream: p.stream ? { ...p.stream, from: p.stream.from * f, reach: p.stream.reach * f } : null,
    };
  }, [place, stones, width, height]);
}

// How much water there is, from everything said out loud. It only widens.
const SIZES: [number, string][] = [[0, "spring"], [40, "creek"], [120, "river"], [400, "lake"], [1200, "sea"]];
export const waterSize = (lines: number) => SIZES.filter(([n]) => lines >= n).pop()![1];
