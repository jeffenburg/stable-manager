import { names as defaultNames, type NameLists } from "@stable/content";
import type { Rng } from "../rng";
import type {
  Id,
  Jockey,
  Owner,
  OwnerType,
  Person,
  Role,
  Staff,
  StaffAttributes,
  StaffRole,
  Trainer,
  TrainerPersonality,
} from "../schema";
import { drawSilks } from "./silks";
import { clamp, normalClamped, randomDate, weightedPick } from "./util";

export interface PersonGenContext {
  id: Id;
  /** Default 2026. */
  season_year?: number;
  names?: NameLists;
  stable_id?: Id | null;
  /** Staff only. Picked at random when omitted. */
  staff_role?: StaffRole;
  /** Owners only. Picked at random when omitted. */
  owner_type?: OwnerType;
}

const NATIONALITIES: ReadonlyArray<readonly [string, number]> = [
  ["GB", 70],
  ["IRE", 20],
  ["FR", 6],
  ["AUS", 4],
];

const STAFF_ROLES: ReadonlyArray<readonly [StaffRole, number]> = [
  ["stable_hand", 45],
  ["work_rider", 18],
  ["head_lad", 8],
  ["assistant_trainer", 6],
  ["travelling_head", 6],
  ["secretary", 5],
  ["vet", 5],
  ["farrier", 4],
  ["physio", 3],
];

/** Monthly wage by staff role, in GBP. Contracted professionals are on a retainer. */
const STAFF_WAGE: Record<StaffRole, number> = {
  assistant_trainer: 3200,
  head_lad: 2800,
  work_rider: 2200,
  travelling_head: 2400,
  stable_hand: 1800,
  secretary: 2200,
  vet: 900,
  farrier: 600,
  physio: 500,
};

const TRAINER_PERSONALITIES: ReadonlyArray<readonly [TrainerPersonality, number]> = [
  ["balanced", 40],
  ["plotter", 20],
  ["classic_yard", 8],
  ["all_weather_specialist", 12],
  ["festival_targeter", 8],
  ["trader", 12],
];

const OWNER_TYPES: ReadonlyArray<readonly [OwnerType, number]> = [
  ["hobby", 38],
  ["syndicate", 22],
  ["businessman", 18],
  ["farmer_breeder", 10],
  ["patron", 7],
  ["overseas", 5],
];

/** Wealth distribution by owner type: mean and sd on the 1–100 scale. */
const OWNER_WEALTH: Record<OwnerType, readonly [number, number]> = {
  hobby: [25, 10],
  syndicate: [35, 10],
  businessman: [55, 12],
  farmer_breeder: [40, 12],
  patron: [82, 8],
  overseas: [88, 7],
};

/**
 * Generate one person of the given role. Deterministic for a given rng; each
 * concern draws from its own fork.
 */
export function generatePerson(rng: Rng, role: Role, ctx: PersonGenContext): Person {
  const seasonYear = ctx.season_year ?? 2026;
  const nameLists = ctx.names ?? defaultNames;
  const idRng = rng.fork("identity");
  const attrRng = rng.fork("attributes");

  const first_name = idRng.pick(nameLists.first);
  const last_name = idRng.pick(nameLists.last);
  const nationality = weightedPick(idRng, NATIONALITIES);
  const base = {
    id: ctx.id,
    first_name,
    last_name,
    nationality,
    stable_id: ctx.stable_id ?? null,
    relationship_to_player: 0,
  };

  switch (role) {
    case "trainer": {
      const age = idRng.int(28, 70);
      const reputation = normalClamped(attrRng, 35, 18, 1, 100);
      const skill = reputation * 0.5 + 25; // reputation tracks ability, loosely
      const trainer: Trainer = {
        ...base,
        role: "trainer",
        dob: randomDate(idRng, seasonYear - age),
        reputation,
        contract: null,
        attributes: {
          judgement: normalClamped(attrRng, skill, 12, 1, 100),
          management: normalClamped(attrRng, skill, 14, 1, 100),
          honesty: normalClamped(attrRng, 60, 18, 1, 100),
          eye_for_a_horse: normalClamped(attrRng, skill, 15, 1, 100),
          personality: weightedPick(attrRng, TRAINER_PERSONALITIES),
        },
      };
      return trainer;
    }

    case "jockey": {
      const age = idRng.int(17, 45);
      const reputation = normalClamped(attrRng, 35, 18, 1, 100);
      const skill = reputation * 0.5 + 25;
      const claim = jockeyClaim(attrRng, age, reputation);
      const jockey: Jockey = {
        ...base,
        role: "jockey",
        dob: randomDate(idRng, seasonYear - age),
        reputation,
        contract: null,
        attributes: {
          pace_judgement: normalClamped(attrRng, skill, 12, 1, 100),
          strength: normalClamped(attrRng, skill, 12, 1, 100),
          tactics: normalClamped(attrRng, skill, 12, 1, 100),
          big_race_temperament: normalClamped(attrRng, skill - 5, 15, 1, 100),
          riding_weight: Math.round(clamp(attrRng.normal(120, 5), 110, 135)),
          claim,
          form: normalClamped(attrRng, 50, 15, 1, 100),
          confidence: normalClamped(attrRng, 55, 15, 1, 100),
        },
      };
      return jockey;
    }

    case "owner": {
      const age = idRng.int(32, 82);
      const owner_type = ctx.owner_type ?? weightedPick(attrRng, OWNER_TYPES);
      const [wealthMean, wealthSd] = OWNER_WEALTH[owner_type];
      const owner: Owner = {
        ...base,
        role: "owner",
        dob: randomDate(idRng, seasonYear - age),
        reputation: normalClamped(attrRng, 40, 15, 1, 100),
        contract: null,
        // Sound on its own; generateWorld swaps in world-unique silks.
        silks: drawSilks(rng.fork("silks")),
        late_months: 0,
        arrears: 0,
        arrears_due: null,
        attributes: {
          wealth: normalClamped(attrRng, wealthMean, wealthSd, 1, 100),
          patience: normalClamped(attrRng, 50, 18, 1, 100),
          ambition: normalClamped(attrRng, owner_type === "patron" ? 70 : 45, 18, 1, 100),
          loyalty: normalClamped(attrRng, 55, 18, 1, 100),
          interference: normalClamped(attrRng, 40, 20, 1, 100),
          owner_type,
          preferences: {
            code: "flat",
            horse_type: weightedPick(attrRng, [
              ["any", 30],
              ["handicapper", 20],
              ["two_year_old", 12],
              ["sprinter", 10],
              ["miler", 12],
              ["middle_distance", 10],
              ["stayer", 6],
            ] as const),
          },
        },
      };
      return owner;
    }

    case "staff": {
      const staff_role = ctx.staff_role ?? weightedPick(attrRng, STAFF_ROLES);
      const age = idRng.int(18, 62);
      const contractYears = attrRng.int(0, 2);
      const staff: Staff = {
        ...base,
        role: "staff",
        dob: randomDate(idRng, seasonYear - age),
        reputation: normalClamped(attrRng, 25, 12, 1, 100),
        contract: {
          wage_per_month: Math.round(STAFF_WAGE[staff_role] * (1 + attrRng.normal(0, 0.08))),
          ends: `${seasonYear + contractYears}-12-31`,
        },
        morale: normalClamped(attrRng, 70, 10, 1, 100),
        ambition: normalClamped(attrRng, 45, 18, 1, 100),
        attributes: staffAttributes(attrRng, staff_role),
      };
      return staff;
    }
  }
}

function jockeyClaim(rng: Rng, age: number, reputation: number): 7 | 5 | 3 | 0 {
  if (age >= 26 || reputation > 55) return 0;
  return weightedPick(rng, [
    [7, age <= 20 ? 50 : 10],
    [5, 30],
    [3, 30],
    [0, age >= 23 ? 40 : 10],
  ] as const);
}

function staffAttributes(rng: Rng, staff_role: StaffRole): StaffAttributes {
  const a = () => normalClamped(rng, 50, 15, 1, 100);
  switch (staff_role) {
    case "assistant_trainer":
      return { staff_role, judgement: a(), management: a() };
    case "head_lad":
      return { staff_role, horsemanship: a(), attention: a() };
    case "work_rider":
      return { staff_role, feel: a(), communication: a() };
    case "travelling_head":
      return { staff_role, organisation: a() };
    case "stable_hand":
      return { staff_role, diligence: a() };
    case "vet":
      return { staff_role, diagnostics: a() };
    case "farrier":
      return { staff_role, craft: a() };
    case "physio":
      return { staff_role, craft: a() };
    case "secretary":
      return { staff_role, efficiency: a() };
  }
}
