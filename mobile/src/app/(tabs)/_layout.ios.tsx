import { NativeTabs } from "expo-router/unstable-native-tabs";
import type { SFSymbol } from "sf-symbols-typescript";
import { useTabsHidden } from "@/chrome";
import { useTokens } from "@/theme";

// The system tab bar: Liquid Glass on iOS 26, the classic bar before that.
const tab = (name: string, title: string, sf: SFSymbol, selected: SFSymbol = sf) => (
  <NativeTabs.Trigger name={name}>
    <NativeTabs.Trigger.Icon sf={{ default: sf, selected }} />
    <NativeTabs.Trigger.Label>{title}</NativeTabs.Trigger.Label>
  </NativeTabs.Trigger>
);

export default function TabsLayout() {
  const t = useTokens();
  const hidden = useTabsHidden(); // Talk hides it during a turn, so nothing competes with Done
  return (
    <NativeTabs tintColor={t.accent} minimizeBehavior="never" hidden={hidden}>
      {tab("today", "Today", "sunrise", "sunrise.fill")}
      {tab("train", "Practice", "waveform")}
      {tab("talk", "Talk", "bubble.left.and.bubble.right", "bubble.left.and.bubble.right.fill")}
      {tab("progress", "Progress", "chart.bar", "chart.bar.fill")}
    </NativeTabs>
  );
}
