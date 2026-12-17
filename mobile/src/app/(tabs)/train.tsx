// Practice. Where it starts: each tile shows the words inside it, not a picture.
import { useRouter } from "expo-router";
import { View } from "react-native";
import { useFlow, useFrame } from "@/flow";
import { Primary } from "@/flow-ui";
import { Pair, T, Tile } from "@/glass";
import type { SetKey } from "@/sets";
import { useStore } from "@/store";
import { TabPage } from "@/tab-page";

export default function Train() {
  const router = useRouter();
  const c = useFlow();
  const f = useFrame();
  const s = useStore((x) => x);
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
  // Six letters across, or three to a row with large text.
  const stone = f.large ? Math.min(f.x(48) * Math.min(1.5, f.text), (f.x(350) - 36 - 2 * 14) / 3) : f.x(48);
  const gap = Math.min(12, f.y(12));
  return (
    <TabPage head={"What do you want\nto work on"} size={40} top={62} at={166}>
      <View style={{ gap }}>
        <Tile bright label="Sounds. Pick the ones you want" onPress={() => router.push("/pick")} style={{ minHeight: f.y(124), paddingHorizontal: 18, paddingVertical: Math.min(14, f.y(14)), gap, justifyContent: "space-between" }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: 12 }}>
            <T size={18} strong color={c.stoneInk}>Sounds</T>
            <T color={c.stoneInk}>{focus.length ? `${focus.length} picked` : "All 26"}</T>
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 10 }}>
            {show.map((x) => {
              const on = focus.includes(x);
              return (
                <View key={x} style={f.large ? { width: "33.33%", alignItems: "center" } : null}>
                  <View style={{ width: stone, height: stone, borderRadius: stone / 2, alignItems: "center", justifyContent: "center", backgroundColor: on ? "#0E6E7E" : "rgba(14,110,126,0.14)" }}>
                    <T size={20} strong cap={1.7} color={on ? "#FFFFFF" : c.stoneInk}>{x}</T>
                  </View>
                </View>
              );
            })}
          </View>
        </Tile>
        {[0, 2, 4].map((n) => (
          <Pair key={n} gap={gap}>
            {kinds.slice(n, n + 2).map((k) => (
              <Tile key={k.title} label={`${k.title}. ${k.say}`} onPress={k.go} style={{ flexGrow: 1, minHeight: f.large ? undefined : f.y(106), paddingHorizontal: 15, paddingVertical: gap }}>
                <T size={f.width < 380 ? 16 : 17} strong wide={f.large ? undefined : f.x(169) - 30}>{k.title}</T>
                <T big size={19} color={c.on2} wide={f.large ? undefined : f.x(169) - 30} style={{ marginTop: 3 }}>{k.say}</T>
              </Tile>
            ))}
          </Pair>
        ))}
        <View style={{ marginTop: f.y(6) }}><Primary inline title="Mix it up" onPress={() => router.push({ pathname: "/practice", params: { set: "mix" } })} width={350} height={64} size={22} /></View>
      </View>
    </TabPage>
  );
}
