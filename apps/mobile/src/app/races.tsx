import { useLocalSearchParams } from "expo-router";
import { RaceFinder } from "../components/racing/RaceFinder";

/**
 * The race finder as its own screen, opened from a horse's profile with `?horse=<id>`:
 * narrowed to the races that horse can run in, and Back returns to the horse (3 Dec
 * 2026: pushing the Racing tab sent Back home instead). The phone's Back does it; the
 * screen has no back link of its own (6 Dec 2026).
 */
export default function FindARaceScreen() {
  const { horse, fixture } = useLocalSearchParams<{ horse?: string; fixture?: string }>();
  return <RaceFinder horseId={horse} fixtureId={fixture} />;
}
