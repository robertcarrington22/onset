// The frame Today, Practice and Progress share: a large heading on the water and glass
// under it. On most phones it all fits and holds still. With larger text, or on a small
// phone, it scrolls, so nothing has to be cut off to fit.
import { useIsFocused } from "expo-router/react-navigation";
import { StatusBar } from "expo-status-bar";
import { useState, type ReactNode } from "react";
import { ScrollView, View, type LayoutChangeEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCalm, useFlow, useFrame, useScene } from "@/flow";
import { Big, Orb } from "@/flow-ui";
import { Arrive } from "@/glass";
import type { IconName } from "@/ui";
import { Water } from "@/water/water";

type Props = {
  head: string;
  size: number;
  top: number; // the heading's spot on the design
  at: number; // where the glass starts, unless the heading needs more room
  across?: number;
  shore?: boolean; // the heading stands on the bank, above the water
  rings?: number;
  orb?: { label: string; icon: IconName; onPress: () => void };
  children: ReactNode;
};

export function TabPage({ head, size, top, at, across = 342, shore, rings, orb, children }: Props) {
  const c = useFlow();
  const f = useFrame();
  const calm = useCalm();
  const here = useIsFocused();
  const inset = useSafeAreaInsets();
  const [bank, setBank] = useState(0);
  const [view, setView] = useState(0);
  const [all, setAll] = useState(0);
  const tall = (set: (h: number) => void) => (e: LayoutChangeEvent) => set(Math.round(e.nativeEvent.layout.height));
  // Words on the bank are dark. Once they'd reach the water or scroll with the glass, the
  // water comes up over the whole page and they turn white.
  const dry = Boolean(shore) && f.text < 1.15 && f.y(top) + bank <= f.y(214) && all - view <= f.y(60);
  const bankScene = useScene("today");
  const sea = useScene("sea");
  const light = !dry || c.dark;
  return (
    <View style={{ flex: 1, backgroundColor: dry ? c.bg : c.water.layers[2] }}>
      <StatusBar style={light ? "light" : "dark"} />
      <Water scene={dry ? bankScene : sea} palette={c.water} rings={rings} calm={calm} />
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        showsVerticalScrollIndicator={false}
        alwaysBounceVertical={false}
        onLayout={tall(setView)}
        onContentSizeChange={(_, h) => setAll(Math.round(h))}
        contentContainerStyle={{ paddingTop: f.y(top), paddingBottom: inset.bottom + 16 }}
      >
        <View style={{ minHeight: f.y(at - top), paddingBottom: f.y(18) }}>
          <View onLayout={tall(setBank)} style={{ marginLeft: f.x(24) }}>
            {here || !shore ? <Big color={dry ? c.ink : c.on} size={size} calm={calm} wait={shore ? 180 : 60} style={{ width: f.x(across) }}>{head}</Big> : null}
          </View>
        </View>
        <Arrive style={{ paddingHorizontal: f.x(20) }}>{children}</Arrive>
        {orb ? (
          <Arrive wait={0} style={{ position: "absolute", left: 0, right: 0, top: 0 }}>
            <Orb label={orb.label} icon={orb.icon} onPress={orb.onPress} left={326} top={60} on={!dry} />
          </Arrive>
        ) : null}
      </ScrollView>
    </View>
  );
}
