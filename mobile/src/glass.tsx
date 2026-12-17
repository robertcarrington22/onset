// Glass on moving water: the tiles Today, Practice and Progress are made of. Lit
// from the top left, with no colour of its own. One bright tile a screen at most.
import * as Haptics from "expo-haptics";
import type { ReactNode } from "react";
import { Platform, Pressable, Text, View, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { face, useCalm, useFlow, useFrame } from "@/flow";
import { strongFace } from "@/theme";

const BODY: TextStyle = { fontFamily: Platform.OS === "ios" ? "System" : "SourceSans3_400Regular" };
const CLEAR: ViewStyle = {
  backgroundColor: "rgba(255,255,255,0.13)",
  boxShadow: "inset 0 0 0 0.5px rgba(255,255,255,0.14), inset 1px 1.5px 0.5px rgba(255,255,255,0.4), inset -1px -1px 0.5px rgba(255,255,255,0.14), 0 10px 26px rgba(3,30,36,0.14)",
};
const BRIGHT: ViewStyle = { backgroundColor: "rgba(246,252,251,0.94)", boxShadow: "0 10px 26px rgba(3,30,36,0.16)" };
export const glassy = (bright?: boolean, round = 30): ViewStyle => ({ ...(bright ? BRIGHT : CLEAR), borderRadius: round, borderCurve: "continuous" });

const feel = () => {
  if (Platform.OS === "ios") void Haptics.selectionAsync().catch(() => {});
};

// Where a tile sits on the 390 by 844 design. Left out, it takes its place in a list.
export type Spot = { x: number; y: number; w: number; h: number };

export function Tile({ at, label, onPress, bright, round = 30, style, children }: { at?: Spot; label?: string; onPress?: () => void; bright?: boolean; round?: number; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const f = useFrame();
  const place: ViewStyle = at ? { position: "absolute", left: f.x(at.x), top: f.y(at.y), width: f.x(at.w), height: f.y(at.h) } : {};
  const look: StyleProp<ViewStyle> = [{ overflow: "hidden" }, glassy(bright, round), style];
  if (!onPress) return <View accessible={Boolean(label)} accessibilityLabel={label} style={[place, look]}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => { feel(); onPress(); }} style={({ pressed }) => [place, look, { transform: [{ scale: pressed ? 0.985 : 1 }], opacity: pressed ? 0.9 : 1 }]}>
      {children}
    </Pressable>
  );
}

export function T({ children, size = 17, color, strong, big, lines, center, style }: { children: ReactNode; size?: number; color?: string; strong?: boolean; big?: boolean; lines?: number; center?: boolean; style?: StyleProp<TextStyle> }) {
  const c = useFlow();
  const f = useFrame();
  const px = big ? size * Math.min(1, f.tall + 0.08) : size;
  return (
    <Text
      numberOfLines={lines}
      maxFontSizeMultiplier={big ? 1.1 : 1.25}
      style={[big ? { fontFamily: face.big, letterSpacing: px > 30 ? -0.028 * px : -0.3 } : strong ? strongFace : BODY, { fontSize: px, lineHeight: px * (big ? 1.14 : 1.3), color: color ?? c.on, textAlign: center ? "center" : undefined }, style]}
    >
      {children}
    </Text>
  );
}

// A filled pill inside a tile. The whole tile is the button, so this only shows it.
export function Pill({ title, dark }: { title: string; dark?: boolean }) {
  const c = useFlow();
  return (
    <View style={{ height: 42, paddingHorizontal: 17, borderRadius: 21, justifyContent: "center", backgroundColor: dark ? "#0E6E7E" : c.button }}>
      <T size={16} strong color={dark ? "#FFFFFF" : c.onButton} lines={1}>{title}</T>
    </View>
  );
}

// A row in a list of glass: what it is, and a quieter line under it.
export function GlassRow({ title, sub, onPress, label, tall = 72 }: { title: string; sub?: string; onPress?: () => void; label?: string; tall?: number }) {
  const c = useFlow();
  return (
    <Tile label={label ?? (sub ? `${title}. ${sub}` : title)} onPress={onPress} round={26} style={{ minHeight: tall, justifyContent: "center", paddingHorizontal: 20, paddingVertical: 12 }}>
      <T size={18} strong>{title}</T>
      {sub ? <T size={16} color={c.on2}>{sub}</T> : null}
    </Tile>
  );
}

// Two to six choices in one piece of glass.
export function Choice<K extends string | number>({ label, options, value, onChange, names }: { label: string; options: readonly (readonly [K, string])[]; value: K; onChange: (v: K) => void; names?: Partial<Record<K, string>> }) {
  const c = useFlow();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={[{ flexDirection: "row", padding: 4 }, glassy(false, 28)]}>
      {options.map(([k, title]) => {
        const on = k === value;
        return (
          <Pressable key={k} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={names?.[k] ?? title} onPress={() => { feel(); onChange(k); }} style={{ flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center" }}>
            {on ? <Animated.View entering={FadeIn.duration(220)} style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, borderRadius: 24, backgroundColor: c.water.stone }} /> : null}
            <T size={options.length > 4 ? 15 : 17} strong color={on ? c.stoneInk : c.on} lines={1}>{title}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

// How a page's words come in: just behind the water, all at once.
export function Arrive({ children, wait = 120, style }: { children: ReactNode; wait?: number; style?: StyleProp<ViewStyle> }) {
  const calm = useCalm();
  return <Animated.View entering={calm ? undefined : FadeIn.duration(420).delay(wait)} pointerEvents="box-none" style={style}>{children}</Animated.View>;
}
