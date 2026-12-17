import * as Haptics from "expo-haptics";
import { GlassView, isLiquidGlassAvailable } from "expo-glass-effect";
import { useRouter } from "expo-router";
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
  Text,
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
import { radius, size, space, strongFace, text, useTokens } from "@/theme";

const IOS = Platform.OS === "ios";
const GLASS = IOS && isLiquidGlassAvailable();

// A light tap for primary actions and a tick for picking an option, the way iOS does it.
const tapFeel = () => {
  if (IOS) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
};
const pickFeel = () => {
  if (IOS) void Haptics.selectionAsync().catch(() => {});
};

export type IconName = "today" | "practice" | "talk" | "progress" | "settings" | "close" | "chevron" | "back" | "up" | "down" | "check" | "mic" | "more" | "play" | "stop" | "plus" | "minus";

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
  return (
    <Text accessibilityRole="header" style={[text.heading, { color: t.ink }]}>
      {children}
    </Text>
  );
}

export function H2({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const t = useTokens();
  return (
    <Text accessibilityRole="header" style={[text.section, { color: t.ink }, style]}>
      {children}
    </Text>
  );
}

export function Lede({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const t = useTokens();
  return <Text style={[text.body, { color: t.ink2, marginTop: 8 }, style]}>{children}</Text>;
}

export function Muted({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const t = useTokens();
  return <Text style={[text.small, { color: t.muted }, style]}>{children}</Text>;
}

export function Lab({ children, color, style }: { children: ReactNode; color?: string; style?: StyleProp<TextStyle> }) {
  const t = useTokens();
  return <Text style={[text.label, { color: color ?? t.muted }, style]}>{children}</Text>;
}

export function Spoken({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const t = useTokens();
  return <Text selectable style={[text.spoken, { color: t.ink }, style]}>{children}</Text>;
}

export function Said({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const t = useTokens();
  return <Text selectable style={[text.said, { color: t.ink }, style]}>{children}</Text>;
}

export function Field(props: TextInputProps & { label?: string }) {
  const t = useTokens();
  const { label, style, ...rest } = props;
  return (
    <View style={{ marginTop: space.md }}>
      {label ? <Text style={[text.strong, { color: t.ink, marginBottom: 6 }]}>{label}</Text> : null}
      <TextInput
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
            paddingHorizontal: 14,
            paddingVertical: 11,
            minHeight: size.target + 4,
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
          borderRadius: radius.button,
          borderCurve: "continuous",
          alignItems: "center",
          justifyContent: "center",
          paddingHorizontal: 16,
          backgroundColor: primary ? t.accent : "transparent",
          borderWidth: kind === "secondary" ? 1 : 0,
          borderColor: t.line,
          opacity: disabled ? 0.45 : pressed ? 0.8 : 1,
        },
        style,
      ]}
    >
      <Text style={[text.button, { color: primary ? t.onAccent : quiet ? t.accent : t.ink, textAlign: "center" }]}>{title}</Text>
    </Pressable>
  );
}

export function LinkText({ title, onPress }: { title: string; onPress: () => void }) {
  const t = useTokens();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ minHeight: size.target, justifyContent: "center" }}>
      <Text style={[text.small, strongFace, { color: t.accent }]}>{title}</Text>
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
        minHeight: size.target + 8,
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: radius.button,
        borderCurve: "continuous",
        borderWidth: on ? 2 : 1,
        borderColor: on ? t.accent : t.line,
        backgroundColor: on ? t.accentSoft : t.paper,
        marginTop: space.sm,
      }}
    >
      <View style={{ flex: 1 }}>
        <Text style={[text.strong, { color: t.ink }]}>{title}</Text>
        {sub ? <Text style={[text.small, { color: t.muted }]}>{sub}</Text> : null}
      </View>
      {on ? <Icon name="check" color={t.accent} size={20} /> : null}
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
        minHeight: 36,
        paddingHorizontal: 14,
        justifyContent: "center",
        borderRadius: radius.chip,
        borderWidth: 1,
        borderColor: warm ? t.warmSoft : on ? t.accent : t.line,
        backgroundColor: warm ? t.warmSoft : on ? t.accentSoft : t.paper,
      }}
    >
      <Text style={[text.small, { color: warm ? t.warm : t.ink }]}>{title}</Text>
    </Pressable>
  );
}

export function Chips({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: "row", flexWrap: "wrap", gap: space.sm, marginTop: space.sm }, style]}>{children}</View>;
}

// An on/off setting, with the phone's own switch.
// A setting with a fixed bottom and top, like line length. The ends are shown
// as a meter, and the button that would go past one is greyed out, so the
// limits are visible before anyone runs into them. VoiceOver swipes it up and down.
export function Stepper({
  label,
  names,
  value,
  less,
  more,
  onChange,
}: {
  label: string;
  names: string[];
  value: number;
  less: string;
  more: string;
  onChange: (next: number) => void;
}) {
  const t = useTokens();
  const top = names.length - 1;
  const go = (d: number) => {
    const next = Math.max(0, Math.min(top, value + d));
    if (next === value) return;
    pickFeel();
    onChange(next);
  };
  const side = (title: string, d: number, off: boolean) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title} lines`}
      accessibilityState={{ disabled: off }}
      disabled={off}
      onPress={() => go(d)}
      hitSlop={6}
      style={{
        minHeight: size.target,
        minWidth: 92,
        paddingHorizontal: 14,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: radius.chip,
        borderWidth: 1,
        borderColor: t.line,
        backgroundColor: t.paper,
        opacity: off ? 0.4 : 1,
      }}
    >
      <Text style={[text.small, { color: t.ink }]}>{title}</Text>
    </Pressable>
  );
  return (
    <View style={{ marginTop: space.lg }}>
      <Lab>{label}</Lab>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 8 }}>
        {side(less, -1, value <= 0)}
        <View
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={label}
          accessibilityValue={{ text: `${names[value]}, ${value + 1} of ${names.length}` }}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={(e) => go(e.nativeEvent.actionName === "increment" ? 1 : -1)}
          style={{ flex: 1, alignItems: "center" }}
        >
          <Text style={[text.small, { color: t.ink, textAlign: "center" }]} numberOfLines={1} adjustsFontSizeToFit>
            {names[value]}
          </Text>
          <View style={{ flexDirection: "row", gap: 6, marginTop: 6 }}>
            {names.map((n, i) => (
              <View key={n} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: i <= value ? t.accent : t.line }} />
            ))}
          </View>
        </View>
        {side(more, 1, value >= top)}
      </View>
    </View>
  );
}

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
        <Text style={[text.strong, { color: t.ink }]}>{title}</Text>
        {sub ? <Text style={[text.small, { color: t.muted }]}>{sub}</Text> : null}
      </View>
      <Switch
        accessibilityLabel={title}
        accessibilityHint={sub}
        value={on}
        onValueChange={onChange}
        trackColor={{ true: t.accent, false: t.line }}
        ios_backgroundColor={t.line}
      />
    </View>
  );
}

export function Row({
  title,
  sub,
  n,
  right,
  onPress,
}: {
  title: string;
  sub?: string;
  n?: number;
  right?: ReactNode;
  onPress?: () => void;
}) {
  const t = useTokens();
  const body = (
    <>
      {n !== undefined ? (
        <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: t.accentSoft, alignItems: "center", justifyContent: "center" }}>
          <Text style={[text.small, strongFace, { color: t.accent, fontVariant: ["tabular-nums"] }]}>{n}</Text>
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Text style={[text.strong, { color: t.ink }]}>{title}</Text>
        {sub ? <Text style={[text.small, { color: t.muted }]}>{sub}</Text> : null}
      </View>
      {right}
      {onPress ? <Icon name="chevron" color={t.muted} size={20} /> : null}
    </>
  );
  const shape: ViewStyle = {
    flexDirection: "row",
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
        { backgroundColor: background, borderRadius: radius.block, borderCurve: "continuous", padding: space.md, marginTop: space.md, borderWidth: tone ? 0 : 1, borderColor: t.line },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function Stat({ big, label }: { big: string; label: string }) {
  const t = useTokens();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: 8 }} accessible accessibilityLabel={`${big} ${label}`}>
      <Text style={[text.heading, { color: t.accent, minWidth: 44, fontVariant: ["tabular-nums"] }]}>{big}</Text>
      <Text style={[text.body, { color: t.ink2, flex: 1 }]}>{label}</Text>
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
    <View style={{ height: size.target, flexDirection: "row", alignItems: "center" }}>
      {back || close ? <RoundButton label={close ? "Close" : "Back"} icon={close ? "close" : "back"} onPress={leave} align="flex-start" /> : null}
      {step !== undefined ? <Step value={step} /> : <View style={{ flex: 1 }} />}
      {right}
    </View>
  );
}

// Back, close, and settings. On iOS 26 they sit on a disc of Liquid Glass.
function RoundButton({ label, icon, onPress, align }: { label: string; icon: IconName; onPress: () => void; align: "flex-start" | "flex-end" }) {
  const t = useTokens();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({ width: size.target, height: size.target, alignItems: align, justifyContent: "center", opacity: pressed ? 0.7 : 1 })}
    >
      {GLASS ? (
        <GlassView glassEffectStyle="regular" style={{ width: size.target, height: size.target, borderRadius: size.target / 2, alignItems: "center", justifyContent: "center" }}>
          <Icon name={icon} color={t.ink} size={20} />
        </GlassView>
      ) : (
        <Icon name={icon} color={t.ink} />
      )}
    </Pressable>
  );
}

export function GearButton({ onPress }: { onPress: () => void }) {
  return <RoundButton label="Settings" icon="settings" onPress={onPress} align="flex-end" />;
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
  const t = useTokens();
  const inset = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior={IOS ? "padding" : undefined} style={{ flex: 1, backgroundColor: t.bg, paddingTop: inset.top }}>
      <View style={{ paddingHorizontal: space.gutter }}>{top}</View>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: space.gutter, paddingTop: 6, paddingBottom: space.lg }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        {children}
      </ScrollView>
      {foot ? (
        <View style={{ paddingHorizontal: space.gutter, paddingTop: 8, paddingBottom: Math.max(inset.bottom, 12), gap: space.sm }}>{foot}</View>
      ) : null}
    </KeyboardAvoidingView>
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

export function Dots({ label }: { label: string }) {
  const t = useTokens();
  return (
    <View accessible accessibilityLabel={label} style={{ flexDirection: "row", gap: 7, paddingVertical: 10 }}>
      {[0, 1, 2].map((i) => (
        <View key={i} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: t.muted }} />
      ))}
    </View>
  );
}

export function Sheet({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: ReactNode }) {
  const t = useTokens();
  const inset = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close" style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.3)" }} onPress={onClose} />
      <View
        accessibilityViewIsModal
        style={{
          backgroundColor: t.bg,
          borderTopLeftRadius: 18,
          borderTopRightRadius: 18,
          borderCurve: "continuous",
          padding: space.gutter,
          paddingBottom: Math.max(inset.bottom, space.lg),
        }}
      >
        {children}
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
      <View style={{ backgroundColor: t.paper, borderRadius: radius.block, borderCurve: "continuous", borderWidth: StyleSheet.hairlineWidth, borderColor: t.line, paddingHorizontal: space.md, overflow: "hidden" }}>
        {/* The last row's divider tucks under the card's edge. */}
        <View style={{ marginBottom: -StyleSheet.hairlineWidth }}>{children}</View>
      </View>
      {foot ? <Text style={[text.small, { color: t.muted, marginTop: 6, marginHorizontal: 4 }]}>{foot}</Text> : null}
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
  return (
    <View style={{ paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.line }}>
      <Text style={[text.strong, { color: t.ink, marginBottom: 8 }]}>{label}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: "row", backgroundColor: t.line, borderRadius: 10, borderCurve: "continuous", padding: 2 }}>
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
                flex: 1,
                minHeight: 34,
                borderRadius: 8,
                borderCurve: "continuous",
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: on ? t.paper : "transparent",
                boxShadow: on ? "0 1px 3px rgba(0, 0, 0, 0.12)" : undefined,
              }}
            >
              <Text numberOfLines={1} style={[text.small, on ? strongFace : null, { color: on ? t.ink : t.ink2 }]}>
                {name}
              </Text>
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

// A row with the phone's own kind of minus and plus on the right.
export function Count({
  title,
  sub,
  value,
  onLess,
  onMore,
  lessOff,
  moreOff,
  less = "Fewer",
  more = "More",
}: {
  title: string;
  sub: string;
  value?: string;
  onLess: () => void;
  onMore: () => void;
  lessOff: boolean;
  moreOff: boolean;
  less?: string;
  more?: string;
}) {
  const t = useTokens();
  const side = (sign: string, label: string, onPress: () => void, off: boolean) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: off }}
      disabled={off}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => ({ width: 44, height: 34, alignItems: "center", justifyContent: "center", opacity: off ? 0.35 : pressed ? 0.6 : 1 })}
    >
      <Text style={[text.strong, { color: t.ink, fontSize: 22 }]}>{sign}</Text>
    </Pressable>
  );
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 60, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.line }}>
      <View style={{ flex: 1 }}>
        <Text style={[text.strong, { color: t.ink }]}>{title}</Text>
        <Text style={[text.small, { color: t.muted }]}>{sub}</Text>
      </View>
      {value !== undefined ? (
        <Text accessibilityLiveRegion="polite" style={[text.strong, { color: t.ink, minWidth: 22, textAlign: "center", fontVariant: ["tabular-nums"] }]}>
          {value}
        </Text>
      ) : null}
      <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: t.line, borderRadius: 9, borderCurve: "continuous" }}>
        {side("−", less, onLess, lessOff)}
        <View style={{ width: StyleSheet.hairlineWidth, height: 18, backgroundColor: t.muted }} />
        {side("+", more, onMore, moreOff)}
      </View>
    </View>
  );
}
