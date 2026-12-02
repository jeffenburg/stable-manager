import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";

/** Root layout. Dark everywhere; the tab navigator arrives in step 4. */
export default function RootLayout() {
  return (
    <>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: "#0d110e" },
        }}
      />
    </>
  );
}
