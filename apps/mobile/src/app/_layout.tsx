import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { WorldGate } from "../components/WorldGate";

/** Root layout. Dark everywhere; nothing renders until the world exists. */
export default function RootLayout() {
  return (
    <>
      <StatusBar style="light" />
      <WorldGate>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: "#0d110e" },
          }}
        />
      </WorldGate>
    </>
  );
}
