// Win count, opened. Pick a stretch, touch a bar. Empty days are left empty: no
// zeros, no average, no goal line, and nothing saying last week was better.
import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { View, type GestureResponderEvent } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import Svg, { Line, Path } from "react-native-svg";
import { RANGES, winNear, winView } from "@/engine/shared/wins.mjs";
import { useCalm, useFlow, useFrame } from "@/flow";
import { Orb } from "@/flow-ui";
import { Choice, GlassRow, T } from "@/glass";
import { Page } from "@/page";
import { dayKey } from "@/plan";
import { useStore } from "@/store";
import { whenWas, winDays } from "@/wins";

const W = 312, H = 190;
type View_ = { n: number; says: string; rest: string; lit: string; top: number; labels: [number, string][]; read: string };
const NAMES = [["week", "Week"], ["month", "Month"], ["3m", "3M"], ["6m", "6M"], ["year", "Year"], ["all", "All"]] as const;

export default function Wins() {
  const router = useRouter();
  const c = useFlow();
  const f = useFrame();
  const calm = useCalm();
  const wins = useStore((s) => s.wins);
  const [range, setRange] = useState<(typeof NAMES)[number][0]>("week");
  const [bar, setBar] = useState<number | null>(null);
  const days = useMemo(() => winDays(wins), [wins]);
  const today = dayKey();
  const v = useMemo(() => winView(days, today, range as (typeof RANGES)[number], bar as null, W, H) as unknown as View_, [days, today, range, bar]);
  const k = f.x(350 - 34) / W;

  // A new stretch grows up from the ground, so it reads as a new graph.
  const grow = useSharedValue(calm ? 1 : 0);
  useEffect(() => {
    if (calm) return void grow.set(1);
    grow.set(0);
    grow.set(withTiming(1, { duration: 620, easing: Easing.bezier(0.22, 0.8, 0.3, 1) }));
  }, [range, calm, grow]);
  const growing = useAnimatedStyle(() => ({ transform: [{ scaleY: Math.max(0.001, grow.get()) }] }));

  const touch = (e: GestureResponderEvent) => setBar(winNear(days, today, range, e.nativeEvent.locationX / k, W));
  const recent = [...wins].reverse().slice(0, 3);
  return (
    <Page middle="Win count" gap={0} right={<Orb label="Add a little win" icon="plus" onPress={() => router.push("/add-win")} left={330} top={60} on />}>
      <View accessible accessibilityLiveRegion="polite" accessibilityLabel={`${v.n} ${v.says}`}>
        <T big size={80}>{v.n.toLocaleString()}</T>
        <T size={19}>{v.says}</T>
      </View>
      <View style={{ height: f.y(18) }} />
      <Choice label="How far back" options={NAMES} names={{ "3m": "3 months", "6m": "6 months" }} value={range} onChange={(r) => { setBar(null); setRange(r); }} />
      <View
        accessible
        accessibilityLabel={v.read ? `Wins: ${v.read}` : "No wins here yet"}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => true}
        onResponderGrant={touch}
        onResponderMove={touch}
        style={{ marginTop: f.y(24), width: W * k, height: H * k + 26 }}
      >
        <View pointerEvents="none">
          <Svg width={W * k} height={H * k + 1} viewBox={`0 0 ${W} ${H + 1}`} style={{ position: "absolute" }}>
            {[0.5, H / 2, H].map((y, i) => <Line key={y} x1={0} x2={W} y1={y} y2={y} stroke="#fff" strokeOpacity={i === 2 ? 0.34 : 0.16} strokeWidth={1} />)}
          </Svg>
          <Animated.View style={[{ height: H * k, transformOrigin: "bottom" }, growing]}>
            <Svg width={W * k} height={H * k} viewBox={`0 0 ${W} ${H}`}>
              <Path d={v.rest || "M0 0"} fill="#fff" fillOpacity={0.5} />
              <Path d={v.lit || "M0 0"} fill="#fff" />
            </Svg>
          </Animated.View>
          {v.labels.map(([x, t], i) => <View key={i} style={{ position: "absolute", left: x * k - 20, width: 40, top: H * k + 6 }}><T size={13} center cap={1.2} color={c.on2}>{t}</T></View>)}
          {[[0, v.top], [H / 2, v.top / 2]].map(([y, n]) => <View key={y} style={{ position: "absolute", left: W * k + 7, top: y * k - 8 }}><T size={13} cap={1.2} color={c.on2}>{n}</T></View>)}
        </View>
      </View>
      <View style={{ marginTop: f.y(16), gap: 8 }}>
        {recent.map((w, i) => <GlassRow key={i} title={w.text} sub={whenWas(w.on)} tall={62} />)}
        {wins.length > 3 ? <GlassRow title="See every win" tall={54} onPress={() => router.push("/little")} /> : null}
      </View>
    </Page>
  );
}
