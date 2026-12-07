import { useAssets } from "expo-asset";

/** The images every cold start needs on screen at once, held behind the splash with the fonts. */
export const APP_ASSETS = {
  welcomeHero: require("../../assets/welcome-hero.png"),
  racingBg: require("../../assets/images/racing-bg.jpg"),
  stablesBg: require("../../assets/images/racing-stables-bg.jpg"),
} as const;

/**
 * The photos a screen can sit on (6 Dec 2026): the racecourse everywhere by default, the
 * yard on the Yard tab. A new one is a line here and `background="<name>"` on its Screen.
 */
export const SCREEN_BACKGROUNDS = {
  course: APP_ASSETS.racingBg,
  stables: APP_ASSETS.stablesBg,
} as const;
export type ScreenBackground = keyof typeof SCREEN_BACKGROUNDS;

/** Loads the welcome hero and the screen photos so none pops in. */
export function useAppAssets(): boolean {
  const [assets, error] = useAssets([
    APP_ASSETS.welcomeHero,
    APP_ASSETS.racingBg,
    APP_ASSETS.stablesBg,
  ]);
  if (error) console.warn("[assets] failed to preload, showing them as they come", error.message);
  return assets !== undefined || error !== undefined;
}
