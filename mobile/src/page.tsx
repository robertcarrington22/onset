// A page of glass on deep water: round back button, large title, things in a column,
// and at most one button fixed at the bottom.
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import type { ReactNode } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCalm, useFlow, useFrame, useScene, type Place } from "@/flow";
import { Floor, Orb, Primary } from "@/flow-ui";
import { Arrive, T } from "@/glass";
import { Water } from "@/water/water";

export function Page({ title, note, middle, right, onBack, foot, gap = 10, place = "sea", close, size = 46, children }: { title?: string; note?: string; middle?: string; right?: ReactNode; onBack?: () => void; foot?: { title: string; onPress: () => void } | null; gap?: number; place?: Place; close?: boolean; size?: number; children: ReactNode }) {
  const router = useRouter();
  const c = useFlow();
  const f = useFrame();
  const calm = useCalm();
  const inset = useSafeAreaInsets();
  const scene = useScene(place);
  const back = onBack ?? (() => (router.canGoBack() ? router.back() : router.replace("/today")));
  return (
    <View style={{ flex: 1, backgroundColor: c.water.layers[place === "mind" ? 5 : 2] }}>
      <StatusBar style="light" />
      <Water scene={scene} palette={c.water} calm={calm} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingTop: Math.max(inset.top + 8, f.y(60)) + 44, paddingHorizontal: f.x(20), paddingBottom: foot ? f.y(150) : inset.bottom + 40 }}
      >
        <Arrive>
          {title ? <View accessible accessibilityRole="header" style={{ marginTop: f.y(14) }}><T big size={size}>{title}</T></View> : null}
          {note ? <T size={19} color={c.on2} style={{ marginTop: 8 }}>{note}</T> : null}
          <View style={{ marginTop: title ? f.y(20) : f.y(8), gap }}>{children}</View>
        </Arrive>
      </ScrollView>
      <Arrive wait={0} style={{ position: "absolute", left: 0, right: 0, top: 0 }}>
        <Orb label={close ? "Close" : "Back"} icon={close ? "close" : "back"} onPress={back} left={16} top={60} on />
        {middle ? <View pointerEvents="none" style={{ position: "absolute", left: f.x(70), right: f.x(70), top: f.y(60), height: 44, justifyContent: "center" }}><T strong center lines={1} cap={1.6}>{middle}</T></View> : null}
        {right}
      </Arrive>
      {foot ? <><Floor deep={5} /><Primary title={foot.title} onPress={foot.onPress} top={732} height={64} size={22} /></> : null}
    </View>
  );
}
