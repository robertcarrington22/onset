// The real thing, before. Their own words come back to them on the day they need them.
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { View } from "react-native";
import { useCalm, useFlow, useFrame, useScene } from "@/flow";
import { Big, Orb, Primary, Soft } from "@/flow-ui";
import { T } from "@/glass";
import { useStore } from "@/store";
import { LinkText } from "@/ui";
import { Water } from "@/water/water";

export default function OpenReal() {
  const router = useRouter();
  const c = useFlow();
  const f = useFrame();
  const calm = useCalm();
  const scene = useScene("word");
  const s = useStore((x) => x);
  const real = s.real;
  if (!real) return null;
  const tries = s.ladder.find((r) => r.id === real.rungId)?.tries ?? 0;
  const kept = s.kept.at(-1)?.line;
  const what = real.what.replace(/\.$/, "");
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <StatusBar style={c.dark ? "light" : "dark"} />
      <Water scene={scene} palette={c.water} calm={calm} />
      <Orb label="Back" icon="back" onPress={() => router.back()} left={16} top={60} />
      <Big color={c.ink} size={tries > 0 ? 54 : what.length > 48 ? 30 : what.length > 24 ? 38 : 50} top={120} calm={calm}>{tries > 0 ? "You’ve done\nthis before" : what}</Big>
      <Soft wait={420}>
        <View style={{ position: "absolute", left: f.x(24), width: f.x(342), top: f.y(462) }}>
          {tries > 0 ? <T size={18} style={{ marginBottom: 8 }}>{what}</T> : null}
          <T big size={(kept ?? "").length > 90 ? 22 : 27} lines={5}>{kept ? `“${kept}”` : "It counts if you say it, however it comes out"}</T>
        </View>
      </Soft>
      <Primary title="I did it" onPress={() => router.replace("/real/report")} />
      <View style={{ position: "absolute", left: 0, right: 0, top: f.y(782), flexDirection: "row", justifyContent: "center", gap: 26 }}>
        <LinkText title="Rehearse first" onPress={() => router.replace("/rehearse")} />
        <LinkText title="It didn’t happen" onPress={() => router.replace({ pathname: "/real/report", params: { went: "no" } })} />
      </View>
    </View>
  );
}
