import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { DayTickOverlay } from "../components/DayTickOverlay";
import { WorldGate } from "../components/WorldGate";
import { colors, ToastHost, useAppAssets, useAppFonts } from "../ui";

// Keep the native splash up until the fonts and the first images are in, so nothing renders
// in a fallback face and the welcome hero never pops in.
void SplashScreen.preventAutoHideAsync();

/** Root layout: fonts, then the world, then the tabs with dev and gallery screens above them. */
export default function RootLayout() {
  const fontsReady = useAppFonts();
  const assetsReady = useAppAssets();
  const ready = fontsReady && assetsReady;

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  return (
    <>
      <StatusBar style="light" />
      <WorldGate>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.bg },
          }}
        >
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="dev" options={{ presentation: "card" }} />
          <Stack.Screen name="ui" options={{ presentation: "card" }} />
        </Stack>
        <DayTickOverlay />
      </WorldGate>
      <ToastHost />
    </>
  );
}
