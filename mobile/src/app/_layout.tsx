import "@/engine/polyfill";
import { useFonts } from "expo-font";
import { Fraunces_600SemiBold } from "@expo-google-fonts/fraunces";
import { HankenGrotesk_500Medium, HankenGrotesk_600SemiBold } from "@expo-google-fonts/hanken-grotesk";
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

const TASKS = ["short", "quiet", "soon", "rehearse", "checkin", "real/set", "real/report"];

export default function Layout() {
  const [loaded] = useFonts({
    Fraunces_600SemiBold,
    HankenGrotesk_500Medium,
    HankenGrotesk_600SemiBold,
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
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.bg } }}>
        {/* Tasks you finish come up from the bottom; places you browse push in. */}
        {/* Practice is the same water as Today, so it fades in instead and the water carries on. */}
        <Stack.Screen name="practice" options={{ presentation: "fullScreenModal", animation: "fade", gestureEnabled: false }} />
        {TASKS.map((name) => (
          <Stack.Screen key={name} name={name} options={{ presentation: "fullScreenModal", gestureEnabled: false }} />
        ))}
      </Stack>
    </SafeAreaProvider>
  );
}
