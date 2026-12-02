/**
 * Build-time configuration. EXPO_PUBLIC_* variables are inlined by Expo from
 * apps/mobile/.env* files; the fallbacks are the production values so a fresh
 * checkout works with no env file at all.
 */
export const API_URL = (
  process.env.EXPO_PUBLIC_API_URL ?? "https://stable-manager-api.vercel.app"
).replace(/\/$/, "");

/** Seed generated on first launch. */
export const DEFAULT_SEED = "42";
