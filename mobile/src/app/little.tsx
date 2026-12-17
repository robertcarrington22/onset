// Every little win, newest first. A tiny one and a big one get the same row.
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { FlatList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCalm, useFlow, useFrame, useScene } from "@/flow";
import { Orb } from "@/flow-ui";
import { GlassRow, T } from "@/glass";
import { update, useStore } from "@/store";
import { confirm } from "@/ui";
import { Water } from "@/water/water";
import { whenWas } from "@/wins";

export default function Little() {
  const router = useRouter();
  const c = useFlow();
  const f = useFrame();
  const calm = useCalm();
  const inset = useSafeAreaInsets();
  const scene = useScene("sea");
  const wins = useStore((s) => s.wins);
  const list = wins.map((w, i) => ({ ...w, i })).reverse();
  // Only ones they added can be taken back. The rest happened.
  const remove = async (i: number) => {
    if (await confirm("Take this one off?", "It comes off your win count too.", "Take it off")) update((s) => ({ wins: s.wins.filter((_, k) => k !== i) }));
  };
  return (
    <View style={{ flex: 1, backgroundColor: c.water.layers[2] }}>
      <StatusBar style="light" />
      <Water scene={scene} palette={c.water} calm={calm} />
      <FlatList
        data={list}
        keyExtractor={(w) => String(w.i)}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: Math.max(inset.top + 8, f.y(60)) + 58, paddingHorizontal: f.x(20), paddingBottom: inset.bottom + 40, gap: 10 }}
        ListHeaderComponent={<View accessible accessibilityRole="header" style={{ marginBottom: 12 }}><T big size={50}>Little wins</T></View>}
        ListEmptyComponent={<T size={19} color={c.on2}>Your first one can be as small as saying your name</T>}
        renderItem={({ item }) => <GlassRow title={item.text} sub={whenWas(item.on)} onPress={item.from === "added" ? () => void remove(item.i) : undefined} label={`${item.text}. ${whenWas(item.on)}${item.from === "added" ? ". Take it off" : ""}`} />}
      />
      <Orb label="Back" icon="back" onPress={() => router.back()} left={16} top={60} on />
      <Orb label="Add a little win" icon="plus" onPress={() => router.push("/add-win")} left={330} top={60} on />
    </View>
  );
}
