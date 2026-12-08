import { Platform, useColorScheme } from "react-native";
import type { TextStyle } from "react-native";

// Tokens from the Foundations page of the Figma file. Figma's Starter plan holds
// one mode per collection, so the dark values live only here.
const light = {
  bg: "#F5F3EE",
  paper: "#FCFBF8",
  ink: "#182126",
  ink2: "#3A454C",
  muted: "#5A656C",
  line: "#DDD9D0",
  accent: "#0E6E7E",
  onAccent: "#FFFFFF",
  accentSoft: "#DCECEC",
  warm: "#7D5110",
  warmSoft: "#F3E8D3",
  sys: "#A03A2C", // real system failures only, never speech
  sysSoft: "#F7DFDA",
};

const dark: typeof light = {
  bg: "#101517",
  paper: "#171D20",
  ink: "#E7EAEA",
  ink2: "#C4CCCF",
  muted: "#97A3A9",
  line: "#2B3438",
  accent: "#5FBCCB",
  onAccent: "#0B2328",
  accentSoft: "#163338",
  warm: "#E0A44A",
  warmSoft: "#33270F",
  sys: "#E58B7D",
  sysSoft: "#3B1E19",
};

export type Tokens = typeof light;

export function useTokens(): Tokens {
  return useColorScheme() === "dark" ? dark : light;
}

export const space = { gutter: 22, sm: 8, md: 14, lg: 22 };
export const radius = { button: 14, chip: 999, block: 12 };
export const size = { primary: 56, secondary: 48, quiet: 46, target: 44 };

const ios = Platform.OS === "ios";
const display = "Fraunces_600SemiBold";
const mono = "IBMPlexMono_500Medium";

// Fraunces stays as the voice of the app. Everything you read and tap is set in
// the phone's own font on iPhone, so it sizes and reads like the rest of iOS.
const body: TextStyle = ios ? { fontFamily: "System", fontWeight: "400" } : { fontFamily: "SourceSans3_400Regular" };
export const strongFace: TextStyle = ios ? { fontFamily: "System", fontWeight: "600" } : { fontFamily: "SourceSans3_600SemiBold" };

export const text = {
  heading: { fontFamily: display, fontSize: 29, lineHeight: 33.6, letterSpacing: -0.3 },
  section: { fontFamily: display, fontSize: 20, lineHeight: 24 },
  spoken: { fontFamily: display, fontSize: 21, lineHeight: 27.5 },
  said: { fontFamily: display, fontSize: 18.5, lineHeight: 24 },
  body: { ...body, fontSize: 17, lineHeight: 25.5 },
  strong: { ...strongFace, fontSize: 17, lineHeight: 23 },
  small: { ...body, fontSize: 15, lineHeight: 21 },
  button: { ...strongFace, fontSize: 17, lineHeight: 22 },
  label: { fontFamily: mono, fontSize: 11.5, lineHeight: 15, letterSpacing: 0.8, textTransform: "uppercase" },
} satisfies Record<string, TextStyle>;
