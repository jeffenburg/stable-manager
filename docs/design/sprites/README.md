# Race view sprites — art spec

Brief recorded 3 Dec 2026 (DESIGN.md §8 "Third pass: pixel-art runners"). Nothing here is
drawn yet; this file is the spec the assets must meet. Original art only: no assets, traces
or palettes from any existing game. The sheet may start from an image model, then is cleaned
by hand to one palette and one pixel grid.

## Procedural first (3 Dec 2026)

Before any sheet is drawn, the runner is `apps/mobile/src/components/racing/RunnerSprite.tsx`:
a horse and jockey built from parts in the 64 × 44 box below and posed by the joint angles
in `apps/mobile/src/lib/gallop.ts` (eight rotary-gallop keys, interpolated; labouring and
pushed-along blended in). Proportions follow the standard galloping-thoroughbred profile:
body about two heads long and one head deep, neck a head and a half, legs as long as the
body is deep. Judge it in the dev screen's **Sprite lab**. Everything below still applies to
a drawn sheet if the procedural horse falls short.

## Reference

Classic side-on racing games: flat, bold, readable at phone size. Horses face right; the
left-facing set is a mirror.

## Frames

- Drawn at **64×48 px**, rendered at **2×** with nearest-neighbour scaling (no smoothing).
- **Gallop cycle**: 8 frames.
- **Labouring**: 2 frames (head lower, stride shorter), used when logged energy is low.
- **Pushed along**: 1 jockey pose, used on `kicked` and `challenged`.

## Layers per frame

| Layer | Content | Runtime |
| --- | --- | --- |
| Horse body | One master, five coats by palette swap: bay, chestnut, grey, black, brown | Coat from the horse |
| Jockey | Separate layer with three mask regions: body, sleeves, cap | Filled from the silks spec (`SilksSpec`) |
| Saddlecloth | Plain cloth with room for a two-digit number | Racecard number rendered on; our horse's accent ring sits around it |

## Scene

- Sky: gradient by time of day and the fixture's weather.
- Far layer: stands or trees, by track prestige and region.
- Rails, then the track band in the surface colour with a subtle texture, furlong markers
  and the finish post, all pixel art.
- Three parallax speeds.
- Pseudo-depth: the lateral slot maps to a vertical offset of a few pixels and a scale from
  100% at the near rail to 88% at the far rail, drawn far to near so overlaps read.

## Motion

Three gaits, blended by speed against par and the effort state (DESIGN.md §8 "Gaits"):
canter (three-beat, collected, head high and nodding, ~0.6 s a stride) below 70% of par
and before the Off or after the line; the racing gallop (~0.45 s) otherwise; flat out
(stretched, frame lower, neck out and head low, jockey driving, ~0.42 s) when driven or
above 104% of par; a 0.4 s blend between them. Labouring modifies any gait: shorter and
choppier, head up and rolling, more bounce. In the procedural runner these are the three
key tables in `apps/mobile/src/lib/gallop.ts`; a drawn sheet would need a cycle per gait.
Stride phase drives the frame index. The bob and effort states the view already computes
drive scale and the labouring and pushed frames. Trails stay as a faint streak behind the
saddlecloth. Cue words stay. (The leader's name tag was removed on 2 Dec 2026 because it
never fitted; the brief's "name tag stays" needs a decision before it returns.)

## Delivery

- One sprite atlas (PNG) with a JSON map of frame rectangles; transforms select frames,
  never per-frame image swaps, so Reanimated keeps the whole view on the UI thread.
- Target 60 fps with 16 runners on a mid-range Android.
- The discs stay as a fallback behind a dev toggle until the sprites read well on the phone.
- To judge the look: the dev screen's **Random race** opens a random scheduled race on a
  synthetic field straight into the live view, writing nothing to the world.
