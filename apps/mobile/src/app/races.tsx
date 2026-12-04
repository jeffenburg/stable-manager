import { useLocalSearchParams, useRouter } from "expo-router";
import { RaceFinder } from "../components/racing/RaceFinder";
import { useWorldStore } from "../state/world-store";

/**
 * The race finder as its own screen, opened from a horse's profile with `?horse=<id>`:
 * narrowed to the races that horse can run in, and Back returns to the horse (3 Dec
 * 2026: pushing the Racing tab sent Back home instead).
 */
export default function FindARaceScreen() {
  const { horse, fixture } = useLocalSearchParams<{ horse?: string; fixture?: string }>();
  const router = useRouter();
  const name = useWorldStore((s) => s.world?.horses.find((h) => h.id === horse)?.name ?? null);
  return (
    <RaceFinder
      horseId={horse}
      fixtureId={fixture}
      back={{
        label: name ?? "Back",
        onPress: () => (router.canGoBack() ? router.back() : router.replace("/(tabs)")),
      }}
    />
  );
}
