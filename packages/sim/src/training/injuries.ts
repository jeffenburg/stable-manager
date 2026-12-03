import { emptyFlow, type MoneyFlow, move } from "../money/money";
import type { Horse, Injury, IsoDate, Message, World } from "../schema";

/**
 * Injuries proper (DESIGN.md §5; built 3 Dec 2026, Phase 6.3): what the vet offers when one
 * of ours is hurt, and what each choice does. Rest is the default and costs nothing.
 * Treatment costs the yard by severity and type and brings the horse back sooner with less
 * chance of it recurring. Retirement ends the horse's career with a note. The permanent
 * damage a bad injury does and the recurrence risk it leaves live in `regimes.ts`, where
 * the rolls are.
 */
export const INJURY_CARE = {
  /** Treatment: cost per point of severity, doubled for tendons and ligaments. */
  costPerSeverity: 350,
  slowTypes: new Set<Injury["type"]>(["tendon", "ligament"]),
  /** Treatment cuts the time off to this share, and the recurrence risk likewise. */
  treatedDaysFactor: 0.7,
  treatedRecurrenceFactor: 0.7,
  /** Below this severity the vet does not offer treatment or retirement. */
  minSeverityForOptions: 2,
} as const;

export type InjuryDecision = "rest" | "treat" | "retire";
export const INJURY_ACTIONS: readonly InjuryDecision[] = ["rest", "treat", "retire"];

/** What treating this injury would cost the yard. */
export function treatmentCost(injury: Injury): number {
  const base = INJURY_CARE.costPerSeverity * injury.severity;
  return INJURY_CARE.slowTypes.has(injury.type) ? base * 2 : base;
}

/** The options the vet gives for an injury: none for a knock, the three for anything worse. */
export function injuryOptions(injury: Injury): InjuryDecision[] {
  return injury.severity >= INJURY_CARE.minSeverityForOptions ? [...INJURY_ACTIONS] : [];
}

/** The vet's words on an injury's seriousness. */
export function severityWords(severity: number): string {
  if (severity <= 1) return "nothing to worry about";
  if (severity === 2) return "a nuisance rather than a worry";
  if (severity === 3) return "serious enough to need patience";
  if (severity === 4) return "a bad one";
  return "career-threatening";
}

/** The newest injury a horse carries, the one a vet message is about. */
export function currentInjury(horse: Horse): Injury | null {
  const list = horse.state.injuries;
  return list.length > 0 ? (list[list.length - 1] ?? null) : null;
}

/**
 * The player's decision on an injury message: rest, treat or retire. Returns the world
 * unchanged when the message is not an open injury message of theirs. Treatment is paid
 * through the ledger; every path closes the message's options and appends what was done.
 */
export function decideInjury(
  world: World,
  messageId: string,
  decision: InjuryDecision,
  date: IsoDate,
  flow: MoneyFlow = emptyFlow(),
): World {
  const playerId = world.player_stable_id;
  const message = world.messages.find((m) => m.id === messageId);
  if (!playerId || !message || message.kind !== "injury" || message.actions.length === 0)
    return world;
  const horse = message.horse_id ? world.horses.find((h) => h.id === message.horse_id) : undefined;
  const injury = horse ? currentInjury(horse) : null;
  if (!horse || !injury || horse.stable_id !== playerId) return world;

  let w = world;
  let note = "";
  if (decision === "treat") {
    const cost = treatmentCost(injury);
    w = move(
      w,
      {
        stable_id: playerId,
        date,
        category: "vet_farrier",
        amount: -cost,
        note: `Treatment: ${horse.name}, ${injury.type}`,
      },
      flow,
    );
    const treated: Injury = {
      ...injury,
      days_out: Math.max(1, Math.round(injury.days_out * INJURY_CARE.treatedDaysFactor)),
      recurrence_risk:
        Math.round(injury.recurrence_risk * INJURY_CARE.treatedRecurrenceFactor * 100) / 100,
    };
    w = {
      ...w,
      horses: w.horses.map((h) =>
        h.id === horse.id
          ? {
              ...h,
              state: {
                ...h.state,
                injuries: h.state.injuries.map((i) => (i === injury ? treated : i)),
              },
            }
          : h,
      ),
    };
    note = `Treated at £${cost.toLocaleString("en-GB")}: back in about ${Math.max(1, Math.round(treated.days_out / 7))} ${Math.round(treated.days_out / 7) === 1 ? "week" : "weeks"}.`;
  } else if (decision === "retire") {
    w = {
      ...w,
      horses: w.horses.map((h) =>
        h.id === horse.id
          ? {
              ...h,
              status: "retired",
              state: { ...h.state, regime: undefined, listed_at: undefined },
            }
          : h,
      ),
    };
    note = `Retired. ${horse.name} leaves the yard; the owner has been told.`;
  } else {
    note = `Rested. Box rest for ${Math.max(1, Math.round(injury.days_out / 7))} ${Math.round(injury.days_out / 7) === 1 ? "week" : "weeks"}.`;
  }
  const closed: Message = {
    ...message,
    actions: [],
    body: `${message.body}\n\n${note}`,
    read_at: message.read_at ?? date,
  };
  return { ...w, messages: w.messages.map((m) => (m.id === messageId ? closed : m)) };
}
