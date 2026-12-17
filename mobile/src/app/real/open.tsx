// The real thing, before. Their own words come back to them on the day they need them.
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { View } from "react-native";
import { useCalm, useFlow, useFrame, useScene } from "@/flow";
import { Big, Orb, Primary, Soft } from "@/flow-ui";
import { T } from "@/glass";
import { useStore } from "@/store";
import { Btn, H, Lede, LinkText, Said, Screen, Top } from "@/ui";
import { fitSize, grown } from "@/type-size";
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
  const line = kept ? `“${kept}”` : "It counts if you say it, however it comes out";
  const didIt = () => router.replace("/real/report");
  const rehearse = () => router.replace("/rehearse");
  const didNot = () => router.replace({ pathname: "/real/report", params: { went: "no" } });
  if (f.large) {
    return (
      <Screen top={<Top back />} foot={<><Btn title="I did it" onPress={didIt} /><Btn title="Rehearse first" kind="quiet" onPress={rehearse} /><Btn title="It didn’t happen" kind="quiet" onPress={didNot} /></>}>
        <H>{tries > 0 ? "You’ve done this before" : what}</H>
        {tries > 0 ? <Lede>{what}</Lede> : null}
        <Said style={{ marginTop: 20 }}>{line}</Said>
      </Screen>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <StatusBar style={c.dark ? "light" : "dark"} />
      <Water scene={scene} palette={c.water} calm={calm} />
      <Orb label="Back" icon="back" onPress={() => router.back()} left={16} top={60} />
      <Big color={c.ink} size={tries > 0 ? 54 : what.length > 48 ? 30 : what.length > 24 ? 38 : 50} top={120} room={140} calm={calm}>{tries > 0 ? "You’ve done\nthis before" : what}</Big>
      <Soft wait={420}>
        <View style={{ position: "absolute", left: f.x(24), width: f.x(342), top: f.y(462) }}>
          {tries > 0 ? <T size={18} style={{ marginBottom: 8 }}>{what}</T> : null}
          <T big size={fitSize(line, grown(27, f.text, 1.25), f.x(342), f.y(tries > 0 ? 150 : 196), 1.2)} cap={1}>{line}</T>
        </View>
      </Soft>
      <Primary title="I did it" onPress={didIt} />
      <View style={{ position: "absolute", left: 0, right: 0, top: f.y(782), flexDirection: "row", justifyContent: "center", gap: 26 }}>
        <LinkText title="Rehearse first" onPress={rehearse} />
        <LinkText title="It didn’t happen" onPress={didNot} />
      </View>
    </View>
  );
}
