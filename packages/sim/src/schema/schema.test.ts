import { describe, expect, it } from "vitest";
import {
  CourseSchema,
  type Entry,
  EntrySchema,
  type Fixture,
  FixtureSchema,
  type Horse,
  HorseSchema,
  type Jurisdiction,
  JurisdictionSchema,
  PerceivedAttributesSchema,
  type Person,
  PersonSchema,
  type Race,
  RaceSchema,
  SCALAR_ATTRIBUTE_KEYS,
  type Stable,
  StableSchema,
  type Track,
  TrackSchema,
  TrueAttributesSchema,
  type World,
  WorldSchema,
} from "./index";

// ---------------------------------------------------------------------------
// Hand-written examples. One of each entity, written as a racing fan would.
// ---------------------------------------------------------------------------

/** JSON round-trip clone; the examples are plain data. (No structuredClone: ES2022 lib only.) */
function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------

const gb: Jurisdiction = {
  code: "GB",
  name: "Great Britain",
  currency: "GBP",
  racing_authority: "British Horseracing Authority",
  rating_scale: { flat: { min: 0, max: 140 }, jumps: { min: 0, max: 175 } },
  going_terms: {
    turf: ["Firm", "Good to firm", "Good", "Good", "Good to soft", "Soft", "Heavy"],
    aw: ["Fast", "Standard to fast", "Standard", "Standard", "Standard to slow", "Slow", "Slow"],
  },
  typical_going: { min: 2, max: 6 },
  rules: {
    entry_close_days: 5,
    declaration_close_hours: 48,
    entry_fee_pct_of_prize: 0.01,
    supplementary_entry_fee_pct_of_prize: 0.05,
    prize_distribution: [0.6, 0.2, 0.1, 0.05, 0.03, 0.02],
    trainer_pct: 0.1,
    jockey_win_pct: 0.07,
    jockey_place_pct: 0.035,
    min_runs_for_mark: 3,
    max_field_size: 20,
  },
  travel_hubs: [{ id: "hub_newmarket", name: "Newmarket", location: { lat: 52.24, lng: 0.4 } }],
};

const chester: Track = {
  id: "track_chester",
  jurisdiction: "GB",
  name: "Chester",
  location: { lat: 53.19, lng: -2.9 },
  nearest_hub: "hub_newmarket",
  handedness: "left",
  topography: ["tight", "flat"],
  courses: [
    {
      id: "course_chester_round",
      track_id: "track_chester",
      name: "Round",
      code: "flat",
      surface: "turf",
      handedness: "left",
      distances_f: [5, 6, 7, 7.5, 8.5, 10.5, 12, 13.5, 16],
      straight_length_f: 1.2,
      stiffness: 1,
      tightness: 5,
      pace_bias: 2,
      traffic_risk: 4,
      ground_sensitivity: 2,
      draw_bias: [{ distance_f: [5, 7.5], favoured: "low", strength: 3 }],
    },
  ],
  going_model: { drainage: 0.6, typical_going: 3.5 },
  prestige: 4,
  facilities: { stabling_quality: 3, parade_distance_m: 300 },
};

const oldReliable: Horse = {
  id: "horse_0001",
  name: "Old Reliable",
  sex: "gelding",
  dob: "2020-03-14",
  sire_text: "Steady Eddie (GB)",
  dam_text: "Grandmother Clock (IRE)",
  archetype: "iron_horse",
  stable_id: "stable_0001",
  owner_id: "person_owner_0001",
  true_attributes: {
    quirks: [],
    speed: 58,
    stamina: 66,
    acceleration: 52,
    cruising: 70,
    gate: 61,
    balance: 64,
    temperament: 88,
    courage: 75,
    soundness: 92,
    constitution: 90,
    trainability: 55,
    optimal_trip: 10,
    trip_tolerance: 70,
    going_pref: 4,
    going_tolerance: 65,
    surface_pref: { turf: 0.9, aw: 0.7, dirt: 0.3 },
    handedness_pref: 0,
    potential: 62,
    development_curve: "normal",
  },
  perceived_attributes: {
    quirks: [],
    speed: { mean: 60, sd: 6 },
    stamina: { mean: 64, sd: 5 },
    acceleration: { mean: 50, sd: 8 },
    cruising: { mean: 68, sd: 4 },
    gate: { mean: 60, sd: 7 },
    balance: { mean: 62, sd: 9 },
    temperament: { mean: 85, sd: 4 },
    courage: { mean: 72, sd: 6 },
    soundness: { mean: 90, sd: 3 },
    constitution: { mean: 88, sd: 4 },
    trainability: { mean: 50, sd: 10 },
    optimal_trip: { mean: 10, sd: 1 },
    trip_tolerance: { mean: 65, sd: 10 },
    going_pref: { mean: 4, sd: 0.8 },
    going_tolerance: { mean: 60, sd: 12 },
    handedness_pref: { mean: 0, sd: 0.3 },
    potential: { mean: 62, sd: 5 },
    surface_pref: {
      turf: { mean: 0.9, sd: 0.1 },
      aw: { mean: 0.6, sd: 0.2 },
      dirt: { mean: 0.5, sd: 0.3 },
    },
    development_curve: { early: 0.1, normal: 0.8, late: 0.1 },
  },
  state: {
    fitness: 82,
    fatigue: 25,
    freshness: 70,
    condition: 88,
    injuries: [
      {
        type: "knock",
        severity: 1,
        started: "2026-05-02",
        days_out: 4,
        recurrence_risk: 0.02,
        permanent_effects: {},
      },
    ],
    form_cycle: 1.5,
    handicap_marks: [
      {
        jurisdiction: "GB",
        code: "flat",
        mark: 81,
        runs_count: 23,
        wins: 4,
        pattern_wins: { group1: 0, group2: 0, group3: 1, listed: 0 },
        last_assessed: "2026-05-05",
        history: [],
      },
    ],
  },
  running_style: "prominent",
  headgear: ["cheekpieces"],
  status: "in_training",
  value: 28000,
};

const trainer: Person = {
  id: "person_trainer_0001",
  role: "trainer",
  first_name: "Maggie",
  last_name: "Thornbury",
  nationality: "GB",
  dob: "1979-11-02",
  reputation: 44,
  stable_id: "stable_0001",
  relationship_to_player: 0,
  contract: null,
  attributes: {
    judgement: 71,
    management: 58,
    honesty: 66,
    eye_for_a_horse: 63,
    personality: "plotter",
  },
};

const jockey: Person = {
  id: "person_jockey_0001",
  role: "jockey",
  first_name: "Danny",
  last_name: "Okafor",
  nationality: "IRE",
  dob: "2004-06-21",
  reputation: 31,
  stable_id: null,
  relationship_to_player: 10,
  contract: null,
  attributes: {
    pace_judgement: 55,
    strength: 62,
    tactics: 49,
    big_race_temperament: 40,
    timing: 52,
    starts: 58,
    horse_handling: 47,
    green_horses: 61,
    riding_weight: 118,
    claim: 5,
    form: 60,
    confidence: 65,
  },
  apprentice: true,
  career_wins: 31,
  retired_on: null,
  retainers: [],
  banned_until: null,
  injured_until: null,
};

const owner: Person = {
  id: "person_owner_0001",
  role: "owner",
  first_name: "Harriet",
  last_name: "Vance",
  nationality: "GB",
  dob: "1962-01-30",
  reputation: 50,
  stable_id: "stable_0001",
  relationship_to_player: 25,
  contract: null,
  attributes: {
    wealth: 45,
    patience: 70,
    ambition: 35,
    loyalty: 80,
    interference: 20,
    owner_type: "hobby",
    preferences: { code: "flat", horse_type: "handicapper" },
  },
  silks: {
    body: "sash",
    body_colour: "royal blue",
    body_colour_2: "white",
    sleeves: "plain",
    sleeve_colour: "royal blue",
    cap: "plain",
    cap_colour: "white",
  },
  late_months: 0,
  arrears: 0,
  arrears_due: null,
};

const workRider: Person = {
  id: "person_staff_0001",
  role: "staff",
  first_name: "Sam",
  last_name: "Pryce",
  nationality: "GB",
  dob: "1995-09-09",
  reputation: 20,
  stable_id: "stable_0001",
  relationship_to_player: 40,
  contract: { wage_per_month: 2100, ends: "2027-03-31" },
  morale: 75,
  ambition: 40,
  attributes: { staff_role: "work_rider", feel: 68, communication: 52 },
};

const stable: Stable = {
  id: "stable_0001",
  name: "Thornbury Racing",
  trainer_person: "person_trainer_0001",
  is_player: false,
  yard: {
    name: "Hollow Lane Stables",
    location: { lat: 52.26, lng: 0.38 },
    nearest_hub: "hub_newmarket",
  },
  reputation: 44,
  integrity: 90,
  balance: 18500,
  overdraft_limit: 25000,
  box_count: 30,
  facilities: {
    gallops: ["grass", "all_weather"],
    schooling_ground: false,
    walker: true,
    pool: false,
    spa: false,
    stalls: true,
  },
  fee_per_day: 55,
  training_policy: null,
};

const fixture: Fixture = {
  id: "fixture_0001",
  date: "2026-06-13",
  track_id: "track_chester",
  meeting_type: "afternoon",
  going: 3,
  weather: { rainfall_mm: 0, temperature_c: 19 },
  abandoned: false,
};

const race: Race = {
  id: "race_0001",
  fixture_id: "fixture_0001",
  race_template_id: "rtpl_0042",
  name: "Class 4 Handicap, 1m2f",
  code: "flat",
  race_type: "handicap",
  class: 4,
  pattern_level: null,
  track_id: "track_chester",
  course_id: "course_chester_round",
  distance_f: 10.5,
  prize_fund: 12000,
  conditions: {
    age: "4yo+",
    sex: "any",
    rating_band: { min: 0, max: 85 },
    novice_max_wins: null,
    claiming_price: null,
    base_weight_lb: null,
    top_weight_lb: null,
    penalties: null,
  },
  off_time: "14:30",
  entries_close_at: "2026-06-08",
  decs_close_at: "2026-06-11",
  status: "declared",
};

const entry: Entry = {
  id: "entry_0001",
  race_id: "race_0001",
  horse_id: "horse_0001",
  stable_id: "stable_0001",
  entered_at: "2026-06-08",
  declared: true,
  drawn: 3,
  weight_lb: 134,
  jockey_person: "person_jockey_0001",
  headgear: ["cheekpieces"],
  instructions: "prominent",
  effort: "normal",
  position: null,
  withdrawn_reason: null,
  supplementary: false,
  fee: 120,
};

const world: World = {
  id: "world_0001",
  seed: "42",
  current_date: "2026-06-12",
  difficulty: {
    preset: "classic",
    starting_cash: 40000,
    perception_noise: 1,
    world_competence: 0.7,
    allow_reload: true,
  },
  player_stable_id: null,
  player: null,
  transactions: [],
  jurisdictions: [gb],
  tracks: [chester],
  stables: [stable],
  people: [trainer, jockey, owner, workRider],
  horses: [oldReliable],
  fixtures: [fixture],
  races: [race],
  entries: [entry],
  runs: [],
  race_logs: [],
  messages: [],
};

// ---------------------------------------------------------------------------

describe("entity schemas parse hand-written examples", () => {
  const cases: Array<[string, { parse(input: unknown): unknown }, unknown]> = [
    ["Jurisdiction", JurisdictionSchema, gb],
    ["Track", TrackSchema, chester],
    ["Course", CourseSchema, chester.courses[0]],
    ["Horse", HorseSchema, oldReliable],
    ["Person (trainer)", PersonSchema, trainer],
    ["Person (jockey)", PersonSchema, jockey],
    ["Person (owner)", PersonSchema, owner],
    ["Person (staff)", PersonSchema, workRider],
    ["Stable", StableSchema, stable],
    ["Fixture", FixtureSchema, fixture],
    ["Race", RaceSchema, race],
    ["Entry", EntrySchema, entry],
    ["World", WorldSchema, world],
  ];

  for (const [name, schema, example] of cases) {
    it(`parses a ${name} and returns it unchanged`, () => {
      expect(schema.parse(example)).toEqual(example);
    });
  }
});

describe("entity schemas reject bad data", () => {
  it("rejects an attribute outside 1–100", () => {
    const bad = clone(oldReliable);
    bad.true_attributes.speed = 101;
    expect(() => HorseSchema.parse(bad)).toThrow();
  });

  it("rejects unknown keys (strict objects catch typos in content files)", () => {
    const bad = { ...chester, prestiege: 4 };
    expect(() => TrackSchema.parse(bad)).toThrow();
  });

  it("rejects a staff attribute block that does not match its staff_role", () => {
    const bad = clone(workRider);
    (bad as { attributes: unknown }).attributes = { staff_role: "vet", feel: 50 };
    expect(() => PersonSchema.parse(bad)).toThrow();
  });

  it("rejects a malformed date", () => {
    expect(() => FixtureSchema.parse({ ...fixture, date: "13/06/2026" })).toThrow();
  });

  it("rejects a jockey claim that is not 7, 5, 3 or 0", () => {
    const bad = clone(jockey);
    (bad.attributes as { claim: number }).claim = 4;
    expect(() => PersonSchema.parse(bad)).toThrow();
  });
});

describe("true and perceived attributes stay in sync", () => {
  it("every scalar true attribute has a perceived estimate, and vice versa", () => {
    const trueKeys = Object.keys(TrueAttributesSchema.shape);
    const perceivedKeys = Object.keys(PerceivedAttributesSchema.shape);
    for (const key of SCALAR_ATTRIBUTE_KEYS) {
      expect(trueKeys).toContain(key);
      expect(perceivedKeys).toContain(key);
    }
    // Non-scalar attributes are the only ones allowed to differ in shape.
    const nonScalar = ["jumping", "surface_pref", "development_curve", "quirks"];
    expect(trueKeys.filter((k) => !nonScalar.includes(k)).sort()).toEqual(
      [...SCALAR_ATTRIBUTE_KEYS].sort(),
    );
    expect(perceivedKeys.filter((k) => !nonScalar.includes(k)).sort()).toEqual(
      [...SCALAR_ATTRIBUTE_KEYS].sort(),
    );
  });
});
