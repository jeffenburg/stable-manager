// Builds the ordinary meetings of fixtures/year.json from the spec below (DESIGN.md §3
// "Size of the vertical slice", 3 Dec 2026; the racing year, brief 6.4, 4 Dec 2026). Weeks
// are calendar weeks: week 1 is the week of the first Monday in January, the turf runs weeks
// 13 to 44 (late March to early November; from week 17 until 7 Dec 2026), the all-weather all year.
//
// The hand-written fixtures (the festivals with their fixed-name pattern races and
// the first six weekly meetings) are kept as they are; every fixture whose id ends
// in `_reg` is regenerated from SPEC. The cards are deterministic: a small PRNG
// seeded from the fixture id, so re-running the script changes nothing unless the
// spec or the rules below change.
//
//   node packages/content/scripts/build-fixtures.mjs
//
// It never runs inside the sim: the sim reads the JSON this writes.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const fixturesPath = join(here, "../src/fixtures/year.json");
const tracksPath = join(here, "../src/tracks.json");

/**
 * The turf season in calendar weeks: the end of March to the first week of November. Week 13
 * since 7 Dec 2026 (it was 17, late April, which left no turf and no Classic trials before the
 * Guineas; the user: "aren't there some prep possibilities in April?").
 */
const TURF_FIRST = 13;
const TURF_LAST = 44;
/** The all-weather winter: the weeks either side of the turf (brief 6.4: about twelve meetings a week). */
const WINTER = [
  ...Array.from({ length: 16 }, (_, i) => i + 1),
  ...Array.from({ length: 8 }, (_, i) => i + 45),
];

/**
 * One line per weekly meeting. `weeks`: "all", "odd", "even", "winter" or a list; `first` and
 * `last`: the weeks the meeting runs between (the turf TURF_FIRST to TURF_LAST; the all-weather
 * all year). `tier`: 1 = a good card (classes 3–5), 2 = ordinary (4–6), 3 = a gaff (5–6).
 */
const SPEC = [
  // Monday
  {
    track: "windsor",
    weekday: 1,
    meeting: "evening",
    weeks: "all",
    first: TURF_FIRST,
    last: TURF_LAST,
    tier: 2,
  },
  {
    track: "ripon",
    weekday: 1,
    meeting: "afternoon",
    weeks: "odd",
    first: TURF_FIRST,
    last: TURF_LAST,
    tier: 2,
  },
  // Tuesday
  {
    track: "beverley",
    weekday: 2,
    meeting: "afternoon",
    weeks: "odd",
    first: TURF_FIRST,
    last: TURF_LAST,
    tier: 2,
  },
  {
    track: "brighton",
    weekday: 2,
    meeting: "afternoon",
    weeks: "even",
    first: TURF_FIRST,
    last: TURF_LAST,
    tier: 3,
  },
  { track: "chelmsford_aw", weekday: 2, meeting: "evening", weeks: "all", tier: 2 },
  // Wednesday
  {
    track: "yarmouth",
    weekday: 3,
    meeting: "afternoon",
    weeks: "odd",
    first: TURF_FIRST,
    last: TURF_LAST,
    tier: 3,
  },
  {
    track: "redcar",
    weekday: 3,
    meeting: "afternoon",
    weeks: "even",
    first: TURF_FIRST,
    last: TURF_LAST,
    tier: 2,
  },
  {
    track: "bath",
    weekday: 3,
    meeting: "evening",
    weeks: "even",
    first: TURF_FIRST,
    last: TURF_LAST,
    tier: 3,
  },
  // Thursday
  {
    track: "newbury",
    weekday: 4,
    meeting: "evening",
    weeks: "odd",
    first: TURF_FIRST,
    last: TURF_LAST,
    tier: 1,
  },
  {
    track: "epsom",
    weekday: 4,
    meeting: "evening",
    weeks: "even",
    first: TURF_FIRST,
    last: TURF_LAST,
    tier: 1,
  },
  {
    track: "pontefract",
    weekday: 4,
    meeting: "afternoon",
    weeks: "all",
    first: TURF_FIRST,
    last: TURF_LAST,
    tier: 2,
  },
  // Friday
  { track: "newcastle_aw", weekday: 5, meeting: "evening", weeks: "all", tier: 2 },
  {
    track: "salisbury",
    weekday: 5,
    meeting: "afternoon",
    weeks: "odd",
    first: TURF_FIRST,
    last: TURF_LAST,
    tier: 2,
  },
  {
    track: "nottingham",
    weekday: 5,
    meeting: "evening",
    weeks: "even",
    first: TURF_FIRST,
    last: TURF_LAST,
    tier: 2,
  },
  // Saturday
  {
    track: "newmarket_july",
    weekday: 6,
    meeting: "evening",
    weeks: [5, 6, 7, 8, 9, 10, 12, 13, 14, 15, 16, 17, 18, 19, 21, 23, 26, 27].map((w) => w + 16),
    tier: 1,
  },
  { track: "southwell_aw", weekday: 6, meeting: "evening", weeks: "all", tier: 3 },
  {
    track: "leicester",
    weekday: 6,
    meeting: "afternoon",
    weeks: "even",
    first: TURF_FIRST,
    last: TURF_LAST,
    tier: 3,
  },
  // Sunday
  {
    track: "salisbury",
    weekday: 7,
    meeting: "afternoon",
    weeks: "even",
    first: TURF_FIRST,
    last: TURF_LAST,
    tier: 2,
  },
  {
    track: "redcar",
    weekday: 7,
    meeting: "afternoon",
    weeks: "odd",
    first: TURF_FIRST,
    last: TURF_LAST,
    tier: 2,
  },
  // The all-weather winter (brief 6.4, 4 Dec 2026): with the year-round evening meetings above
  // at Chelmsford, Newcastle and Southwell, about fourteen meetings a week from mid-November to
  // the end of March. Where a hand-written meeting holds the day in summer, these fill winter.
  { track: "wolverhampton_aw", weekday: 1, meeting: "afternoon", weeks: "winter", tier: 2 },
  { track: "southwell_aw", weekday: 1, meeting: "afternoon", weeks: "winter", tier: 3 },
  { track: "lingfield_aw", weekday: 2, meeting: "afternoon", weeks: "winter", tier: 2 },
  { track: "kempton_aw", weekday: 3, meeting: "evening", weeks: "winter", tier: 2 },
  { track: "lingfield_aw", weekday: 3, meeting: "afternoon", weeks: "winter", tier: 3 },
  { track: "southwell_aw", weekday: 4, meeting: "afternoon", weeks: "winter", tier: 3 },
  { track: "newcastle_aw", weekday: 4, meeting: "afternoon", weeks: "winter", tier: 2 },
  { track: "lingfield_aw", weekday: 5, meeting: "afternoon", weeks: "winter", tier: 2 },
  { track: "wolverhampton_aw", weekday: 5, meeting: "evening", weeks: "winter", tier: 2 },
  { track: "lingfield_aw", weekday: 6, meeting: "afternoon", weeks: "winter", tier: 1 },
  { track: "wolverhampton_aw", weekday: 6, meeting: "evening", weeks: "winter", tier: 2 },
  { track: "kempton_aw", weekday: 7, meeting: "afternoon", weeks: "winter", tier: 2 },
];

const DAY = ["", "mon", "tue", "wed", "thu", "fri", "sat", "sun"];

/** mulberry32 over a string hash: small, deterministic, good enough for a card. */
function rngFor(key) {
  let h = 2166136261;
  for (const ch of key) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  let a = h || 1;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)),
    chance: (p) => next() < p,
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    weighted: (pairs) => {
      let total = 0;
      for (const [, w] of pairs) total += w;
      let r = next() * total;
      for (const [v, w] of pairs) {
        r -= w;
        if (r < 0) return v;
      }
      return pairs[pairs.length - 1][0];
    },
  };
}

const CLASS_BY_TIER = {
  1: [
    [3, 0.25],
    [4, 0.5],
    [5, 0.25],
  ],
  2: [
    [4, 0.35],
    [5, 0.45],
    [6, 0.2],
  ],
  3: [
    [5, 0.5],
    [6, 0.5],
  ],
};
const BANDS = {
  3: [
    [0, 90],
    [0, 85],
    [0, 95],
  ],
  4: [
    [0, 80],
    [0, 85],
    [0, 75],
  ],
  5: [
    [0, 70],
    [0, 65],
    [0, 75],
  ],
  6: [
    [0, 60],
    [0, 55],
    [0, 65],
  ],
};
const PRIZE = {
  handicap: {
    3: [12000, 15000, 18000],
    4: [7500, 8500, 9000, 10000],
    5: [5200, 5500, 6000, 6500],
    6: [4500, 4800, 5000],
  },
  maiden: { 4: [8000, 9000, 10000], 5: [5000, 5500, 6000], 6: [4500] },
  novice: { 4: [8000, 9000, 10000], 5: [5500, 6000], 6: [4500] },
  conditions: { 3: [14000, 16000] },
  claimer: { 6: [4500] },
  seller: { 6: [4000] },
  auction: { 5: [5500], 6: [4500] },
  median_auction: { 5: [5500], 6: [4500, 5000] },
};

/** The distance a track offers nearest the target; ties go to the shorter. */
function nearest(distances, target) {
  let best = distances[0];
  for (const d of distances) if (Math.abs(d - target) < Math.abs(best - target)) best = d;
  return best;
}

/**
 * Two-year-olds stretch out through the season (DESIGN.md §4, 3 Dec 2026): five furlongs in
 * the spring, six from June, seven from July, a mile from mid-August, 1m2f in the autumn.
 * The generated weekly meetings are cut into these bands, each with its own card, so the
 * juvenile race on a Monday at Windsor is not the same trip in May as in October.
 */
const JUVENILE_BANDS = [
  // No two-year-old racing in January to mid-March (brief 6.4): the first in late March.
  { from: 1, to: 12, trips: [] },
  { from: 13, to: 22, trips: [5] },
  { from: 23, to: 26, trips: [5, 6, 6] },
  { from: 27, to: 32, trips: [6, 7, 7] },
  { from: 33, to: 38, trips: [7, 7, 8] },
  { from: 39, to: 46, trips: [7, 8, 8, 10] },
  { from: 47, to: 52, trips: [6, 7, 8] },
];
function juvenileBand(week) {
  return (
    JUVENILE_BANDS.find((b) => week >= b.from && week <= b.to) ??
    JUVENILE_BANDS[JUVENILE_BANDS.length - 1]
  );
}
/** Nurseries, the two-year-olds' handicaps, run from this week (early July). */
const NURSERY_FROM_WEEK = 28;

function slot(id, { type, cls, pattern, distance, age, sex, band, nmw, claiming, prize }) {
  return {
    id,
    code: "flat",
    race_type: type,
    class: cls,
    pattern_level: pattern ?? null,
    distance_f: distance,
    age,
    sex,
    rating_band: band ?? null,
    novice_max_wins: nmw ?? null,
    claiming_price: claiming ?? null,
    base_prize: prize,
    fixed_name: null,
  };
}

function card(fixtureId, track, spec) {
  const rng = rngFor(fixtureId);
  const distances = [...new Set(track.courses.flatMap((c) => c.distances_f))].sort((a, b) => a - b);
  const count = spec.tier === 1 && spec.meeting === "afternoon" ? 7 : rng.chance(0.25) ? 7 : 6;
  const classOf = () => rng.weighted(CLASS_BY_TIER[spec.tier]);
  const prizeOf = (type, cls) => {
    const table = PRIZE[type];
    const row = table[cls] ?? table[Math.max(...Object.keys(table).map(Number))];
    return rng.pick(row);
  };
  // A card covers the trips: a sprint, a seven-or-mile, a middle distance, a staying race,
  // then whatever the draw gives.
  const targets = [
    rng.pick([5, 6]),
    rng.pick([7, 8]),
    rng.pick([9, 10, 11]),
    rng.pick([12, 14, 16]),
  ];
  while (targets.length < count)
    targets.push(
      rng.weighted([
        [5, 15],
        [6, 17],
        [7, 15],
        [8, 18],
        [10, 12],
        [12, 12],
        [14, 6],
        [16, 5],
      ]),
    );
  // No two races on a card over the same trip while the track has another to offer.
  const used = new Set();
  const trip = (target) => {
    const free = distances.filter((d) => !used.has(d));
    const d = nearest(free.length > 0 ? free : distances, target);
    used.add(d);
    return d;
  };
  const races = [];
  // Slot 1: a juvenile race on most cards; the trip follows the template's middle week.
  const weekMid = spec.weeksList[Math.floor(spec.weeksList.length / 2)];
  if (juvenileBand(weekMid).trips.length > 0 && rng.chance(0.7)) {
    const cls = spec.tier === 1 ? 4 : 5;
    const type =
      spec.tier === 3
        ? rng.pick(["auction", "median_auction", "novice", "maiden"])
        : rng.pick(["novice", "maiden", "novice"]);
    races.push(
      slot(`${fixtureId}_r${races.length + 1}`, {
        type,
        cls: type === "auction" || type === "median_auction" ? rng.pick([5, 6]) : cls,
        distance: trip(rng.pick(juvenileBand(weekMid).trips)),
        age: "2yo",
        sex: rng.chance(0.15) ? "fillies" : "any",
        nmw: type === "novice" ? 2 : null,
        prize: prizeOf(type, cls),
      }),
    );
    targets.pop();
  }
  // A nursery, the two-year-olds' handicap, on the better cards from July (DESIGN.md §4,
  // 3 Dec 2026): a rated juvenile that has outgrown the novices has somewhere to run.
  if (weekMid >= NURSERY_FROM_WEEK && spec.tier <= 2 && targets.length > 4 && rng.chance(0.4)) {
    const cls = spec.tier === 1 ? 4 : 5;
    const [min, max] = rng.pick(BANDS[cls]);
    const trips = juvenileBand(weekMid).trips.filter((t) => t >= 6);
    races.push(
      slot(`${fixtureId}_r${races.length + 1}`, {
        type: "handicap",
        cls,
        distance: trip(rng.pick(trips.length > 0 ? trips : [6])),
        age: "2yo",
        sex: "any",
        band: { min, max },
        prize: prizeOf("handicap", cls),
      }),
    );
    targets.pop();
  }
  // One maiden or novice for the older horses.
  {
    const cls = Math.min(5, classOf());
    const type = rng.pick(["maiden", "novice"]);
    const distance = trip(targets.splice(rng.int(0, targets.length - 1), 1)[0]);
    races.push(
      slot(`${fixtureId}_r${races.length + 1}`, {
        type,
        cls: Math.max(4, cls),
        distance,
        age: rng.chance(0.3) ? "3yo" : "3yo+",
        sex: rng.chance(0.12) ? "fillies" : "any",
        nmw: type === "novice" ? 2 : null,
        prize: prizeOf(type, Math.max(4, cls)),
      }),
    );
  }
  // A conditions race on the good cards, a claimer or seller on the gaffs.
  if (spec.tier === 1 && rng.chance(0.45)) {
    // The good cards' feature: a Listed race two times in five, a Group 3 one in six, a
    // conditions race otherwise (DESIGN.md §4, 3 Dec 2026). Pattern races carry reputation.
    const distance = trip(targets.splice(rng.int(0, targets.length - 1), 1)[0]);
    const roll = rng.next();
    const pattern = roll < 0.4 ? "listed" : roll < 0.57 ? "group3" : null;
    races.push(
      slot(`${fixtureId}_r${races.length + 1}`, {
        type: pattern === null ? "conditions" : pattern === "listed" ? "listed" : "group",
        cls: pattern === null ? 3 : 1,
        pattern,
        distance,
        age: rng.chance(0.4) ? "3yo" : "3yo+",
        sex: "any",
        prize: pattern === null ? prizeOf("conditions", 3) : pattern === "listed" ? 40000 : 60000,
      }),
    );
  } else if ((spec.tier === 3 && rng.chance(0.6)) || (spec.tier === 2 && rng.chance(0.3))) {
    // Claimers and sellers: the gaffs' bread and butter, and three in ten of the middling
    // cards too, so the claiming market has traffic (DESIGN.md §12, 3 Dec 2026).
    const type = rng.chance(0.65) ? "claimer" : "seller";
    const cls = spec.tier === 2 ? 5 : 6;
    const distance = trip(targets.splice(rng.int(0, targets.length - 1), 1)[0]);
    races.push(
      slot(`${fixtureId}_r${races.length + 1}`, {
        type,
        cls,
        distance,
        age: "3yo+",
        sex: "any",
        claiming:
          type === "claimer"
            ? rng.pick(cls === 5 ? [8000, 10000, 12000] : [5000, 6000, 8000])
            : null,
        prize: prizeOf(type, cls),
      }),
    );
  }
  // Handicaps fill the rest.
  for (const target of targets) {
    const cls = classOf();
    const distance = trip(target);
    const age =
      distance >= 10 && rng.chance(0.35) ? "4yo+" : rng.chance(0.15) && cls >= 4 ? "3yo" : "3yo+";
    races.push(
      slot(`${fixtureId}_r${races.length + 1}`, {
        type: "handicap",
        cls,
        distance,
        age,
        sex: rng.chance(0.12) ? "fillies" : "any",
        band: (() => {
          const [min, max] = rng.pick(BANDS[cls]);
          return { min, max };
        })(),
        prize: prizeOf("handicap", cls),
      }),
    );
  }
  // Racecard order: juveniles and maidens early, the feature handicap third or fourth,
  // the staying race late. Sort by distance within the handicaps for a readable card.
  const fixed = races.filter((r) => r.race_type !== "handicap");
  const handicaps = races
    .filter((r) => r.race_type === "handicap")
    .sort((a, b) => a.class - b.class || a.distance_f - b.distance_f);
  return [...fixed, ...handicaps].map((r, i) => ({ ...r, id: `${fixtureId}_r${i + 1}` }));
}

function weeksOf(weeks, total) {
  if (Array.isArray(weeks)) return weeks;
  if (weeks === "winter") return WINTER.filter((w) => w <= total);
  const all = Array.from({ length: total }, (_, i) => i + 1);
  if (weeks === "odd") return all.filter((w) => w % 2 === 1);
  if (weeks === "even") return all.filter((w) => w % 2 === 0);
  return all;
}

const season = JSON.parse(readFileSync(fixturesPath, "utf8"));
const tracks = new Map(JSON.parse(readFileSync(tracksPath, "utf8")).map((t) => [t.id, t]));
const kept = season.fixtures.filter((f) => !f.id.endsWith("_reg"));

// A generated meeting never doubles a hand-written one at the same track on the same day.
const taken = new Set();
for (const f of kept) for (const w of f.weeks) taken.add(`${f.track_id}:${w}:${f.weekday}`);

const generated = [];
for (const spec of SPEC) {
  const trackId = `track_${spec.track}`;
  const track = tracks.get(trackId);
  if (!track) throw new Error(`unknown track ${trackId}`);
  const weeks = weeksOf(spec.weeks, season.weeks)
    .filter((w) => spec.first === undefined || w >= spec.first)
    .filter((w) => spec.last === undefined || w <= spec.last)
    .filter((w) => !taken.has(`${trackId}:${w}:${spec.weekday}`));
  if (weeks.length === 0) continue;
  // One fixture per juvenile band, each with its own card (see JUVENILE_BANDS).
  const byBand = new Map();
  for (const w of weeks) {
    const i = JUVENILE_BANDS.indexOf(juvenileBand(w));
    byBand.set(i, [...(byBand.get(i) ?? []), w]);
  }
  for (const [i, bandWeeks] of [...byBand.entries()].sort((a, b) => a[0] - b[0])) {
    const id = `ft_${spec.track}_${DAY[spec.weekday]}_${i + 1}_reg`;
    generated.push({
      id,
      weeks: bandWeeks,
      weekday: spec.weekday,
      track_id: trackId,
      meeting_type: spec.meeting,
      races: card(id, track, { ...spec, weeksList: bandWeeks }),
    });
  }
}

season.fixtures = [...kept, ...generated];
writeFileSync(fixturesPath, `${JSON.stringify(season, null, 2)}\n`);

let meetings = 0;
let races = 0;
for (const f of season.fixtures) {
  meetings += f.weeks.length;
  races += f.weeks.length * f.races.length;
}
console.log(
  `${season.fixtures.length} fixture templates (${generated.length} generated), ${meetings} meetings, ${races} races over ${season.weeks} weeks`,
);
