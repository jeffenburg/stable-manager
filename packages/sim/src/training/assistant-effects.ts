import type { Staff, World } from "../schema";

/**
 * What the assistant does (DESIGN.md §9 "The assistant trainer"; brief 6.8 part B §7, 5 Dec 2026):
 * judgement in what the yard learns and in its advice, management in how delegated horses are
 * trained, horsemanship in early warnings and the injuries headed off, and a blind spot of their
 * own. Without an assistant trainer the head lad stands in, a weaker hand at the desk. The
 * player's yard only; the AI yards run on their trainers. Pure.
 */
export const ASSISTANT = {
  /** The head lad standing in: judgement and management as good as this at most. */
  standIn: { judgement: 35, management: 40 },
  /** The spread of what the yard learns × (1.25 − this × judgement / 100): 0.85 at 80, 1.1 at 30. */
  perceptionSlope: 0.5,
  /** Advice: a race's score × (1 + a normal of this × (100 − judgement) / 100). */
  adviceNoise: 0.3,
  /** The booking sheet's order: + a normal of this × (100 − judgement) / 100 stars. */
  riderNoise: 1.2,
  /** Delegated horses: a day's fatigue − this × (management − 50) / 50, freshness + the next. */
  fatigue: 0.6,
  freshness: 0.3,
  /** Delegated horses' fitness: the regime's ceiling + this × (management − 50) / 50, and the climb × (1 + the next × the same). */
  fitnessCeiling: 10,
  fitnessRate: 0.3,
  /** Injury risk × (1 − this × (horsemanship − 50) / 50); the vet's warning threshold the same. */
  injuryShare: 0.3,
  warnShare: 0.3,
  /** Below this morale, advice loses this many points of judgement per point. */
  lowMorale: 55,
  moraleCost: 0.6,
} as const;

export interface YardAssistant {
  judgement: number;
  /** Judgement as it shows in advice: low morale takes the edge off (5 Dec 2026). */
  advice: number;
  management: number;
  horsemanship: number;
  /** Points over- (positive) or under-rated, on speed and stamina. */
  bias: { speed: number; stamina: number };
  /** The head lad standing in. */
  standIn: boolean;
  /** Who it is: the assistant trainer, the head lad, or nobody. */
  person: Staff | null;
}

/** The player's yard's assistant, or the head lad standing in; null for a world with no player. */
export function yardAssistant(world: World): YardAssistant | null {
  const playerId = world.player_stable_id;
  if (!playerId) return null;
  const staff = world.people.filter(
    (p): p is Staff => p.role === "staff" && p.stable_id === playerId,
  );
  for (const p of staff) {
    const a = p.attributes;
    if (a.staff_role === "assistant_trainer") {
      return {
        judgement: a.judgement,
        advice: Math.max(
          1,
          a.judgement - Math.max(0, ASSISTANT.lowMorale - p.morale) * ASSISTANT.moraleCost,
        ),
        management: a.management,
        horsemanship: a.horsemanship ?? 50,
        bias: a.bias ?? { speed: 0, stamina: 0 },
        standIn: false,
        person: p,
      };
    }
  }
  const lad = staff.find((p) => p.attributes.staff_role === "head_lad");
  const ha = lad?.attributes.staff_role === "head_lad" ? lad.attributes : null;
  const standInJudgement = Math.min(ASSISTANT.standIn.judgement, ha?.attention ?? 30);
  return {
    judgement: standInJudgement,
    advice: standInJudgement,
    management: ASSISTANT.standIn.management,
    horsemanship: ha?.horsemanship ?? 40,
    bias: { speed: 0, stamina: 0 },
    standIn: true,
    person: lad ?? null,
  };
}

/** The spread of what the yard learns from a race or a work morning. */
export function perceptionScale(a: YardAssistant | null): number {
  return a ? 1.25 - (ASSISTANT.perceptionSlope * a.judgement) / 100 : 1;
}

/** Delegated horses' day: the fatigue and freshness a good hand saves, or a poor one costs. */
export function managementShift(a: YardAssistant | null): { fatigue: number; freshness: number } {
  if (!a) return { fatigue: 0, freshness: 0 };
  const k = (a.management - 50) / 50;
  return { fatigue: -ASSISTANT.fatigue * k, freshness: ASSISTANT.freshness * k };
}

/** Delegated horses' fitness: the ceiling a good hand gets them to, and how fast (5 Dec 2026). */
export function fitnessShift(a: YardAssistant | null): { ceiling: number; rate: number } {
  if (!a) return { ceiling: 0, rate: 1 };
  const k = (a.management - 50) / 50;
  return { ceiling: ASSISTANT.fitnessCeiling * k, rate: 1 + ASSISTANT.fitnessRate * k };
}

/** Injury risk and the vet's warning threshold, by horsemanship. */
export function horsemanshipFactor(a: YardAssistant | null): number {
  if (!a) return 1;
  return Math.max(0.6, Math.min(1.3, 1 - (ASSISTANT.injuryShare * (a.horsemanship - 50)) / 50));
}
