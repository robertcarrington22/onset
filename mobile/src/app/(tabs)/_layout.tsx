import { Tabs } from "expo-router";
import { useTabsHidden } from "@/chrome";
import { useTokens } from "@/theme";
import { Icon, type IconName } from "@/ui";

// Web and Android. iPhone gets the system tab bar from _layout.ios.tsx.
const tab = (title: string, name: IconName) => ({
  title,
  tabBarIcon: ({ color }: { color: unknown }) => <Icon name={name} color={String(color)} />,
});

export default function TabsLayout() {
  const t = useTokens();
  const hidden = useTabsHidden(); // Talk hides it during a turn, so nothing competes with Done
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: t.accent,
        tabBarInactiveTintColor: t.muted,
        tabBarLabelStyle: { fontFamily: "SourceSans3_400Regular", fontSize: 13 },
        tabBarStyle: hidden ? { display: "none" } : { backgroundColor: t.paper, borderTopColor: t.line },
        sceneStyle: { backgroundColor: t.bg },
      }}
    >
      <Tabs.Screen name="today" options={tab("Today", "today")} />
      <Tabs.Screen name="train" options={tab("Practice", "practice")} />
      <Tabs.Screen name="talk" options={tab("Talk", "talk")} />
      <Tabs.Screen name="progress" options={tab("Progress", "progress")} />
    </Tabs>
  );
}
