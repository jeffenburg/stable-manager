import { Tabs } from "expo-router";
import { BottomTabBar } from "../../components/BottomTabBar";

/** The five tabs from DESIGN.md §14 with the custom bottom bar. */
export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: "#0d110e" } }}
      tabBar={(props) => <BottomTabBar {...props} />}
    >
      <Tabs.Screen name="index" options={{ title: "Home" }} />
      <Tabs.Screen name="yard" options={{ title: "Yard" }} />
      <Tabs.Screen name="racing" options={{ title: "Racing" }} />
      <Tabs.Screen name="market" options={{ title: "Market" }} />
      <Tabs.Screen name="office" options={{ title: "Office" }} />
    </Tabs>
  );
}
