import {
  BarlowCondensed_700Bold,
  BarlowCondensed_800ExtraBold,
} from "@expo-google-fonts/barlow-condensed";
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from "@expo-google-fonts/inter";
import { useFonts } from "expo-font";

/**
 * Loads the two families from the design notes (names match tokens.fontFamily) and the
 * paper's two serifs (DESIGN.md §14 "News"), bundled under assets/fonts because adding the
 * font packages needs an install the running dev server would block.
 */
export function useAppFonts(): boolean {
  const [loaded, error] = useFonts({
    BarlowCondensed_700Bold,
    BarlowCondensed_800ExtraBold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    PlayfairDisplay_900Black: require("../../assets/fonts/PlayfairDisplay_900Black.ttf"),
    PlayfairDisplay_700Bold: require("../../assets/fonts/PlayfairDisplay_700Bold.ttf"),
    LibreBaskerville_400Regular: require("../../assets/fonts/LibreBaskerville_400Regular.ttf"),
    LibreBaskerville_400Regular_Italic: require("../../assets/fonts/LibreBaskerville_400Regular_Italic.ttf"),
    LibreBaskerville_700Bold: require("../../assets/fonts/LibreBaskerville_700Bold.ttf"),
  });
  if (error) console.warn("[fonts] failed to load, falling back to system fonts", error.message);
  return loaded || error !== null;
}
