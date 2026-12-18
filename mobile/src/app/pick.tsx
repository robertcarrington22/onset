// Every starting sound in English, as many as they like, then how much to say.
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Pressable, View } from "react-native";
import Animated, { useAnimatedStyle, withSpring } from "react-native-reanimated";
import { Page } from "@/page";
import { planFor } from "@/engine/analysis";
import { face, useCalm, useFlow, useFrame, useScene } from "@/flow";
import { Big, Orb, Primary, Quiet } from "@/flow-ui";
import { Arrive, Choice, glassy, T } from "@/glass";
import { focusLabel } from "@/plan";
import { ALL_SOUNDS } from "@/sets";
import { update, useStore } from "@/store";
import { Water } from "@/water/water";

// A row each: plosives, fricatives, nasals with liquids and glides, then affricates with vowels.
const ROWS = ["p b t d k g", "f v th s z sh h", "m n l r w y", "ch j a e i o u"].map((r) => r.split(" "));

function Stone({ sound, on, onPress, calm }: { sound: string; on: boolean; onPress: () => void; calm: boolean }) {
  const c = useFlow();
  const f = useFrame();
  const wide = f.x(350), want = 47 * Math.min(1.6, f.text);
  const across = Math.floor((wide + 10) / (want + 10));
  const size = f.large ? Math.floor((wide - (across - 1) * 10) / across) : Math.min(50, f.x(47));
  const lift = useAnimatedStyle(() => ({ transform: [{ scale: calm ? 1 : withSpring(on ? 1 : 0.94, { damping: 14, stiffness: 160 }) }] }), [on, calm]);
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`Sound ${sound}`} onPress={onPress} hitSlop={2}>
      <Animated.View style={[lift, { width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center", backgroundColor: on ? c.water.stone : c.water.layers[5] }]}>
        <T size={22} strong cap={1.6} color={on ? c.stoneInk : "#FFFFFF"} style={{ fontFamily: face.strong }}>{sound}</T>
      </Animated.View>
    </Pressable>
  );
}

export default function PickSounds() {
  const router = useRouter();
  const c = useFlow();
  const f = useFrame();
  const calm = useCalm();
  const s = useStore((x) => x);
  const scene = useScene("sea");
  const focus = s.focus ?? [];
  const on = new Set(focus);
  const every = ALL_SOUNDS.every((x) => on.has(x));
  const plan = planFor(s.profile, s.hardSounds ?? []);
  const onPlan = Boolean(plan) && plan!.sounds.length === focus.length && plan!.sounds.every((x) => on.has(x));
  const length = Math.min(2, s.lineLength) as 0 | 1 | 2;
  const toggle = (x: string) => update({ focus: on.has(x) ? focus.filter((y) => y !== x) : [...focus, x] });
  const start = { title: focus.length ? "Start" : "Start with a mix", onPress: () => router.push("/practice") };
  const all = { title: every ? "Clear all" : "Pick all", onPress: () => update({ focus: every ? [] : [...ALL_SOUNDS] }) };
  const mine = plan && !onPlan ? { title: `Pick what shows up for you: ${focusLabel(plan.sounds)}`, onPress: () => update({ focus: plan.sounds }) } : null;
  const howMuch = <Choice label="How much to say" options={[[0, "Words"], [1, "Phrases"], [2, "Sentences"]] as const} value={length} onChange={(lineLength) => update({ lineLength })} />;

  // With large text the letters wrap and the page scrolls.
  if (f.large) {
    return (
      <Page title={"Pick your\nsounds"} foot={start}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {ROWS.flat().map((x) => <Stone key={x} sound={x} on={on.has(x)} calm={calm} onPress={() => toggle(x)} />)}
        </View>
        <Quiet {...all} color={c.on} />
        {mine ? <Quiet {...mine} color={c.on} /> : null}
        {howMuch}
      </Page>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: c.water.layers[2] }}>
      <StatusBar style="light" />
      <Water scene={scene} palette={c.water} calm={calm} />
      <Arrive wait={0}>
        <Orb label="Back to Practice" icon="back" onPress={() => router.back()} left={16} top={60} on />
        <Pressable accessibilityRole="button" onPress={all.onPress} style={({ pressed }) => [{ position: "absolute", right: f.x(16), top: f.y(60), height: 44, paddingHorizontal: 20, justifyContent: "center", opacity: pressed ? 0.7 : 1 }, glassy(false, 22)]}>
          <T strong>{all.title}</T>
        </Pressable>
      </Arrive>
      <Big color={c.on} size={52} top={112} calm={calm} wait={60}>{"Pick your\nsounds"}</Big>
      <Arrive>
        <View style={{ position: "absolute", left: f.x(20), width: f.x(350), top: f.y(238), height: f.y(264), justifyContent: "space-between" }}>
          {ROWS.map((row, r) => (
            <View key={r} style={{ flexDirection: "row", justifyContent: "space-around" }}>
              {row.map((x, i) => (
                <View key={x} style={{ marginTop: i % 2 ? 7 : 0 }}>
                  <Stone sound={x} on={on.has(x)} calm={calm} onPress={() => toggle(x)} />
                </View>
              ))}
            </View>
          ))}
        </View>
        {mine ? <Quiet {...mine} top={512} color={c.on} /> : null}
        <View style={{ position: "absolute", left: f.x(20), width: f.x(350), top: f.y(570) }}>
          {howMuch}
        </View>
      </Arrive>
      <Primary {...start} />
    </View>
  );
}
