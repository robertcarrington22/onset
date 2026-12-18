// Glass on moving water: the tiles Today, Practice and Progress are made of. Lit
// from the top left, with no colour of its own. One bright tile a screen at most.
import * as Haptics from "expo-haptics";
import { Children, type ReactNode } from "react";
import { Platform, Pressable, Text, View, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { face, useCalm, useFlow, useFrame } from "@/flow";
import { strongFace } from "@/theme";
import { fitWord, grown, growth } from "@/type-size";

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

export function Tile({ label, onPress, bright, round = 30, style, children }: { label?: string; onPress?: () => void; bright?: boolean; round?: number; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const look: StyleProp<ViewStyle> = [{ overflow: "hidden" }, glassy(bright, round), style];
  if (!onPress) return <View accessible={Boolean(label)} accessibilityLabel={label} style={look}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => { feel(); onPress(); }} style={({ pressed }) => [look, { transform: [{ scale: pressed ? 0.985 : 1 }], opacity: pressed ? 0.9 : 1 }]}>
      {children}
    </Pressable>
  );
}

// Two tiles side by side, as tall as each other. With large text, one under the other.
export function Pair({ children, gap = 12 }: { children: ReactNode; gap?: number }) {
  const f = useFrame();
  return (
    <View style={{ flexDirection: f.large ? "column" : "row", gap }}>
      {Children.map(children, (x) => (x ? <View style={f.large ? null : { flex: 1 }}>{x}</View> : null))}
    </View>
  );
}

// Words on glass. Wide is how much room they have across, so the longest one fits, and
// cap holds down the few that sit in something that can't grow, like a graph's labels.
export function T({ children, size = 17, color, strong, big, lines, center, wide, cap, style }: { children: ReactNode; size?: number; color?: string; strong?: boolean; big?: boolean; lines?: number; center?: boolean; wide?: number; cap?: number; style?: StyleProp<TextStyle> }) {
  const c = useFlow();
  const f = useFrame();
  const plain = big ? size * Math.min(1, f.tall + 0.08) : size;
  const want = grown(plain, f.text, cap ?? growth(plain));
  const px = typeof children === "string" || typeof children === "number" ? fitWord(String(children), want, wide ?? f.width - 80) : want;
  return (
    <Text
      numberOfLines={lines}
      allowFontScaling={false}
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
    <View style={{ minHeight: 42, paddingHorizontal: 17, paddingVertical: 8, borderRadius: 21, justifyContent: "center", backgroundColor: dark ? "#0E6E7E" : c.button }}>
      <T size={16} strong color={dark ? "#FFFFFF" : c.onButton} center>{title}</T>
    </View>
  );
}

// A row in a list of glass: what it is, and a quieter line under it.
export function GlassRow({ title, sub, onPress, label, tall = 72 }: { title: string; sub?: string; onPress?: () => void; label?: string; tall?: number }) {
  return (
    <Tile label={label ?? (sub ? `${title}. ${sub}` : title)} onPress={onPress} round={26} style={{ minHeight: tall, justifyContent: "center", paddingHorizontal: 20, paddingVertical: 12 }}>
      <T size={18} strong>{title}</T>
      {sub ? <T size={16}>{sub}</T> : null}
    </Tile>
  );
}

// Two to six choices in one piece of glass.
export function Choice<K extends string | number>({ label, options, value, onChange, names }: { label: string; options: readonly (readonly [K, string])[]; value: K; onChange: (v: K) => void; names?: Partial<Record<K, string>> }) {
  const c = useFlow();
  const f = useFrame();
  // Short names wrap to three across, or two. Longer ones get a line each.
  const row: ViewStyle = !f.large ? { flex: 1 } : options.length > 4 ? { width: f.huge ? "50%" : "33.33%" } : { width: "100%" };
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={[{ flexDirection: "row", flexWrap: f.large ? "wrap" : "nowrap", padding: 4 }, glassy(false, 28)]}>
      {options.map(([k, title]) => {
        const on = k === value;
        return (
          <Pressable key={k} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={names?.[k] ?? title} onPress={() => { feel(); onChange(k); }} style={[row, { minHeight: 44, paddingVertical: 4, alignItems: "center", justifyContent: "center" }]}>
            {on ? <Animated.View entering={FadeIn.duration(220)} style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, borderRadius: 24, backgroundColor: c.water.stone }} /> : null}
            <T size={options.length > 4 ? 15 : 17} strong color={on ? c.stoneInk : c.on} wide={f.large && options.length > 4 ? (f.width - 60) / (f.huge ? 2 : 3) : undefined} center>{title}</T>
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
