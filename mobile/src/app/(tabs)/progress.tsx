// Progress. Little wins first, then what they add up to, then how they're doing by
// their own answers. Each tile draws the thing it counts, and opens it.
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { half, trace } from "@/checks";
import { useCalm, useFlow, useFrame, useScene } from "@/flow";
import { Big, Orb, Primary } from "@/flow-ui";
import { Arrive, T, Tile, type Spot } from "@/glass";
import { dayKey } from "@/plan";
import { useStore } from "@/store";
import { Trace } from "@/take-row";
import { Water } from "@/water/water";
import { inWords, winsThisWeek } from "@/wins";

function Figure({ n, what }: { n: number; what: string }) {
  const f = useFrame();
  return (
    <View style={{ position: "absolute", left: 18, top: f.y(10), flexDirection: "row", alignItems: "center", gap: 7 }}>
      <T big size={42}>{n.toLocaleString()}</T>
      <T size={14} style={{ lineHeight: 17 }}>{`${what}\nthis month`}</T>
    </View>
  );
}

// One drop for each day, riding the current. The newest is the brightest, and days
// off leave no gap, because only days that happened are drawn.
function Drops({ n }: { n: number }) {
  const per = n <= 21 ? 7 : 11;
  const step = 133 / (per - 1);
  const rows = Math.ceil(n / per);
  return (
    <Svg width="100%" height="100%" viewBox="0 0 169 150" preserveAspectRatio="xMidYMax meet" style={{ position: "absolute", left: 0, right: 0, bottom: 0 }}>
      {Array.from({ length: n }, (_, i) => {
        const row = Math.floor(i / per), x = 18 + (i % per) * step, last = i === n - 1;
        return <Circle key={i} cx={x} cy={122 - (rows - 1 - row) * Math.min(23, step + 1) + 4 * Math.sin(x / 26 + row * 0.5)} r={Math.min(7.2, step * 0.34) + (last ? 1.6 : 0)} fill="#fff" fillOpacity={last ? 1 : 0.34 + (0.4 * i) / n} />;
      })}
    </Svg>
  );
}

function Gauge({ at, name, which }: { at: Spot; name: string; which: "speech" | "mind" }) {
  const router = useRouter();
  const f = useFrame();
  const checks = useStore((s) => s.checks);
  const { now, past } = half(checks, which);
  const t = past.length > 1 ? trace(past, 74, 46, 6) : null;
  return (
    <Tile at={at} label={now ? `${name}, ${now.score}. ${now.says}` : `${name}. Check in for your first score`} onPress={() => (now ? router.push({ pathname: "/score", params: { which } }) : router.push("/checkin"))} style={{ paddingHorizontal: 18, paddingVertical: f.y(14), justifyContent: "space-between" }}>
      <T strong>{name}</T>
      {now?.score != null ? (
        <>
          <T big size={52}>{now.score}</T>
          <T lines={1}>{now.says.split(".")[0]}</T>
          {t ? <Svg width={74} height={46} style={{ position: "absolute", right: 14, bottom: f.y(20) }}><Path d={t.d} fill="none" stroke="#fff" strokeWidth={2} strokeLinecap="round" /><Circle cx={68} cy={t.y} r={4.5} fill="#fff" /></Svg> : null}
        </>
      ) : (
        <T>{which === "speech" ? "Check in for\nyour first score" : "Check in for\nthis one too"}</T>
      )}
    </Tile>
  );
}

export default function Progress() {
  const router = useRouter();
  const c = useFlow();
  const f = useFrame();
  const calm = useCalm();
  const s = useStore((x) => x);
  const scene = useScene("sea");
  const month = dayKey().slice(0, 7);
  const lines = s.log.filter((d) => d.day.startsWith(month)).reduce((n, d) => n + d.lines, 0);
  const days = new Set(s.sessions.filter((d) => d.startsWith(month))).size;
  const week = winsThisWeek(s);
  const recent = [...s.wins].reverse();
  const head = !recent.length ? "Your first\nlittle win" : week === 0 ? "Every one\nstill counts" : week === 1 ? "One little win\nthis week" : `${inWords(week)} little\nwins this week`;
  return (
    <View style={{ flex: 1, backgroundColor: c.water.layers[2] }}>
      <StatusBar style="light" />
      <Water scene={scene} palette={c.water} calm={calm} />
      <Big color={c.on} size={42} top={62} calm={calm} wait={60} style={{ width: f.x(300) }}>{head}</Big>
      <Arrive>
        <Orb label="Add a little win" icon="plus" onPress={() => router.push("/add-win")} left={330} top={60} on />
        <View style={{ position: "absolute", left: f.x(24), width: f.x(342), top: f.y(156) }}>
          <T color={c.on2} lines={1}>{recent[0]?.text ?? "It can be as small as saying your name"}</T>
        </View>
        <Tile at={{ x: 20, y: 190, w: 169, h: 148 }} label={`${lines} lines out loud this month. See every win`} onPress={() => router.push("/little")}>
          <View style={{ position: "absolute", left: 0, right: 0, bottom: f.y(18) }}><Trace shape={s.lastShape.length ? s.lastShape : [0.04, 0.04]} height={f.y(64)} /></View>
          <Figure n={lines} what={lines === 1 ? "line" : "lines"} />
        </Tile>
        <Tile at={{ x: 201, y: 190, w: 169, h: 148 }} label={`${days} days practiced this month. See every win`} onPress={() => router.push("/little")}>
          <Drops n={days} />
          <Figure n={days} what={days === 1 ? "day" : "days"} />
        </Tile>
        <Tile at={{ x: 20, y: 350, w: 350, h: 144 }} bright label={`Win count, ${s.wins.length}. See them over time`} onPress={() => router.push("/wins")} style={{ flexDirection: "row", paddingHorizontal: 18 }}>
          <View style={{ width: f.x(122), justifyContent: "center" }}>
            <T strong color={c.stoneInk}>Win count</T>
            <T big size={s.wins.length > 999 ? 46 : 62} color={c.stoneInk} lines={1}>{s.wins.length.toLocaleString()}</T>
          </View>
          <View style={{ flex: 1, justifyContent: "center", gap: 8 }}>
            {recent.length > 1 ? recent.slice(1, 3).map((w, i) => <T key={i} color={c.stoneInk} lines={2}>{w.text}</T>) : <T color={c.stoneInk}>Add your own with the plus, however small</T>}
          </View>
        </Tile>
        <Gauge at={{ x: 20, y: 506, w: 169, h: 146 }} name="Speech" which="speech" />
        <Gauge at={{ x: 201, y: 506, w: 169, h: 146 }} name="Mind" which="mind" />
        <Primary title="Check in" onPress={() => router.push("/checkin")} left={20} width={350} top={664} height={64} size={22} />
      </Arrive>
    </View>
  );
}
