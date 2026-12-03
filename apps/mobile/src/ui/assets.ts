import { useAssets } from "expo-asset";

/** The images every cold start needs on screen at once, held behind the splash with the fonts. */
export const APP_ASSETS = {
  welcomeHero: require("../../assets/welcome-hero.png"),
  racingBg: require("../../assets/images/racing-bg.jpg"),
} as const;

/** Loads the welcome hero and the course photo so neither pops in. */
export function useAppAssets(): boolean {
  const [assets, error] = useAssets([APP_ASSETS.welcomeHero, APP_ASSETS.racingBg]);
  if (error) console.warn("[assets] failed to preload, showing them as they come", error.message);
  return assets !== undefined || error !== undefined;
}
