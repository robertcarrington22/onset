import "@/engine/polyfill";
import { useFonts } from "expo-font";
import { Fraunces_600SemiBold } from "@expo-google-fonts/fraunces";
import { IBMPlexMono_500Medium } from "@expo-google-fonts/ibm-plex-mono";
import { SourceSans3_400Regular, SourceSans3_600SemiBold } from "@expo-google-fonts/source-sans-3";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { Appearance, Platform } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { layOutReminders } from "@/reminders";
import { useStore } from "@/store";
import { useTokens } from "@/theme";

SplashScreen.preventAutoHideAsync();

export default function Layout() {
  const [loaded] = useFonts({
    Fraunces_600SemiBold,
    IBMPlexMono_500Medium,
    SourceSans3_400Regular,
    SourceSans3_600SemiBold,
  });
  const appearance = useStore((s) => s.appearance);
  const t = useTokens();

  useEffect(() => {
    if (Platform.OS !== "web") Appearance.setColorScheme(appearance || "unspecified");
  }, [appearance]);

  useEffect(() => {
    void layOutReminders().catch(() => {});
  }, []);

  useEffect(() => {
    if (loaded) SplashScreen.hideAsync();
  }, [loaded]);

  if (!loaded) return null;

  return (
    <SafeAreaProvider>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.bg } }} />
    </SafeAreaProvider>
  );
}
