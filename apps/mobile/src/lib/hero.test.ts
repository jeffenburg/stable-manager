import { describe, expect, it } from "vitest";
import { focalOnScreen, heroPlacement, WELCOME_HERO } from "./hero";

describe("hero placement", () => {
  const screen = { screenW: 390, screenH: 844 };

  it("always covers the screen, whatever the target", () => {
    for (const target of [
      { x: 0, y: 0 },
      { x: 1, y: 1 },
      { x: 0.5, y: 0.3 },
    ]) {
      const p = heroPlacement({ ...WELCOME_HERO, imageW: 1376, imageH: 768, ...screen, target });
      expect(p.left).toBeLessThanOrEqual(0);
      expect(p.top).toBeLessThanOrEqual(0);
      expect(p.left + p.width).toBeGreaterThanOrEqual(screen.screenW);
      expect(p.top + p.height).toBeGreaterThanOrEqual(screen.screenH);
    }
  });

  it("puts the horse's head in the upper-middle third, centred, on a 390 × 844 screen", () => {
    const p = heroPlacement({ ...WELCOME_HERO, imageW: 1376, imageH: 768, ...screen });
    const at = focalOnScreen(p, WELCOME_HERO.focus, screen.screenW, screen.screenH);
    expect(at.x).toBeCloseTo(0.5, 2);
    expect(at.y).toBeGreaterThan(0.22);
    expect(at.y).toBeLessThan(0.4);
  });

  it("is exactly cover at zoom 1 and larger beyond it", () => {
    const base = {
      imageW: 1376,
      imageH: 768,
      ...screen,
      focus: { x: 0.5, y: 0.5 },
      target: { x: 0.5, y: 0.5 },
    };
    const cover = heroPlacement({ ...base, zoom: 1 });
    expect(cover.height).toBeCloseTo(844, 6);
    expect(cover.top).toBe(0);
    const zoomed = heroPlacement({ ...base, zoom: 1.2 });
    expect(zoomed.height).toBeCloseTo(844 * 1.2, 6);
    expect(zoomed.top).toBeLessThan(0);
  });
});
