// Progress. Little wins first, then what they add up to, then how they're doing by
// their own answers. Each tile draws the thing it counts, and opens it.
import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import { View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { half, trace } from "@/checks";
import { useFlow, useFrame } from "@/flow";
import { Primary } from "@/flow-ui";
import { Pair, T, Tile } from "@/glass";
import { dayKey } from "@/plan";
import { useStore } from "@/store";
import { TabPage } from "@/tab-page";
import { Trace } from "@/take-row";
import { inWords, winsThisWeek } from "@/wins";

// What was counted, with the thing itself drawn under it.
function Counted({ n, what, label, children }: { n: number; what: string; label: string; children: ReactNode }) {
  const router = useRouter();
  const f = useFrame();
  return (
    <Tile label={label} onPress={() => router.push("/little")} style={{ flexGrow: 1, minHeight: f.y(148), paddingTop: f.y(10), justifyContent: "space-between" }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 7, paddingHorizontal: 18 }}>
        <T big size={42}>{n.toLocaleString()}</T>
        <T size={14} style={{ lineHeight: undefined }}>{f.large ? `${what} this month` : `${what}\nthis month`}</T>
      </View>
      {children}
    </Tile>
  );
}

// One drop for each day, riding the current. The newest is the brightest, and days
// off leave no gap, because only days that happened are drawn.
function Drops({ n }: { n: number }) {
  const f = useFrame();
  const per = n <= 21 ? 7 : 11;
  const step = 133 / (per - 1);
  const rows = Math.ceil(n / per);
  return (
    <Svg width="100%" height={f.y(82)} viewBox="0 68 169 82" preserveAspectRatio="xMidYMax meet">
      {Array.from({ length: n }, (_, i) => {
        const row = Math.floor(i / per), x = 18 + (i % per) * step, last = i === n - 1;
        return <Circle key={i} cx={x} cy={122 - (rows - 1 - row) * Math.min(23, step + 1) + 4 * Math.sin(x / 26 + row * 0.5)} r={Math.min(7.2, step * 0.34) + (last ? 1.6 : 0)} fill="#fff" fillOpacity={last ? 1 : 0.34 + (0.4 * i) / n} />;
      })}
    </Svg>
  );
}

function Gauge({ name, which }: { name: string; which: "speech" | "mind" }) {
  const router = useRouter();
  const f = useFrame();
  const checks = useStore((s) => s.checks);
  const { now, past } = half(checks, which);
  const t = past.length > 1 ? trace(past, 74, 46, 6) : null;
  return (
    <Tile label={now ? `${name}, ${now.score}. ${now.says}` : `${name}. Check in for your first score`} onPress={() => (now ? router.push({ pathname: "/score", params: { which } }) : router.push("/checkin"))} style={{ flexGrow: 1, minHeight: f.large ? undefined : f.y(146), paddingHorizontal: 18, paddingVertical: f.y(14), justifyContent: "space-between" }}>
      <T strong>{name}</T>
      {now?.score != null ? (
        <>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <T big size={52}>{now.score}</T>
            {t ? <Svg width={74} height={46} style={{ flexShrink: 1, marginRight: -4 }}><Path d={t.d} fill="none" stroke="#fff" strokeWidth={2} strokeLinecap="round" /><Circle cx={68} cy={t.y} r={4.5} fill="#fff" /></Svg> : null}
          </View>
          <T>{now.says.split(".")[0]}</T>
        </>
      ) : (
        <T>{which === "speech" ? "Check in for your first score" : "Check in for this one too"}</T>
      )}
    </Tile>
  );
}

export default function Progress() {
  const router = useRouter();
  const c = useFlow();
  const f = useFrame();
  const s = useStore((x) => x);
  const month = dayKey().slice(0, 7);
  const lines = s.log.filter((d) => d.day.startsWith(month)).reduce((n, d) => n + d.lines, 0);
  const days = new Set(s.sessions.filter((d) => d.startsWith(month))).size;
  const week = winsThisWeek(s);
  const recent = [...s.wins].reverse();
  const head = !recent.length ? "Your first\nlittle win" : week === 0 ? "Every one\nstill counts" : week === 1 ? "One little win\nthis week" : `${inWords(week)} little\nwins this week`;
  return (
    <TabPage head={head} size={42} top={62} at={156} across={300} orb={{ label: "Add a little win", icon: "plus", onPress: () => router.push("/add-win") }}>
      <View style={{ gap: 12 }}>
        <T color={c.on2} style={{ marginHorizontal: f.x(4) }}>{recent[0]?.text ?? "It can be as small as saying your name"}</T>
        <Pair>
          <Counted n={lines} what={lines === 1 ? "line" : "lines"} label={`${lines} lines out loud this month. See every win`}>
            <View style={{ marginBottom: f.y(18) }}><Trace shape={s.lastShape.length ? s.lastShape : [0.04, 0.04]} height={f.y(64)} /></View>
          </Counted>
          <Counted n={days} what={days === 1 ? "day" : "days"} label={`${days} days practiced this month. See every win`}>
            <Drops n={days} />
          </Counted>
        </Pair>
        <Tile bright label={`Win count, ${s.wins.length}. See them over time`} onPress={() => router.push("/wins")} style={{ minHeight: f.y(144), flexDirection: f.large ? "column" : "row", alignItems: f.large ? "stretch" : "center", gap: 8, paddingHorizontal: 18, paddingVertical: 12 }}>
          <View style={f.large ? null : { width: f.x(114) }}>
            <T strong color={c.stoneInk}>Win count</T>
            <T big size={s.wins.length > 999 ? 46 : 62} color={c.stoneInk}>{s.wins.length.toLocaleString()}</T>
          </View>
          <View style={[{ gap: 8 }, f.large ? null : { flex: 1 }]}>
            {recent.length > 1 ? recent.slice(1, 3).map((w, i) => <T key={i} color={c.stoneInk}>{w.text}</T>) : <T color={c.stoneInk}>Add your own with the plus, however small</T>}
          </View>
        </Tile>
        <Pair>
          <Gauge name="Speech" which="speech" />
          <Gauge name="Mind" which="mind" />
        </Pair>
        <Primary inline title="Check in" onPress={() => router.push("/checkin")} width={350} height={64} size={22} />
      </View>
    </TabPage>
  );
}
