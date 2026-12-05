import { memo } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { type SharedValue, useAnimatedStyle } from "react-native-reanimated";

/**
 * The scenery beyond the far rail (DESIGN.md §8 "Presentation", 3 Dec 2026): every track
 * its own trees, stand and colours, and every race day its own crowd. The spec is drawn
 * once from the track id, its prestige and the day (a weekday, a weekend or evening
 * meeting, a big race), so the same track always looks the same and a Saturday at Ascot
 * is not a Tuesday at Wolverhampton. Nothing here is saved: it is read from the world.
 */

/** 0 a weekday card, 1 a weekend or evening meeting, 2 a big race day. */
export type CrowdLevel = 0 | 1 | 2;

export interface SceneInput {
  /** The track id, so a track always draws the same. */
  seed: string;
  prestige: number;
  crowd: CrowdLevel;
  /** The gallops (DESIGN.md §6, 5 Dec 2026): open heath, no stand, no crowd. */
  gallops?: boolean;
}

type TreeStyle = "round" | "tall" | "mixed";
type ApronKind = "marquee" | "truck" | "bookies" | "screen" | "van";

interface ApronItemSpec {
  id: string;
  kind: ApronKind;
  width: number;
  colour: string;
  alt: string;
}

export interface SceneSpec {
  crowd: CrowdLevel;
  trees: { style: TreeStyle; density: number; colour: string; alt: string; trunk: string };
  hedge: boolean;
  fence: boolean;
  stand: {
    width: number;
    tiers: number;
    roof: number;
    roofColour: string;
    bodyColour: string;
    tierColour: string;
    crowd: number;
    rows: number;
    flags: boolean;
  };
  apron: readonly ApronItemSpec[];
  /** People along the far rail per tile, in this many ranks down to the rail; on a big day some of them jump. */
  railPeople: number;
  railRanks: number;
  jumping: boolean;
  /** Where the tile's shapes sit, 0–1 of the tile width, from the seed. */
  layout: readonly number[];
}

function hash(s: string): number {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
}
/** mulberry32: small, deterministic, enough for scenery. */
function rngFrom(seed: number): () => number {
  let a = seed || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function pickFrom<T>(next: () => number, xs: readonly T[]): T {
  return xs[Math.floor(next() * xs.length)] as T;
}

const TREE_GREENS = ["#2f5a2b", "#35662f", "#2a4f33", "#3f6b2a", "#2c5538"];
const TREE_ALTS = ["#4a7a3a", "#5b8a3c", "#3e6e45", "#6a8f3a", "#497a4c"];
const ROOFS = ["#3b3f46", "#5a3b2e", "#2e4a5a", "#6b6b6b", "#8a2b2b", "#2f4f3f"];
const BODIES = ["#d9d3c4", "#b9b1a2", "#e4ddd0", "#a9b4bd", "#c9b79a", "#e8e0d2"];
const TIERS = ["#8d9aa6", "#7f8b8f", "#9aa6b2", "#8a7f74", "#7a8a9a"];
const TENTS = ["#f1ece2", "#e9e4d8", "#f4f0e8"];
const TRUCKS = ["#c8473b", "#3b6fb5", "#e0a62c", "#5c9a5c", "#7b4fa3", "#e07a3a"];

export function sceneFor(input: SceneInput): SceneSpec {
  const next = rngFrom(hash(input.seed));
  const treeStyle = pickFrom<TreeStyle>(next, ["round", "tall", "mixed", "round", "mixed"]);
  const density = 1 + Math.floor(next() * 3); // 1–3
  const prestige = input.prestige;
  const crowdMult = [1, 1.8, 3.2][input.crowd] as number;
  const base =
    prestige >= 4
      ? { width: 380, tiers: 2, roof: 8, crowd: 46 }
      : prestige >= 2
        ? { width: 150 + Math.floor(next() * 40), tiers: 1, roof: 6, crowd: 18 }
        : { width: 90 + Math.floor(next() * 30), tiers: 1, roof: 5, crowd: 12 };
  const apronCount = [
    prestige >= 3 ? 1 : 0,
    2 + (prestige >= 3 ? 1 : 0),
    6 + (prestige >= 4 ? 1 : 0),
  ][input.crowd] as number;
  const kinds: readonly ApronKind[] =
    input.crowd === 2
      ? ["marquee", "truck", "screen", "truck", "marquee", "van", "bookies", "marquee"]
      : input.crowd === 1
        ? ["truck", "marquee", "bookies", "van"]
        : ["bookies", "van"];
  const apron: ApronItemSpec[] = [];
  for (let i = 0; i < apronCount; i++) {
    const kind = kinds[i % kinds.length] as ApronKind;
    apron.push({
      id: `${kind}-${i}`,
      kind,
      width:
        kind === "marquee"
          ? 44 + Math.floor(next() * 16)
          : kind === "screen"
            ? 36
            : kind === "bookies"
              ? 14
              : 26,
      colour:
        kind === "marquee"
          ? pickFrom(next, TENTS)
          : kind === "screen"
            ? "#1d2228"
            : pickFrom(next, TRUCKS),
      alt: pickFrom(next, TRUCKS),
    });
  }
  const layout = Array.from({ length: 8 }, () => next());
  if (input.gallops) {
    return {
      crowd: 0,
      trees: {
        style: treeStyle,
        density,
        colour: pickFrom(next, TREE_GREENS),
        alt: pickFrom(next, TREE_ALTS),
        trunk: "#4a3a2a",
      },
      hedge: true,
      fence: false,
      stand: {
        ...base,
        width: 0,
        crowd: 0,
        rows: 0,
        flags: false,
        roofColour: "#000",
        bodyColour: "#000",
        tierColour: "#000",
      },
      apron: [],
      railPeople: 0,
      railRanks: 0,
      jumping: false,
      layout,
    };
  }
  return {
    crowd: input.crowd,
    trees: {
      style: treeStyle,
      density,
      colour: pickFrom(next, TREE_GREENS),
      alt: pickFrom(next, TREE_ALTS),
      trunk: "#4a3a2a",
    },
    hedge: next() < 0.6,
    fence: next() < 0.5,
    stand: {
      ...base,
      roofColour: pickFrom(next, ROOFS),
      bodyColour: pickFrom(next, BODIES),
      tierColour: pickFrom(next, TIERS),
      crowd: Math.round(base.crowd * crowdMult),
      rows: input.crowd === 2 ? 3 : input.crowd === 1 ? 2 : 1,
      flags: input.crowd === 2 || prestige >= 4,
    },
    apron,
    railPeople: [3, 16, 54][input.crowd] as number,
    railRanks: [1, 2, 3][input.crowd] as number,
    jumping: input.crowd === 2,
    layout,
  };
}

/** The width the stand and its apron take together. */
export function standBlockWidth(spec: SceneSpec): number {
  return spec.stand.width + spec.apron.reduce((n, a) => n + a.width + 6, 0);
}

/** The crowd's colours: a mix of clothes, drawn as pixels. */
const CROWD = [
  "#e8e2d4",
  "#b94a3a",
  "#3b5a8a",
  "#d9a441",
  "#5c7a44",
  "#2b2a2e",
  "#c77aa0",
  "#f0f0f0",
];

interface Tree {
  key: string;
  left: number;
  w: number;
  h: number;
  alt: boolean;
}

/** One tile of the far layer: trees, hedge, fence and the people along the rail. */
export const FarTile = memo(function FarTile({
  spec,
  width,
  index,
  bob,
}: {
  spec: SceneSpec;
  width: number;
  index: number;
  /** 0..1 and back, for the jumping few on a big day. */
  bob?: SharedValue<number>;
}) {
  const jumpStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -(bob?.value ?? 0) * 2 }],
  }));
  const L = spec.layout;
  const at = (k: number) => Math.floor((L[k % L.length] ?? 0.5) * (width - 50));
  const trees: Tree[] = [];
  const count = 2 + spec.trees.density * 2;
  for (let i = 0; i < count; i++) {
    const tall = spec.trees.style === "tall" || (spec.trees.style === "mixed" && i % 2 === 1);
    const w = tall ? 10 + ((i * 3) % 6) : 22 + ((i * 7) % 20);
    const h = tall ? 26 + ((i * 5) % 12) : 16 + ((i * 5) % 16);
    const left = (at(i) + i * 23) % (width - w);
    trees.push({ key: `t${i}-${left}`, left, w, h, alt: i % 3 === 1 });
  }
  // The crowd stands in ranks from the rail back: the front rank on the rail itself, the
  // ranks behind a little higher and dimmer. On a big day one in five of them is jumping.
  const people = Array.from({ length: spec.railPeople }, (_, i) => {
    const left = (hash(`${index}/${i}`) % (width - 4)) + 2;
    const rank = i % spec.railRanks;
    return {
      key: `p${i}-${left}`,
      left,
      colour: CROWD[(i + index) % CROWD.length] as string,
      h: 5 + (i % 3),
      bottom: -8 + rank * 3,
      dim: rank > 0 ? 1 - rank * 0.15 : 1,
      jumps: spec.jumping && i % 5 === 2,
    };
  });
  const standing = people.filter((p) => !p.jumps);
  const jumping = people.filter((p) => p.jumps);
  return (
    <View style={[styles.tile, { width }]}>
      {spec.hedge ? <View style={[styles.hedge, { left: at(6), width: 60 + at(7) / 4 }]} /> : null}
      {trees.map((t) => (
        <View key={t.key} style={[styles.treeWrap, { left: t.left, width: t.w, height: t.h + 4 }]}>
          <View
            style={[
              styles.tree,
              {
                width: t.w,
                height: t.h,
                borderRadius: t.w / 2,
                backgroundColor: t.alt ? spec.trees.alt : spec.trees.colour,
              },
            ]}
          />
          <View style={[styles.trunk, { left: t.w / 2 - 1, backgroundColor: spec.trees.trunk }]} />
        </View>
      ))}
      {spec.fence ? <View style={styles.fence} /> : null}
      {standing.map((p) => (
        <View
          key={p.key}
          style={[
            styles.person,
            {
              left: p.left,
              height: p.h,
              bottom: p.bottom,
              backgroundColor: p.colour,
              opacity: p.dim,
            },
          ]}
        >
          <View style={[styles.head, { backgroundColor: p.colour }]} />
        </View>
      ))}
      {jumping.length > 0 ? (
        <Animated.View style={[StyleSheet.absoluteFill, jumpStyle]} pointerEvents="none">
          {jumping.map((p) => (
            <View
              key={p.key}
              style={[
                styles.person,
                {
                  left: p.left,
                  height: p.h,
                  bottom: p.bottom,
                  backgroundColor: p.colour,
                  opacity: p.dim,
                },
              ]}
            >
              <View style={[styles.head, { backgroundColor: p.colour }]} />
            </View>
          ))}
        </Animated.View>
      ) : null}
    </View>
  );
});

/** The stand with its apron: marquees, trucks and boards to its left, flags on a big day. */
export const StandBlock = memo(function StandBlock({
  spec,
  bob,
}: {
  spec: SceneSpec;
  bob?: SharedValue<number>;
}) {
  const s = spec.stand;
  const jumpStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -(bob?.value ?? 0) * 2 }],
  }));
  const tierH = 11;
  const bodyH = s.tiers * tierH + 6;
  const windows = Array.from({ length: Math.floor((s.width - 8) / 10) }, (_, i) => 4 + i * 10);
  const perRow = Math.ceil(s.crowd / s.rows);
  const rows = Array.from({ length: s.rows }, (_, r) => r);
  const flags = s.flags
    ? Array.from({ length: Math.floor(s.width / 16) }, (_, i) => 6 + i * 16)
    : [];
  const apronWidth = standBlockWidth(spec) - s.width;
  const blockWidth = apronWidth + s.width;
  // The lawn: the crowd in front of the stand and its apron, in ranks down to the rail.
  const lawn = Array.from({ length: spec.railRanks * Math.round(blockWidth / 5) }, (_, i) => {
    const rank = i % spec.railRanks;
    const left = (hash(`lawn/${s.width}/${i}`) % (blockWidth - 4)) + 2;
    return {
      key: `l${i}-${left}`,
      left,
      bottom: -8 + rank * 3,
      h: 5 + (i % 3),
      colour: CROWD[(i * 3 + rank) % CROWD.length] as string,
      dim: rank > 0 ? 1 - rank * 0.15 : 1,
      jumps: spec.jumping && i % 5 === 1,
    };
  });
  return (
    <View style={[styles.block, { width: blockWidth }]}>
      {lawn
        .filter((p) => !p.jumps)
        .map((p) => (
          <View
            key={p.key}
            style={[
              styles.person,
              {
                left: p.left,
                height: p.h,
                bottom: p.bottom,
                backgroundColor: p.colour,
                opacity: p.dim,
              },
            ]}
          >
            <View style={[styles.head, { backgroundColor: p.colour }]} />
          </View>
        ))}
      {spec.jumping ? (
        <Animated.View style={[StyleSheet.absoluteFill, jumpStyle]} pointerEvents="none">
          {lawn
            .filter((p) => p.jumps)
            .map((p) => (
              <View
                key={p.key}
                style={[
                  styles.person,
                  {
                    left: p.left,
                    height: p.h,
                    bottom: p.bottom,
                    backgroundColor: p.colour,
                    opacity: p.dim,
                  },
                ]}
              >
                <View style={[styles.head, { backgroundColor: p.colour }]} />
              </View>
            ))}
        </Animated.View>
      ) : null}
      <View style={[styles.apron, { width: apronWidth }]}>
        {spec.apron.map((a) => (
          <ApronItem key={a.id} kind={a.kind} width={a.width} colour={a.colour} alt={a.alt} />
        ))}
      </View>
      <View style={{ width: s.width, height: bodyH + s.roof + 4 + s.rows * 5 }}>
        {flags.length > 0 ? (
          <View style={styles.flagRow}>
            {flags.map((left) => (
              <View
                key={left}
                style={[
                  styles.flag,
                  { left, backgroundColor: CROWD[(left / 16 + 1) % CROWD.length] },
                ]}
              />
            ))}
          </View>
        ) : null}
        <View style={[styles.roof, { height: s.roof, backgroundColor: s.roofColour }]} />
        <View style={[styles.standBody, { height: bodyH, backgroundColor: s.bodyColour }]}>
          {Array.from({ length: s.tiers }, (_, tier) => 3 + tier * tierH).map((top) => (
            <View
              key={top}
              style={[styles.tier, { top, height: tierH - 3, backgroundColor: s.tierColour }]}
            >
              {windows.map((left) => (
                <View key={left} style={[styles.window, { left }]} />
              ))}
            </View>
          ))}
        </View>
        {rows.map((r) => (
          <View key={r} style={styles.crowdRow}>
            {Array.from({ length: perRow }, (_, i) => ({
              left: 3 + ((i * ((s.width - 8) / perRow) + r * 3) % (s.width - 6)),
              h: 3 + ((i * 7 + r) % 3),
              colour: CROWD[(i * 5 + r) % CROWD.length] as string,
            })).map((p) => (
              <View
                key={p.left}
                style={[styles.person, { left: p.left, height: p.h, backgroundColor: p.colour }]}
              />
            ))}
          </View>
        ))}
      </View>
    </View>
  );
});

function ApronItem({
  kind,
  width,
  colour,
  alt,
}: {
  kind: ApronKind;
  width: number;
  colour: string;
  alt: string;
}) {
  if (kind === "marquee") {
    return (
      <View style={[styles.item, { width }]}>
        <View
          style={[
            styles.tentRoof,
            { borderBottomColor: colour, borderLeftWidth: width / 2, borderRightWidth: width / 2 },
          ]}
        />
        <View style={[styles.tentBody, { width, backgroundColor: colour }]}>
          <View style={[styles.tentStripe, { left: width * 0.3, backgroundColor: alt }]} />
          <View style={[styles.tentStripe, { left: width * 0.65, backgroundColor: alt }]} />
        </View>
      </View>
    );
  }
  if (kind === "screen") {
    return (
      <View style={[styles.item, { width }]}>
        <View style={[styles.screen, { width, backgroundColor: colour }]}>
          <View style={styles.screenFace} />
        </View>
        <View style={styles.screenLeg} />
      </View>
    );
  }
  if (kind === "bookies") {
    return (
      <View style={[styles.item, { width }]}>
        <View style={[styles.board, { width, backgroundColor: colour }]} />
        <View style={styles.boardLeg} />
      </View>
    );
  }
  // A food truck or an ice-cream van: box, cab, awning, wheels.
  return (
    <View style={[styles.item, { width }]}>
      <View style={[styles.awning, { width: width - 6, backgroundColor: alt }]} />
      <View style={[styles.truck, { width, backgroundColor: colour }]}>
        <View style={[styles.cab, kind === "van" && styles.vanCab]} />
        <View style={styles.hatch} />
      </View>
      <View style={[styles.wheel, { left: 4 }]} />
      <View style={[styles.wheel, { left: width - 9 }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { position: "absolute", bottom: 0, height: 44 },
  treeWrap: { position: "absolute", bottom: 0 },
  tree: { position: "absolute", top: 0 },
  trunk: { position: "absolute", bottom: 0, width: 3, height: 5 },
  hedge: {
    position: "absolute",
    bottom: 0,
    height: 9,
    borderRadius: 3,
    backgroundColor: "#3a6b33",
  },
  fence: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 2,
    height: 2,
    backgroundColor: "rgba(255,255,255,0.75)",
  },
  person: { position: "absolute", bottom: 0, width: 2, alignItems: "center" },
  head: { width: 3, height: 3, borderRadius: 1.5, marginTop: -3 },
  block: { flexDirection: "row", alignItems: "flex-end" },
  apron: { flexDirection: "row", alignItems: "flex-end", gap: 6, paddingRight: 6 },
  item: { alignItems: "center", justifyContent: "flex-end" },
  tentRoof: {
    width: 0,
    height: 0,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderBottomWidth: 9,
  },
  tentBody: { height: 12, overflow: "hidden" },
  tentStripe: { position: "absolute", top: 0, bottom: 0, width: 3, opacity: 0.55 },
  screen: { height: 16, borderRadius: 1, padding: 2 },
  screenFace: { flex: 1, backgroundColor: "#6fb1e8", opacity: 0.85 },
  screenLeg: { width: 3, height: 5, backgroundColor: "#3b3f46" },
  board: { height: 9, borderRadius: 1 },
  boardLeg: { width: 2, height: 6, backgroundColor: "#3b3f46" },
  awning: { height: 3, borderRadius: 1, marginBottom: 1 },
  truck: { height: 13, borderRadius: 2, overflow: "hidden" },
  cab: {
    position: "absolute",
    right: 0,
    top: 2,
    bottom: 0,
    width: 8,
    backgroundColor: "rgba(0,0,0,0.25)",
  },
  vanCab: { width: 6, borderTopLeftRadius: 4 },
  hatch: {
    position: "absolute",
    left: 4,
    top: 3,
    width: 8,
    height: 5,
    backgroundColor: "rgba(255,255,255,0.7)",
  },
  wheel: {
    position: "absolute",
    bottom: -2,
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: "#1c1c1c",
  },
  flagRow: { height: 6 },
  flag: { position: "absolute", top: 0, width: 5, height: 4, borderBottomRightRadius: 2 },
  roof: { borderTopLeftRadius: 2, borderTopRightRadius: 2 },
  standBody: {},
  tier: { position: "absolute", left: 0, right: 0 },
  window: { position: "absolute", top: 1, width: 6, bottom: 1, backgroundColor: "#41526a" },
  crowdRow: { height: 5, backgroundColor: "#6f6a5e" },
});
