// One score, opened: what moved it, and then what they've done, which never drops.
import { useLocalSearchParams, useRouter } from "expo-router";
import { View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { half, trace } from "@/checks";
import { useFlow, useFrame } from "@/flow";
import { GlassRow, T } from "@/glass";
import { Page } from "@/page";
import { hitsBetter, tried } from "@/report-math";
import { useStore, type State } from "@/store";
import { whenWas } from "@/wins";

const times = (n: number) => (n === 1 ? "Once" : n === 2 ? "Twice" : `${n.toLocaleString()} times`);

// The hardest first. Anything at zero isn't there, so nothing reads as missing.
function done(s: State, which: "speech" | "mind"): [string, string][] {
  const told = s.wins.filter((w) => w.text === "You told someone you stutter").length;
  const all: [string, string, number][] =
    which === "speech"
      ? [
          ["You said a word you used to swap", s.reclaimed.slice(-4).reverse().join(", "), s.reclaimed.length],
          ["You got stuck and finished it", times(s.stayed), s.stayed],
          ["You went back for a word", times(s.wentBack), s.wentBack],
          ["You eased into a start", times(s.totals.gentle), s.totals.gentle],
        ]
      : [
          ["You did something you’d been putting off", times(tried(s.reports)), tried(s.reports)],
          ["You told someone you stutter", times(told), told],
          ["You expected the worst and it didn’t come", times(hitsBetter(s.reports).better), hitsBetter(s.reports).better],
          ["You checked in with yourself", times(s.checks.length), s.checks.length],
        ];
  return all.filter(([, , n]) => n > 0).map(([a, b]) => [a, b]);
}

export default function Score() {
  const router = useRouter();
  const c = useFlow();
  const f = useFrame();
  const { which = "speech" } = useLocalSearchParams<{ which: "speech" | "mind" }>();
  const s = useStore((x) => x);
  const { now, past, since } = half(s.checks, which);
  const w = f.x(342), t = past.length > 1 ? trace(past, w, 96, 8) : null;
  return (
    <Page middle={which === "mind" ? "Mind" : "Speech"} place={which === "mind" ? "mind" : "sea"} gap={8}>
      <View accessible accessibilityRole="header"><T big size={92}>{now?.score ?? ""}</T></View>
      <T size={20}>{now?.says ?? "Check in for your first score"}</T>
      {t ? (
        <View accessible accessibilityLabel={`Your check-ins, oldest first: ${past.join(", ")}`} style={{ marginTop: 8 }}>
          <Svg width={w} height={96}><Path d={t.d} fill="none" stroke="#fff" strokeWidth={2.5} strokeLinecap="round" /><Circle cx={w - 8} cy={t.y} r={6} fill="#fff" /></Svg>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}><T size={15} color={c.on2}>{whenWas(since)}</T><T size={15} color={c.on2}>Latest</T></View>
        </View>
      ) : null}
      <View style={{ height: 10 }} />
      {done(s, which).map(([title, sub]) => <GlassRow key={title} title={title} sub={sub} />)}
      {which === "speech" ? <GlassRow title="How it tends to go for you" sub="The sounds and moments that come up most" onPress={() => router.push("/pattern")} /> : null}
      <T size={15} color={c.on2} style={{ marginTop: 10 }}>Your scores come only from your own answers, and only compare with your own earlier ones. This isn’t a medical test.</T>
    </Page>
  );
}
