import { NativeTabs } from "expo-router/unstable-native-tabs";
import type { SFSymbol } from "sf-symbols-typescript";
import { useSheetTokens } from "@/theme";

// The system tab bar: Liquid Glass on iOS 26, the classic bar before that.
const tab = (name: string, title: string, sf: SFSymbol, selected: SFSymbol = sf) => (
  <NativeTabs.Trigger name={name} disableAutomaticContentInsets>
    <NativeTabs.Trigger.Icon sf={{ default: sf, selected }} />
    <NativeTabs.Trigger.Label>{title}</NativeTabs.Trigger.Label>
  </NativeTabs.Trigger>
);

export default function TabsLayout() {
  const t = useSheetTokens();
  return (
    <NativeTabs tintColor={t.accent} minimizeBehavior="never">
      {tab("today", "Today", "sunrise", "sunrise.fill")}
      {tab("train", "Practice", "waveform")}
      {tab("progress", "Progress", "chart.bar", "chart.bar.fill")}
    </NativeTabs>
  );
}
