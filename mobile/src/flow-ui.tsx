// The pieces the flow screens are built from: big words that drift in, round
// glass buttons, and the one large button at the bottom.
import { GlassView, isLiquidGlassAvailable } from "expo-glass-effect";
import * as Haptics from "expo-haptics";
import type { ReactNode } from "react";
import { Platform, Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import Animated, { Easing, FadeIn, FadeInRight, FadeOut, FadeOutLeft, ReduceMotion } from "react-native-reanimated";
import { face, useFlow, useFrame } from "@/flow";
import { strongFace, useSheetTokens } from "@/theme";
import { fitLine, fitSize, fitWord, flow, grown, READING } from "@/type-size";
import { Icon, type IconName } from "@/ui";

const IOS = Platform.OS === "ios";
const GLASS = IOS && isLiquidGlassAvailable();
const DRIFT = Easing.bezier(0.22, 0.8, 0.3, 1);

// Short lines are big and long ones still fit above the voice line.
export const lineSize = (text: string) => (text.length <= 30 ? 60 : text.length <= 46 ? 50 : text.length <= 72 ? 40 : text.length <= 130 ? 31 : 25);

// A heading that arrives a word at a time, carried in from the right. VoiceOver
// reads it as one. Without a top it takes its place in a column. With room, a height
// on the design, all of it fits in that, at any text size.
export function Big({ children, color, size = 60, top, room, calm, wait = 180, style }: { children: string; color: string; size?: number; top?: number; room?: number; calm: boolean; wait?: number; style?: StyleProp<ViewStyle> }) {
  const f = useFrame();
  const plain = size * Math.min(1, f.tall + 0.06) * Math.min(1.1, f.k);
  const across = Number(StyleSheet.flatten(style)?.width ?? f.x(342));
  const want = grown(plain, f.text);
  const px = room ? fitSize(children, want, across, f.y(room), size > 40 ? 1.05 : 1.22) : fitWord(children, want, across);
  const type: TextStyle = { fontFamily: face.big, fontSize: px, lineHeight: px * (size > 40 ? 1.05 : 1.22), letterSpacing: size > 40 ? -0.026 * px : -0.3, color };
  return (
    <Animated.View
      key={children}
      accessible
      accessibilityRole="header"
      accessibilityLabel={children.replace(/\n/g, " ")}
      exiting={calm ? undefined : FadeOutLeft.duration(170)}
      pointerEvents="none"
      style={[top === undefined ? null : { position: "absolute", left: f.x(24), top: f.y(top) }, { width: f.x(342) }, style]}
    >
      {flow(children, px, across).split("\n").map((row, r, rows) => {
        const before = rows.slice(0, r).join(" ").split(" ").filter(Boolean).length;
        return (
          <View key={r} style={{ flexDirection: "row", flexWrap: "wrap" }}>
            {row.split(" ").map((word, i, all) => (
              <Animated.Text
                key={i}
                allowFontScaling={false}
                entering={calm ? undefined : FadeInRight.duration(620).delay(wait + Math.min(before + i, 14) * 60).easing(DRIFT).reduceMotion(ReduceMotion.Never)}
                style={type}
              >
                {word + (i < all.length - 1 ? " " : "")}
              </Animated.Text>
            ))}
          </View>
        );
      })}
    </Animated.View>
  );
}

// Everything else on a screen fades in just behind the words.
export function Soft({ children, wait = 160, style }: { children: ReactNode; wait?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <Animated.View entering={FadeIn.duration(420).delay(wait)} exiting={FadeOut.duration(170)} pointerEvents="box-none" style={style}>
      {children}
    </Animated.View>
  );
}

export function Say({ children, color, top, foot, size = 17, strong, width = 342, left = 24, cap = 1.6, align }: { children: ReactNode; color: string; top?: number; foot?: number; cap?: number; size?: number; strong?: boolean; width?: number; left?: number; align?: "center" }) {
  const f = useFrame();
  return (
    <Text
      maxFontSizeMultiplier={cap}
      style={[strong ? strongFace : { fontFamily: IOS ? "System" : "SourceSans3_400Regular" }, { position: "absolute", left: f.x(left), width: f.x(width), top: top === undefined ? undefined : f.y(top), bottom: foot === undefined ? undefined : f.height - f.y(foot), fontSize: size, lineHeight: size * 1.3, color, textAlign: align }]}
    >
      {children}
    </Text>
  );
}

export function Orb({ label, icon, onPress, left, top, on, size = 44 }: { label: string; icon: IconName; onPress: () => void; left: number; top: number; on?: boolean; size?: number }) {
  const c = useFlow();
  const f = useFrame();
  const ink = on ? c.on : c.ink;
  const shape: ViewStyle = { width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center" };
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4} style={({ pressed }) => ({ position: "absolute", left: f.x(left), top: f.y(top), opacity: pressed ? 0.7 : 1 })}>
      {GLASS ? (
        <GlassView glassEffectStyle={on ? "clear" : "regular"} colorScheme={on ? "dark" : undefined} style={shape}>
          <Icon name={icon} color={ink} size={size / 2} />
        </GlassView>
      ) : (
        <View style={[shape, { backgroundColor: on ? c.glassOn : c.glass }]}>
          <Icon name={icon} color={ink} size={size / 2} />
        </View>
      )}
    </Pressable>
  );
}

// The one button. It stays put while the words behind it change.
// Where a list goes under the button at the bottom, the water closes over it.
export function Floor({ deep = 2 }: { deep?: number }) {
  const c = useFlow();
  const f = useFrame();
  const to = c.water.layers[deep];
  return <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: f.y(176), [Platform.OS === "web" ? "backgroundImage" : "experimental_backgroundImage"]: `linear-gradient(to bottom, ${to}00 0%, ${to}F2 38%, ${to} 100%)` }} />;
}

// Held still it never moves or grows, so its words take what room it has. Inline, in a
// page that scrolls, it grows with them.
export function Primary({ title, onPress, top = 676, height = 100, size = 32, left = 24, width = 342, dim, inline }: { title: string; onPress: () => void; top?: number; height?: number; size?: number; left?: number; width?: number; dim?: boolean; inline?: boolean }) {
  const c = useFlow();
  const f = useFrame();
  const want = grown(size, f.text);
  const px = inline ? fitWord(title, want, f.x(width) - 40) : fitLine(title, Math.min(want, f.y(height) / 1.3), f.x(width) - 40);
  const place: ViewStyle = inline ? { minHeight: f.y(height), paddingVertical: 8 } : { position: "absolute", left: f.x(left), width: f.x(width), top: f.y(top), height: f.y(height) };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: Boolean(dim) }}
      onPress={() => {
        if (dim) return;
        if (IOS) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft).catch(() => {});
        onPress();
      }}
      style={({ pressed }) => ({
        ...place,
        opacity: dim ? 0.5 : 1,
        borderRadius: f.y(height) / 2,
        backgroundColor: c.button,
        alignItems: "center",
        justifyContent: "center",
        transform: [{ scale: pressed ? 0.985 : 1 }],
      })}
    >
      <Animated.Text key={title} entering={FadeIn.duration(300)} allowFontScaling={false} numberOfLines={inline ? undefined : 1} adjustsFontSizeToFit={!inline} style={[strongFace, { fontSize: px, lineHeight: px * 1.2, textAlign: "center", color: c.onButton, paddingHorizontal: 20 }]}>
        {title}
      </Animated.Text>
    </Pressable>
  );
}

// The menu under the three dots, where iOS would put it. Tapping anywhere else shuts it.
export type MenuItem = { title: string; icon: IconName; go: () => void; on?: boolean; off?: boolean };
export function LineMenu({ items, onClose }: { items: MenuItem[]; onClose: () => void }) {
  const f = useFrame();
  const t = useSheetTokens();
  const look: ViewStyle = { borderRadius: 28, borderCurve: "continuous", overflow: "hidden", paddingVertical: 6 };
  const list = items.map((x, i) => (
    <Pressable key={x.title} accessibilityRole="menuitem" accessibilityState={{ disabled: Boolean(x.off), checked: x.on }} disabled={x.off} onPress={x.go} style={({ pressed }) => ({ minHeight: 50, paddingHorizontal: 20, flexDirection: "row", alignItems: "center", gap: 14, opacity: x.off ? 0.35 : pressed ? 0.6 : 1, borderTopWidth: i ? 0.5 : 0, borderTopColor: t.line })}>
      <Icon name={x.icon} color={t.ink} size={22} />
      <Text maxFontSizeMultiplier={1.8} style={{ flex: 1, fontFamily: IOS ? "System" : "SourceSans3_400Regular", fontSize: 17, color: t.ink }}>{x.title}</Text>
      {x.on ? <Icon name="check" color={t.ink} size={20} /> : null}
    </Pressable>
  ));
  return (
    <View accessibilityViewIsModal style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }}>
      <Pressable accessibilityLabel="Close the menu" onPress={onClose} style={{ flex: 1 }} />
      <Animated.View entering={FadeIn.duration(160)} style={{ position: "absolute", right: f.x(16), top: f.y(60) + 52, width: f.large ? f.width - f.x(32) : 244, borderRadius: 28, boxShadow: "0 12px 34px rgba(3, 30, 36, 0.28)" }}>
        {GLASS ? <GlassView glassEffectStyle="regular" style={look}>{list}</GlassView> : <View style={[look, { backgroundColor: t.paper }]}>{list}</View>}
      </Animated.View>
    </View>
  );
}

// A quiet text button on the water.
export function Quiet({ title, onPress, top, color }: { title: string; onPress: () => void; top?: number; color: string }) {
  const f = useFrame();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ ...(top === undefined ? null : { position: "absolute", left: f.x(24), width: f.x(342), top: f.y(top) }), minHeight: 44, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>
      <Text maxFontSizeMultiplier={top === undefined ? READING : 1.6} style={[strongFace, { fontSize: 17, color, textAlign: "center" }]}>
        {title}
      </Text>
    </Pressable>
  );
}
