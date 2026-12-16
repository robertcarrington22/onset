// Today. The size of the practice, one button, and the week's real thing.
import { GlassView, isLiquidGlassAvailable } from "expo-glass-effect";
import { useIsFocused } from "expo-router/react-navigation";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { useCalm, useFlow, useFrame, useScene } from "@/flow";
import { Big, Orb, Primary, Quiet, Say, Soft } from "@/flow-ui";
import { checkInDue, COUNT, daysSoFar, daysThisWeek, practicedToday, suggestRung } from "@/plan";
import { useStore } from "@/store";
import { strongFace } from "@/theme";
import { Btn, H2, LinkText, Row, Sheet } from "@/ui";
import { Water } from "@/water/water";

const GLASS = Platform.OS === "ios" && isLiquidGlassAvailable();

// The bar above the tabs: one thing that isn't practice, one tap away.
function Bar({ title, action, onPress, onTitle }: { title: string; action: string; onPress: () => void; onTitle: () => void }) {
  const c = useFlow();
  const f = useFrame();
  const inside = (
    <>
      <Pressable accessibilityRole="button" onPress={onTitle} style={{ flex: 1, height: 54, justifyContent: "center" }}>
        <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ fontSize: 17, color: c.ink }}>{title}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`${action}: ${title}`} onPress={onPress} hitSlop={8} style={({ pressed }) => ({ height: 38, paddingHorizontal: 16, borderRadius: 19, backgroundColor: c.tint, justifyContent: "center", opacity: pressed ? 0.8 : 1 })}>
        <Text maxFontSizeMultiplier={1.2} style={[strongFace, { fontSize: 15, color: c.dark ? "#062A31" : "#FFFFFF" }]}>{action}</Text>
      </Pressable>
    </>
  );
  const shape = { height: 54, borderRadius: 27, flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 20, paddingRight: 8 } as const;
  return (
    <View style={{ position: "absolute", left: f.x(21), right: f.x(21), top: f.y(751) - 54 }}>
      {GLASS ? <GlassView glassEffectStyle="regular" style={shape}>{inside}</GlassView> : <View style={[shape, { backgroundColor: c.bar }]}>{inside}</View>}
    </View>
  );
}

export default function Today() {
  const router = useRouter();
  const c = useFlow();
  const f = useFrame();
  const calm = useCalm();
  const s = useStore((x) => x);
  const here = useIsFocused();
  const [easier, setEasier] = useState(false);
  const [resting, setResting] = useState(false);
  const [real, setReal] = useState(false);

  const done = practicedToday(s);
  const scene = useScene(done ? "done" : "today");
  const suggested = s.real ? null : suggestRung(s);
  const n = s.sessionLines ?? 8;
  const leave = (go: () => void) => () => {
    setEasier(false);
    go();
  };

  // The real thing comes first, then a check-in that's due, then something to try.
  const bar = s.real
    ? { title: s.real.what, action: "Rehearse", onPress: () => router.push("/rehearse"), onTitle: () => setReal(true) }
    : checkInDue(s)
      ? { title: "Your week in five questions", action: "Open", onPress: () => router.push("/checkin"), onTitle: () => router.push("/checkin") }
      : suggested
        ? { title: suggested.title, action: "Set up", onPress: () => router.push({ pathname: "/real/set", params: { rung: suggested.id } }), onTitle: () => router.push({ pathname: "/real/set", params: { rung: suggested.id } }) }
        : null;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Water scene={scene} palette={c.water} calm={calm} />
      <Soft wait={0}>
        <Orb label="Settings" icon="settings" onPress={() => router.push("/settings")} left={322} top={60} />
      </Soft>
      {here ? (
        <Big color={c.ink} size={84} top={100} calm={calm}>{done ? "That’s\ntoday" : `${COUNT[n] ?? n}\nlines`}</Big>
      ) : null}
      {done ? (
        <>
          <Say color={c.on} top={520} size={20} strong>{daysSoFar(daysThisWeek(s))}</Say>
          <Quiet title="Say more anyway" onPress={() => setEasier(true)} top={566} color={c.on} />
        </>
      ) : (
        <>
          <Primary title="Start" onPress={() => router.push("/practice")} top={506} height={84} size={28} />
          <Quiet title="Something easier" onPress={() => setEasier(true)} top={604} color={c.on} />
        </>
      )}
      {bar ? <Bar {...bar} /> : null}

      <Sheet visible={real && Boolean(s.real)} onClose={() => setReal(false)}>
        <H2>{s.real?.what}</H2>
        <Row title="Rehearse it" onPress={() => { setReal(false); router.push("/rehearse"); }} />
        <Row title="Say how it went" onPress={() => { setReal(false); router.push("/real/report"); }} />
      </Sheet>

      <Sheet
        visible={easier}
        onClose={() => {
          setEasier(false);
          setResting(false);
        }}
      >
        {resting ? (
          <>
            <H2>Okay. See you tomorrow.</H2>
            <Btn title="Done" style={{ marginTop: 22 }} onPress={() => { setResting(false); setEasier(false); }} />
          </>
        ) : (
          <>
            <H2>{done ? "Say more" : "Something easier"}</H2>
            {done ? <Row title="Another run" onPress={leave(() => router.push("/practice"))} /> : <Row title="One line" onPress={leave(() => router.push("/short"))} />}
            <Row title="Say anything" onPress={leave(() => router.push({ pathname: "/practice", params: { free: "1" } }))} />
            <Row title="No voice" onPress={leave(() => router.push("/quiet"))} />
            <Row title="Talk, no notes" onPress={leave(() => router.push("/talk"))} />
            {done ? null : <Row title="Nothing today" onPress={() => setResting(true)} />}
            <LinkText title="Something coming up?" onPress={leave(() => router.push("/soon"))} />
          </>
        )}
      </Sheet>
    </View>
  );
}
