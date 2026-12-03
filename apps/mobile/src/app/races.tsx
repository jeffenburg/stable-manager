import { useLocalSearchParams, useRouter } from "expo-router";
import { RaceFinder } from "../components/racing/RaceFinder";
import { useWorldStore } from "../state/world-store";

/**
 * The race finder as its own screen, opened from a horse's profile with `?horse=<id>`:
 * narrowed to the races that horse can run in, and Back returns to the horse (3 Dec
 * 2026: pushing the Racing tab sent Back home instead).
 */
export default function FindARaceScreen() {
  const { horse } = useLocalSearchParams<{ horse?: string }>();
  const router = useRouter();
  const name = useWorldStore((s) => s.world?.horses.find((h) => h.id === horse)?.name ?? "Horse");
  return (
    <RaceFinder
      horseId={horse}
      back={{
        label: name,
        onPress: () => (router.canGoBack() ? router.back() : router.replace("/(tabs)")),
      }}
    />
  );
}
