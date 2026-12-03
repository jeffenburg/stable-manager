/**
 * Where a full-bleed hero image sits on a screen (DESIGN.md §14 "Welcome", 3 Dec 2026):
 * covered, zoomed a little past cover for room to move, and placed so that a focal point
 * in the image (the horse's head) lands on a chosen point of the screen, as far as the
 * image's edges allow. Pure, so the crop can be checked without a device.
 */
export interface HeroPlacement {
  width: number;
  height: number;
  left: number;
  top: number;
}

export function heroPlacement(input: {
  imageW: number;
  imageH: number;
  screenW: number;
  screenH: number;
  /** The focal point in the image, 0..1 across and down. */
  focus: { x: number; y: number };
  /** Where on the screen it should land, 0..1 across and down. */
  target: { x: number; y: number };
  /** Scale beyond cover; 1 is exactly cover. */
  zoom?: number;
}): HeroPlacement {
  const { imageW, imageH, screenW, screenH, focus, target } = input;
  const zoom = input.zoom ?? 1;
  const scale = Math.max(screenW / imageW, screenH / imageH) * zoom;
  const width = imageW * scale;
  const height = imageH * scale;
  // Edges may never show: the image's left/top sits between (screen − image) and 0.
  const left = Math.min(0, Math.max(screenW - width, target.x * screenW - focus.x * width));
  const top = Math.min(0, Math.max(screenH - height, target.y * screenH - focus.y * height));
  return { width, height, left, top };
}

/** Where the focal point ends up on the screen, 0..1, for a placement. */
export function focalOnScreen(
  p: HeroPlacement,
  focus: { x: number; y: number },
  screenW: number,
  screenH: number,
): { x: number; y: number } {
  return {
    x: (p.left + focus.x * p.width) / screenW,
    y: (p.top + focus.y * p.height) / screenH,
  };
}

/** The welcome hero: 1376 × 768, the horse's head at about (36%, 22%). */
export const WELCOME_HERO = {
  width: 1376,
  height: 768,
  focus: { x: 0.355, y: 0.22 },
  /** The head in the upper-middle third of the screen, centred. */
  target: { x: 0.5, y: 0.3 },
  zoom: 1.22,
} as const;
