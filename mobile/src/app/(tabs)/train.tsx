// Practice. Where it starts: each tile shows the words inside it, not a picture.
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { View } from "react-native";
import { useCalm, useFlow, useFrame, useScene } from "@/flow";
import { Big, Primary } from "@/flow-ui";
import { Arrive, T, Tile } from "@/glass";
import type { SetKey } from "@/sets";
import { useStore } from "@/store";
import { Water } from "@/water/water";

export default function Train() {
  const router = useRouter();
  const c = useFlow();
  const f = useFrame();
  const calm = useCalm();
  const s = useStore((x) => x);
  const scene = useScene("sea");
  const focus = s.focus ?? [];
  const show = [...focus, ...["p", "s", "m", "a", "r", "ch"].filter((x) => !focus.includes(x))].slice(0, 6);
  const open = (key: SetKey) => () => router.push({ pathname: "/set", params: { key } });
  const me = s.name.trim() || "Sam";
  const kinds: { title: string; say: string; go: () => void }[] = [
    { title: "Everyday", say: "“For here, thanks”", go: () => router.push("/everyday") },
    { title: "Your name", say: `“It’s under ${me}”`, go: open("name") },
    { title: "Words you swap", say: s.changed.length ? [...new Set(s.changed.map((x) => x.word.toLowerCase()))].slice(-3).join(", ") : "Say them and they’re yours again", go: open("swap") },
    { title: "Questions", say: "“What are you good at”", go: open("open") },
    { title: "On purpose", say: `“${me[0]}-${me[0]}-${me}”`, go: open("onpurpose") },
    { title: "Telling people", say: "“Heads up, I stutter”", go: open("telling") },
  ];
  return (
    <View style={{ flex: 1, backgroundColor: c.water.layers[2] }}>
      <StatusBar style="light" />
      <Water scene={scene} palette={c.water} calm={calm} />
      <Big color={c.on} size={40} top={62} calm={calm} wait={60}>{"What do you want\nto work on"}</Big>
      <Arrive>
        <Tile at={{ x: 20, y: 166, w: 350, h: 124 }} bright label="Sounds. Pick the ones you want" onPress={() => router.push("/pick")} style={{ paddingHorizontal: 18, paddingVertical: f.y(14), justifyContent: "space-between" }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <T size={18} strong color={c.stoneInk}>Sounds</T>
            <T color={c.stoneInk}>{focus.length ? `${focus.length} picked` : "All 26"}</T>
          </View>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            {show.map((x) => {
              const on = focus.includes(x);
              return (
                <View key={x} style={{ width: f.x(48), height: f.x(48), borderRadius: f.x(24), alignItems: "center", justifyContent: "center", backgroundColor: on ? "#0E6E7E" : "rgba(14,110,126,0.14)" }}>
                  <T size={20} strong color={on ? "#FFFFFF" : c.stoneInk}>{x}</T>
                </View>
              );
            })}
          </View>
        </Tile>
        {kinds.map((k, n) => (
          <Tile key={k.title} at={{ x: 20 + (n % 2) * 181, y: 302 + Math.floor(n / 2) * 118, w: 169, h: 106 }} label={`${k.title}. ${k.say}`} onPress={k.go} style={{ paddingHorizontal: 18, paddingVertical: f.y(13) }}>
            <T strong lines={1}>{k.title}</T>
            <T big size={19} color={c.on2} lines={2} style={{ marginTop: 3 }}>{k.say}</T>
          </Tile>
        ))}
        <Primary title="Mix it up" onPress={() => router.push({ pathname: "/practice", params: { set: "mix" } })} left={20} width={350} top={664} height={64} size={22} />
      </Arrive>
    </View>
  );
}
