import { useLocalSearchParams } from "expo-router";
import { RaceFinder } from "../../components/racing/RaceFinder";

/** Racing: the race finder and the entries calendar (DESIGN.md §14). */
export default function RacingScreen() {
  const { fixture, view } = useLocalSearchParams<{ fixture?: string; view?: string }>();
  return <RaceFinder fixtureId={fixture} initialView={view === "season" ? "season" : undefined} />;
}
