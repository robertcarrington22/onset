import { createContext, use } from "react";
import { Platform, useColorScheme } from "react-native";
import type { TextStyle } from "react-native";

// Three surfaces. Pages are glass on deep water, so their tokens are white on it, in
// light and dark alike. Sheets and the system tab bar follow the phone's appearance.
const water = {
  bg: "#085463",
  paper: "rgba(255, 255, 255, 0.12)",
  ink: "#FFFFFF",
  ink2: "#EAF4F5",
  muted: "#D9EAEC",
  line: "rgba(255, 255, 255, 0.2)",
  accent: "#FFFFFF",
  onAccent: "#0A4A56",
  accentSoft: "rgba(255, 255, 255, 0.2)",
  picked: "#EFF8F8", // the one that's chosen, lit up
  onPicked: "#10262B",
  toggle: "#5FD3C0",
  warm: "#FFDDA8",
  warmSoft: "rgba(255, 214, 150, 0.2)",
  sys: "#FFD0C7", // real system failures only, never speech
  sysSoft: "rgba(255, 150, 130, 0.22)",
};

const light: typeof water = {
  bg: "#EEF3F3",
  paper: "#FFFFFF",
  ink: "#10262B",
  ink2: "#2F4449",
  muted: "#4D6166",
  line: "#D5E0E1",
  accent: "#0E6E7E",
  onAccent: "#FFFFFF",
  accentSoft: "#D8EAEC",
  picked: "#D8EAEC",
  onPicked: "#10262B",
  toggle: "#0E6E7E",
  warm: "#7D5110",
  warmSoft: "#F3E8D3",
  sys: "#A03A2C",
  sysSoft: "#F7DFDA",
};

const dark: typeof water = {
  bg: "#14252A",
  paper: "#1D3238",
  ink: "#EAF2F2",
  ink2: "#CBD9DB",
  muted: "#A9BABD",
  line: "#2E464D",
  accent: "#86D3DD",
  onAccent: "#0A2A31",
  accentSoft: "#24434B",
  picked: "#24434B",
  onPicked: "#EAF2F2",
  toggle: "#3E9EAD",
  warm: "#E0A44A",
  warmSoft: "#33270F",
  sys: "#E58B7D",
  sysSoft: "#3B1E19",
};

export type Tokens = typeof water;

// What a sheet or the tab bar uses.
export const useSheetTokens = (): Tokens => (useColorScheme() === "dark" ? dark : light);

// Which surface the pieces inside are sitting on. Nothing set means water.
export const Surface = createContext<Tokens | null>(null);
export const useTokens = (): Tokens => use(Surface) ?? water;

export const space = { gutter: 22, sm: 8, md: 14, lg: 22 };
export const radius = { button: 24, chip: 999, block: 26 };
export const size = { primary: 64, secondary: 52, quiet: 46, target: 44 };

const ios = Platform.OS === "ios";
const display = "HankenGrotesk_500Medium";

// One face for headings and spoken lines, the same as on the water. Everything you read and tap is set in
// the phone's own font on iPhone, so it sizes and reads like the rest of iOS.
const body: TextStyle = ios ? { fontFamily: "System", fontWeight: "400" } : { fontFamily: "SourceSans3_400Regular" };
export const strongFace: TextStyle = ios ? { fontFamily: "System", fontWeight: "600" } : { fontFamily: "SourceSans3_600SemiBold" };

export const text = {
  heading: { fontFamily: display, fontSize: 40, lineHeight: 44, letterSpacing: -1 },
  section: { fontFamily: display, fontSize: 23, lineHeight: 27, letterSpacing: -0.4 },
  spoken: { fontFamily: display, fontSize: 22, lineHeight: 28, letterSpacing: -0.3 },
  said: { fontFamily: display, fontSize: 19, lineHeight: 25, letterSpacing: -0.2 },
  body: { ...body, fontSize: 17, lineHeight: 25.5 },
  strong: { ...strongFace, fontSize: 17, lineHeight: 23 },
  small: { ...body, fontSize: 15, lineHeight: 21 },
  button: { ...strongFace, fontSize: 18, lineHeight: 23 },
  label: { ...strongFace, fontSize: 15, lineHeight: 20 },
} satisfies Record<string, TextStyle>;
