import * as Haptics from "expo-haptics";
import { GlassView, isLiquidGlassAvailable } from "expo-glass-effect";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SymbolView } from "expo-symbols";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  AccessibilityInfo,
  Alert,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";
import type { SFSymbol } from "sf-symbols-typescript";
import { useStore } from "@/store";
import { useCalm, useFlow, useFrame, useScene } from "@/flow";
import { radius, size, space, strongFace, Surface, text, useSheetTokens, useTokens } from "@/theme";
import { fitWord, grown, growth, READING, Words } from "@/type-size";
import { Water } from "@/water/water";

const IOS = Platform.OS === "ios";
const GLASS = IOS && isLiquidGlassAvailable();

// A light tap for primary actions and a tick for picking an option, the way iOS does it.
const tapFeel = () => {
  if (IOS) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
};
const pickFeel = () => {
  if (IOS) void Haptics.selectionAsync().catch(() => {});
};

export type IconName = "today" | "practice" | "talk" | "progress" | "settings" | "close" | "chevron" | "back" | "up" | "down" | "check" | "mic" | "more" | "play" | "stop" | "plus" | "minus" | "quiet" | "sound" | "moon" | "swap" | "shorter" | "longer" | "hold" | "again" | "keyboard";

const SF: Record<IconName, SFSymbol> = {
  today: "sunrise",
  practice: "waveform",
  talk: "bubble.left.and.bubble.right",
  progress: "chart.bar",
  settings: "gearshape",
  close: "xmark",
  chevron: "chevron.right",
  back: "chevron.left",
  up: "chevron.up",
  down: "chevron.down",
  check: "checkmark",
  mic: "mic",
  more: "ellipsis",
  play: "play.fill",
  stop: "stop.fill",
  plus: "plus",
  minus: "minus",
  quiet: "speaker.slash",
  sound: "speaker.wave.2",
  moon: "moon",
  swap: "arrow.left.arrow.right",
  shorter: "text.badge.minus",
  longer: "text.badge.plus",
  hold: "waveform.path",
  again: "arrow.counterclockwise",
  keyboard: "keyboard",
};

// SF Symbols on iPhone, the app's own drawn icons everywhere else.
export function Icon({ name, color, size: s = 24 }: { name: IconName; color: string; size?: number }) {
  const drawn = <Drawn name={name} color={color} size={s} />;
  if (!IOS) return drawn;
  return <SymbolView name={SF[name]} tintColor={color} size={s * 0.85} weight="medium" fallback={drawn} style={{ width: s, height: s }} />;
}

function Drawn({ name, color, size: s }: { name: IconName; color: string; size: number }) {
  const line = { stroke: color, strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, fill: "none" };
  const paths: Record<IconName, string[]> = {
    today: ["M3 17.5h18M7 17.5a5 5 0 0 1 10 0M12 8.5v-4M5.2 10.7l1.7 1.7M18.8 10.7l-1.7 1.7M8 21h8"],
    practice: ["M4 10v4M8 7v10M12 4v16M16 7v10M20 10v4"],
    talk: ["M4 5h16v11H10l-4 4v-4H4z"],
    progress: ["M5 20v-5M12 20V9M19 20V4"],
    settings: ["M4 7h10M18 7h2M4 17h2M10 17h10"],
    close: ["M6 6l12 12M18 6 6 18"],
    chevron: ["m9 6 6 6-6 6"],
    back: ["m15 6-6 6 6 6"],
    up: ["m6 15 6-6 6 6"],
    down: ["m6 9 6 6 6-6"],
    check: ["m5 12 5 5 9-10"],
    mic: ["M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3z", "M5 11a7 7 0 0 0 14 0M12 18v3"],
    more: ["M5 12h.01M12 12h.01M19 12h.01"],
    play: ["M8 5v14l11-7z"],
    stop: ["M7 7h10v10H7z"],
    plus: ["M12 5v14M5 12h14"],
    minus: ["M5 12h14"],
    quiet: ["M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z", "m16 9.5 5 5M21 9.5l-5 5"],
    sound: ["M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z", "M15.5 9a4.2 4.2 0 0 1 0 6M18.2 6.5a8 8 0 0 1 0 11"],
    moon: ["M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"],
    swap: ["M4 8.5h14l-3.5-3.5M20 15.5H6l3.5 3.5"],
    shorter: ["M5 9h9M5 15h5"],
    longer: ["M4 7h16M4 12h16M4 17h11"],
    hold: ["M3 12h3l2-5 3 11 3-13 2.5 7H21"],
    again: ["M5 12a7 7 0 1 0 2.3-5.2L5 9M5 4.5V9h4.5"],
    keyboard: ["M4 7h16v10H4z", "M7.5 10.5h.01M11 10.5h.01M14.5 10.5h.01M8.5 13.8h7"],
  };
  return (
    <Svg width={s} height={s} viewBox="0 0 24 24">
      {paths[name].map((d) => (
        <Path key={d} d={d} {...line} />
      ))}
      {name === "settings" && (
        <>
          <Circle cx={16} cy={7} r={2} {...line} />
          <Circle cx={8} cy={17} r={2} {...line} />
        </>
      )}
    </Svg>
  );
}

export function H({ children }: { children: ReactNode }) {
  const t = useTokens();
  const f = useFrame();
  const words = typeof children === "string" ? children : "";
  const px = fitWord(words, grown(words.length > 44 ? 32 : 40, f.text), f.width - 2 * space.gutter);
  return (
    <Words accessibilityRole="header" allowFontScaling={false} style={[text.heading, { fontSize: px, lineHeight: px * 1.12, letterSpacing: px * -0.025, color: t.ink, marginTop: 6 }]}>
      {children}
    </Words>
  );
}

export function H2({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const t = useTokens();
  return (
    <Words accessibilityRole="header" style={[text.section, { color: t.ink }, style]}>
      {children}
    </Words>
  );
}

export function Lede({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const t = useTokens();
  return <Words style={[text.body, { color: t.ink2, marginTop: 8 }, style]}>{children}</Words>;
}

export function Muted({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const t = useTokens();
  return <Words style={[text.small, { color: t.muted }, style]}>{children}</Words>;
}

export function Lab({ children, color, style }: { children: ReactNode; color?: string; style?: StyleProp<TextStyle> }) {
  const t = useTokens();
  return <Words style={[text.label, { color: color ?? t.muted }, style]}>{children}</Words>;
}

export function Spoken({ children, allowFontScaling, style }: { children: ReactNode; allowFontScaling?: boolean; style?: StyleProp<TextStyle> }) {
  const t = useTokens();
  return <Words selectable allowFontScaling={allowFontScaling} style={[text.spoken, { color: t.ink }, style]}>{children}</Words>;
}

export function Said({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const t = useTokens();
  return <Words selectable style={[text.said, { color: t.ink }, style]}>{children}</Words>;
}

export function Field(props: TextInputProps & { label?: string }) {
  const t = useTokens();
  const { label, style, ...rest } = props;
  return (
    <View style={{ marginTop: space.md }}>
      {label ? <Words style={[text.strong, { color: t.ink, marginBottom: 6 }]}>{label}</Words> : null}
      <TextInput
        maxFontSizeMultiplier={READING}
        accessibilityLabel={label ?? props.accessibilityLabel}
        placeholderTextColor={t.muted}
        style={[
          text.body,
          {
            color: t.ink,
            backgroundColor: t.paper,
            borderColor: t.line,
            borderWidth: 1,
            borderRadius: radius.button,
            borderCurve: "continuous",
            paddingHorizontal: 18,
            paddingVertical: 14,
            minHeight: 56,
            textAlignVertical: props.multiline ? "top" : "center",
          },
          style,
        ]}
        {...rest}
      />
    </View>
  );
}

export function Btn({
  title,
  kind = "primary",
  onPress,
  disabled,
  style,
}: {
  title: string;
  kind?: "primary" | "secondary" | "quiet";
  onPress?: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTokens();
  const primary = kind === "primary";
  const quiet = kind === "quiet";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled) }}
      onPress={
        disabled || !onPress
          ? undefined
          : () => {
              if (primary) tapFeel();
              onPress();
            }
      }
      style={({ pressed }) => [
        {
          minHeight: primary ? size.primary : quiet ? size.quiet : size.secondary,
          borderRadius: radius.chip,
          alignItems: "center",
          justifyContent: "center",
          paddingHorizontal: 16,
          paddingVertical: 8,
          backgroundColor: primary ? t.accent : quiet ? "transparent" : t.accentSoft,
          opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
          transform: [{ scale: pressed && primary ? 0.985 : 1 }],
        },
        style,
      ]}
    >
      <Words maxFontSizeMultiplier={growth(primary ? 21 : 18) * 0.85} style={[text.button, primary ? { fontSize: 21, lineHeight: 26 } : null, { color: primary ? t.onAccent : quiet ? t.accent : t.ink, textAlign: "center" }]}>{title}</Words>
    </Pressable>
  );
}

export function LinkText({ title, onPress }: { title: string; onPress: () => void }) {
  const t = useTokens();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ minHeight: size.target, justifyContent: "center" }}>
      <Words style={[text.small, strongFace, { color: t.accent }]}>{title}</Words>
    </Pressable>
  );
}

export function Opt({ title, sub, on, onPress }: { title: string; sub?: string; on: boolean; onPress: () => void }) {
  const t = useTokens();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
      onPress={() => {
        pickFeel();
        onPress();
      }}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        minHeight: 62,
        paddingHorizontal: 18,
        paddingVertical: 12,
        borderRadius: radius.button,
        borderCurve: "continuous",
        borderWidth: 1,
        borderColor: on ? t.picked : t.line,
        backgroundColor: on ? t.picked : t.paper,
        marginTop: 10,
      }}
    >
      <View style={{ flex: 1 }}>
        <Words style={[text.strong, { color: on ? t.onPicked : t.ink }]}>{title}</Words>
        {sub ? <Words style={[text.small, { color: on ? t.onPicked : t.muted }]}>{sub}</Words> : null}
      </View>
      {on ? <Icon name="check" color={t.onPicked} size={20} /> : null}
    </Pressable>
  );
}

export function Chip({ title, on, tone, onPress }: { title: string; on?: boolean; tone?: "target"; onPress?: () => void }) {
  const t = useTokens();
  const warm = tone === "target";
  return (
    <Pressable
      accessibilityRole={onPress ? "button" : "text"}
      accessibilityState={onPress ? { selected: Boolean(on) } : undefined}
      disabled={!onPress}
      onPress={
        onPress
          ? () => {
              pickFeel();
              onPress();
            }
          : undefined
      }
      hitSlop={6}
      style={{
        maxWidth: "100%",
        minHeight: 40,
        paddingHorizontal: 16,
        paddingVertical: 4,
        justifyContent: "center",
        borderRadius: radius.chip,
        borderWidth: 1,
        borderColor: warm ? t.warmSoft : on ? t.picked : t.line,
        backgroundColor: warm ? t.warmSoft : on ? t.picked : t.paper,
      }}
    >
      <Words style={[text.small, on ? strongFace : null, { color: warm ? t.warm : on ? t.onPicked : t.ink }]}>{title}</Words>
    </Pressable>
  );
}

export function Chips({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: "row", flexWrap: "wrap", gap: space.sm, marginTop: space.sm }, style]}>{children}</View>;
}

// An on/off setting, with the phone's own switch.
export function Toggle({ title, sub, on, onChange }: { title: string; sub?: string; on: boolean; onChange: (on: boolean) => void }) {
  const t = useTokens();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        minHeight: 60,
        paddingVertical: 10,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: t.line,
      }}
    >
      <View style={{ flex: 1 }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Words style={[text.strong, { color: t.ink }]}>{title}</Words>
        {sub ? <Words style={[text.small, { color: t.muted }]}>{sub}</Words> : null}
      </View>
      <Switch
        accessibilityLabel={title}
        accessibilityHint={sub}
        value={on}
        onValueChange={onChange}
        trackColor={{ true: t.toggle, false: t.line }}
        thumbColor={IOS ? undefined : "#FFFFFF"}
        ios_backgroundColor={t.line}
      />
    </View>
  );
}

export function Row({
  title,
  sub,
  n,
  icon,
  right,
  onPress,
}: {
  title: string;
  sub?: string;
  n?: number;
  icon?: IconName;
  right?: ReactNode;
  onPress?: () => void;
}) {
  const t = useTokens();
  const f = useFrame();
  const below = Boolean(right) && f.large;
  const room = f.width - 2 * space.gutter - 36 - (onPress ? 32 : 0) - (icon || n !== undefined ? 40 : 0);
  const body = (
    <>
      {icon ? <Icon name={icon} color={t.accent} /> : null}
      {n !== undefined ? (
        <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: t.accentSoft, alignItems: "center", justifyContent: "center" }}>
          <Words style={[text.small, strongFace, { color: t.accent, fontVariant: ["tabular-nums"] }]}>{n}</Words>
        </View>
      ) : null}
      <View style={below ? { width: "100%" } : { flex: 1 }}>
        <Words maxFontSizeMultiplier={fitWord(title, 17 * READING, room) / 17} style={[text.strong, { color: t.ink }]}>{title}</Words>
        {sub ? <Words style={[text.small, { color: t.muted }]}>{sub}</Words> : null}
      </View>
      {right}
      {onPress ? <Icon name="chevron" color={t.muted} size={20} /> : null}
    </>
  );
  const shape: ViewStyle = {
    flexDirection: "row",
    flexWrap: below ? "wrap" : "nowrap",
    alignItems: "center",
    gap: 12,
    minHeight: 60,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: t.line,
  };
  if (!onPress) return <View style={shape}>{body}</View>;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [shape, { opacity: pressed ? 0.7 : 1 }]}>
      {body}
    </Pressable>
  );
}

export function Block({ children, tone, style }: { children: ReactNode; tone?: "warm" | "accent" | "sys"; style?: StyleProp<ViewStyle> }) {
  const t = useTokens();
  const background = tone === "warm" ? t.warmSoft : tone === "accent" ? t.accentSoft : tone === "sys" ? t.sysSoft : t.paper;
  return (
    <View
      style={[
        { backgroundColor: background, borderRadius: radius.block, borderCurve: "continuous", paddingHorizontal: 18, paddingVertical: space.md, marginTop: space.md, borderWidth: tone ? 0 : 1, borderColor: t.line },
        style,
      ]}
    >
      {children}
    </View>
  );
}

// Thin bar along the top of a multi-step flow.
function Step({ value }: { value: number }) {
  const t = useTokens();
  return (
    <View style={{ height: 3, backgroundColor: t.line, borderRadius: 2, flex: 1, marginHorizontal: 8 }} accessible accessibilityLabel={`${value} percent through`}>
      <View style={{ height: 3, width: `${value}%`, backgroundColor: t.accent, borderRadius: 2 }} />
    </View>
  );
}

export function Top({
  back,
  close,
  onBack,
  step,
  right,
}: {
  back?: boolean;
  close?: boolean;
  onBack?: () => void;
  step?: number;
  right?: ReactNode;
}) {
  const t = useTokens();
  const router = useRouter();
  const leave = onBack ?? (() => (router.canGoBack() ? router.back() : router.replace("/")));
  return (
    <View style={{ height: size.target, marginTop: 6, marginHorizontal: -6, flexDirection: "row", alignItems: "center" }}>
      {back || close ? <RoundButton label={close ? "Close" : "Back"} icon={close ? "close" : "back"} onPress={leave} align="flex-start" /> : null}
      {step !== undefined ? <Step value={step} /> : <View style={{ flex: 1 }} />}
      {right}
    </View>
  );
}

// Back, close, and settings. On iOS 26 they sit on a disc of Liquid Glass.
function RoundButton({ label, icon, onPress, align }: { label: string; icon: IconName; onPress: () => void; align: "flex-start" }) {
  const t = useTokens();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({ width: size.target, height: size.target, alignItems: align, justifyContent: "center", opacity: pressed ? 0.7 : 1 })}
    >
      {GLASS ? (
        <GlassView glassEffectStyle="clear" colorScheme="dark" style={{ width: size.target, height: size.target, borderRadius: size.target / 2, alignItems: "center", justifyContent: "center" }}>
          <Icon name={icon} color={t.ink} size={20} />
        </GlassView>
      ) : (
        <View style={{ width: size.target, height: size.target, borderRadius: size.target / 2, alignItems: "center", justifyContent: "center", backgroundColor: t.accentSoft }}>
          <Icon name={icon} color={t.ink} size={22} />
        </View>
      )}
    </Pressable>
  );
}

// Primary actions sit in the bottom third, reachable with one thumb. Inside a
// tab, the bottom inset already includes the tab bar.
export function Screen({
  top,
  children,
  foot,
}: {
  top?: ReactNode;
  children: ReactNode;
  foot?: ReactNode;
}) {
  const c = useFlow();
  const calm = useCalm();
  const f = useFrame();
  const scene = useScene("still");
  const inset = useSafeAreaInsets();
  // With the largest text, or large text on a small phone, the buttons come after the words, so both have the whole screen.
  const under = foot ? <View style={{ paddingHorizontal: f.tight ? 0 : space.gutter, paddingTop: f.tight ? space.lg : 8, paddingBottom: f.tight ? 0 : Math.max(inset.bottom, 12), gap: space.sm }}>{foot}</View> : null;
  return (
    <View style={{ flex: 1, backgroundColor: c.water.layers[5] }}>
    <StatusBar style="light" />
    <Water scene={scene} palette={c.water} calm={calm} />
    <KeyboardAvoidingView behavior={IOS ? "padding" : undefined} style={{ flex: 1, paddingTop: inset.top }}>
      <View style={{ paddingHorizontal: space.gutter }}>{top}</View>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: space.gutter, paddingTop: 6, paddingBottom: f.tight ? inset.bottom + space.lg : space.lg }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        {children}
        {f.tight ? under : null}
      </ScrollView>
      {f.tight ? null : under}
    </KeyboardAvoidingView>
    </View>
  );
}

// The only continuous motion in the app. It says the mic is open, doesn't react
// to sound, and stops for anyone with reduced motion on.
export function Orbit() {
  const t = useTokens();
  const spin = useRef(new Animated.Value(0)).current;
  const fromSettings = useStore((s) => s.reduceMotion);
  const [fromPhone, setFromPhone] = useState(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setFromPhone);
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setFromPhone);
    return () => sub.remove();
  }, []);

  const still = fromSettings || fromPhone;
  useEffect(() => {
    if (still) {
      spin.stopAnimation();
      return;
    }
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 16000, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [still, spin]);

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });
  return (
    <View accessible accessibilityLabel="The microphone is on" style={{ alignItems: "center", marginTop: 26, marginBottom: 10 }}>
      <View style={{ width: 104, height: 104, borderRadius: 52, borderWidth: 1.5, borderColor: t.line }} />
      <Animated.View style={{ position: "absolute", width: 104, height: 104, transform: [{ rotate }] }}>
        <View style={{ position: "absolute", top: -4.25, left: 47, width: 10, height: 10, borderRadius: 5, backgroundColor: t.accent }} />
      </Animated.View>
    </View>
  );
}

export function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title?: string; children: ReactNode }) {
  const t = useSheetTokens();
  const f = useFrame();
  const inset = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close" style={{ flex: 1, backgroundColor: "rgba(4, 22, 26, 0.34)" }} onPress={onClose} />
      <View style={{ position: "absolute", left: 8, right: 8, bottom: Math.max(inset.bottom - 12, 8) }}>
        <Surface value={t}>
          <View accessibilityViewIsModal style={{ backgroundColor: t.bg, borderRadius: 38, borderCurve: "continuous", paddingHorizontal: 16, paddingTop: 8, paddingBottom: 20 }}>
            <View style={{ width: 36, height: 5, borderRadius: 3, alignSelf: "center", backgroundColor: t.line }} />
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingTop: 8, paddingLeft: 8 }}>
              <Words accessibilityRole="header" maxFontSizeMultiplier={1.6} style={[text.section, { color: t.ink, flex: 1, fontSize: 27, lineHeight: 32 }]}>{title}</Words>
              <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: t.line, opacity: pressed ? 0.7 : 1 })}>
                <Icon name="close" color={t.ink} size={20} />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: f.height * 0.72 }} alwaysBounceVertical={false}>{children}</ScrollView>
          </View>
        </Surface>
      </View>
    </Modal>
  );
}

// A grouped section, the way iOS Settings sets out its lists: a small label,
// rows on one rounded card, and a footnote under it when a choice needs one.
export function Group({ title, foot, children }: { title?: string; foot?: string; children: ReactNode }) {
  const t = useTokens();
  return (
    <View style={{ marginTop: space.lg }}>
      {title ? <Lab style={{ marginBottom: 6, marginLeft: 4 }}>{title}</Lab> : null}
      <View style={{ backgroundColor: t.paper, borderRadius: radius.block, borderCurve: "continuous", borderWidth: StyleSheet.hairlineWidth, borderColor: t.line, paddingHorizontal: 18, overflow: "hidden" }}>
        {/* The last row's divider tucks under the card's edge. */}
        <View style={{ marginBottom: -StyleSheet.hairlineWidth }}>{children}</View>
      </View>
      {foot ? <Words style={[text.small, { color: t.muted, marginTop: 6, marginHorizontal: 4 }]}>{foot}</Words> : null}
    </View>
  );
}

// Two to four choices in one control, like iOS's segmented control.
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (v: T) => void;
}) {
  const t = useTokens();
  const f = useFrame();
  const short = options.every(([, name]) => name.length < 3);
  const stack = f.large && !short;
  return (
    <View style={{ paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.line }}>
      <Words style={[text.strong, { color: t.ink, marginBottom: 8 }]}>{label}</Words>
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: stack ? "column" : "row", backgroundColor: t.accentSoft, borderRadius: 22, borderCurve: "continuous", padding: 3 }}>
        {options.map(([v, name]) => {
          const on = v === value;
          return (
            <Pressable
              key={v}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={name}
              onPress={() => {
                if (on) return;
                pickFeel();
                onChange(v);
              }}
              style={{
                flex: stack ? undefined : 1,
                minHeight: stack ? 44 : 38,
                paddingVertical: 4,
                borderRadius: 19,
                borderCurve: "continuous",
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: on ? t.picked : "transparent",
              }}
            >
              <Words style={[text.small, on ? strongFace : null, { color: on ? t.onPicked : t.ink }]}>
                {name}
              </Words>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

// A yes or no before something that can't be undone, in the phone's own alert,
// with the risky choice in red.
export function confirm(title: string, message: string, yes: string): Promise<boolean> {
  if (Platform.OS === "web") return Promise.resolve(typeof window !== "undefined" && window.confirm(`${title}

${message}`));
  return new Promise((done) =>
    Alert.alert(title, message, [
      { text: "Cancel", style: "cancel", onPress: () => done(false) },
      { text: yes, style: "destructive", onPress: () => done(true) },
    ]),
  );
}
