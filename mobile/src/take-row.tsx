// One line from a practice, as their own voice drew it, and the line to carry out.
import { Pressable, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import type { Result } from "@/engine/run";
import { useFlow, useFrame } from "@/flow";
import { Pill, T, Tile } from "@/glass";
import { dayKey } from "@/plan";
import { update, useStore } from "@/store";
import { takeOf } from "@/takes";
import { Icon } from "@/ui";

// A trace, up and down each step. The part the note is about is bright.
export function Trace({ shape, from = 0, to = 0, height = 28, faint = 0.42, color = "#FFFFFF" }: { shape: number[]; from?: number; to?: number; height?: number; faint?: number; color?: string }) {
  if (!shape.length) return <View style={{ height }} />;
  const spot = (v: number, i: number) => `${i} ${(height / 2 + (i % 2 ? 0.86 : -1) * (height / 2 - 1) * Math.max(0.04, v)).toFixed(1)}`;
  const draw = (a: number, b: number) => shape.slice(a, b).map((v, i) => `${i ? "L" : "M"}${spot(v, a + i)}`).join("");
  const a = Math.floor(from * shape.length), b = Math.ceil(to * shape.length);
  return (
    <Svg width="100%" height={height} viewBox={`0 0 ${shape.length} ${height}`} preserveAspectRatio="none">
      <Path d={draw(0, shape.length)} fill="none" stroke={color} strokeOpacity={b > a ? faint : 0.8} strokeWidth={0.9} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      {b > a ? <Path d={draw(a, b)} fill="none" stroke={color} strokeWidth={1.6} strokeLinejoin="round" vectorEffect="non-scaling-stroke" /> : null}
    </Svg>
  );
}

type Props = { result?: Result; own?: boolean; playing?: boolean; heard?: { planned: string; said: string } | null; back?: boolean; onPlay?: () => void; onOpen?: () => void; onChanged?: () => void };

export function TakeRow({ result, own, playing, heard, back, onPlay, onOpen, onChanged }: Props) {
  const c = useFlow();
  const f = useFrame();
  if (!result) return <Tile round={26} style={{ minHeight: 92, justifyContent: "center", paddingHorizontal: 20 }}><T color={c.on2}>Listening back</T></Tile>;
  const t = takeOf(result);
  const words = own ? result.text || "In your own words" : (result.line ?? result.text).replace(/\.$/, "");
  const note = back ? "That line will come back another day" : heard ? `It sounded like “${heard.said}” for “${heard.planned}”` : t.note;
  return (
    <Tile round={26} style={{ minHeight: 92, paddingVertical: 11, paddingHorizontal: 16 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={playing ? "Stop" : `Hear yourself: ${words}`} onPress={onPlay} hitSlop={8} style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(255,255,255,0.94)", alignItems: "center", justifyContent: "center", opacity: pressed ? 0.8 : 1 })}>
          <Icon name={playing ? "stop" : "play"} color={c.dark ? "#0B1E22" : c.stoneInk} size={20} />
        </Pressable>
        <Pressable accessibilityRole={onOpen ? "button" : undefined} accessibilityLabel={`${words}. ${note}${onOpen ? ". Look closer" : ""}`} onPress={onOpen} disabled={!onOpen} style={({ pressed }) => ({ flex: 1, gap: 2, opacity: pressed ? 0.7 : 1 })}>
          <T strong lines={f.large ? undefined : 2}>{words}</T>
          <Trace shape={result.shape} from={heard || back ? 0 : t.from} to={heard || back ? 0 : t.to} />
          {note ? <T size={15} color={c.on2}>{note}</T> : null}
        </Pressable>
      </View>
      {heard ? (
        <Pressable accessibilityRole="button" onPress={onChanged} style={({ pressed }) => ({ alignSelf: "flex-start", marginLeft: 58, marginTop: 8, minHeight: 44, paddingHorizontal: 18, borderRadius: 22, justifyContent: "center", backgroundColor: "rgba(255,255,255,0.2)", opacity: pressed ? 0.7 : 1 })}>
          <T size={16} strong>I changed it</T>
        </Pressable>
      ) : null}
    </Tile>
  );
}

// One of these lines, for real, today. It waits on Today until they've said it.
export function UseLine({ line }: { line: string }) {
  const c = useFlow();
  const f = useFrame();
  const use = useStore((s) => s.use);
  const on = use?.line === line.replace(/\.$/, "") && use.on === dayKey();
  const clean = line.replace(/\.$/, "");
  return (
    <Tile bright round={28} label={`${clean}. ${on ? "On Today. Take it off" : "Use it today"}`} onPress={() => update({ use: on ? null : { line: clean, on: dayKey() } })} style={{ minHeight: f.y(92), flexDirection: f.large ? "column" : "row", alignItems: f.large ? "flex-start" : "center", gap: 12, paddingLeft: 20, paddingRight: 16, paddingVertical: 14 }}>
      <View style={f.large ? null : { flex: 1 }}><T big size={22} color={c.stoneInk} lines={f.large ? undefined : 3}>{`“${clean}”`}</T></View>
      <Pill title={on ? "On Today" : "Use it today"} dark />
    </Tile>
  );
}
