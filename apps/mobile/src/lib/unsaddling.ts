import type { Horse, MomentRecord, Run, World } from "@stable/sim";
import { formatPersonShort } from "./format";
import { raceContext } from "./racecard";

/**
 * What the unsaddling screen shows after one of ours has run (DESIGN.md §14 "Live race",
 * decided 3 Dec 2026): the placing, the margin and who to, the money and what reaches the
 * yard, the assistant's debrief and the owner's line (the same words that went to the
 * inbox), and the horse afterwards in plain words. Pure: a projection of the world.
 */
export interface UnsaddlingRow {
  horse: Horse;
  run: Run;
  jockey: string;
  /** The winner's name, or the runner-up's when we won. */
  against: string | null;
  /** Lengths: behind the winner, or our winning margin. */
  margin: number;
  /** Gross prize for the place, and the part that reaches the yard's account. */
  prizeGross: number;
  prizeToYard: number;
  /** The horse is the trainer's own, so the whole prize less the jockey's share is ours. */
  own: boolean;
  ownerName: string | null;
  assistantName: string | null;
  /** The assistant's debrief, without the owner's line. */
  debrief: string | null;
  ownerLine: string | null;
  /** How the race left the horse, in words. */
  condition: string;
  sharpened: boolean;
  /** The moment's weight (DESIGN.md §12), when the run carries it. */
  moment: MomentRecord | null;
}

export function unsaddlingFor(world: World, raceId: string): UnsaddlingRow[] {
  const ctx = raceContext(world, raceId);
  if (!ctx) return [];
  const stable = world.stables.find((s) => s.id === world.player_stable_id);
  if (!stable) return [];
  const runs = world.runs.filter((r) => r.race_id === raceId);
  const ours = runs
    .filter((r) => r.stable_id === stable.id)
    .sort((a, b) => a.position - b.position);
  const winner = runs.find((r) => r.position === 1);
  const second = runs.find((r) => r.position === 2);
  const nameOf = (horseId: string | undefined) =>
    horseId ? (world.horses.find((h) => h.id === horseId)?.name ?? null) : null;
  const rules = ctx.jurisdiction.rules;
  return ours.flatMap((run) => {
    const horse = world.horses.find((h) => h.id === run.horse_id);
    if (!horse) return [];
    const jockeyPerson = world.people.find((p) => p.id === run.jockey_person);
    const owner = world.people.find((p) => p.id === horse.owner_id);
    const own = horse.owner_id === stable.trainer_person;
    const share = rules.prize_distribution[run.position - 1] ?? 0;
    const prizeGross = Math.round(ctx.race.prize_fund * share);
    const jockeyPct = run.position === 1 ? rules.jockey_win_pct : rules.jockey_place_pct;
    const prizeToYard =
      prizeGross === 0
        ? 0
        : own
          ? Math.round(prizeGross * (1 - jockeyPct))
          : Math.round(prizeGross * rules.trainer_pct);
    const message = world.messages.find(
      (m) => m.kind === "race_debrief" && m.race_id === raceId && m.horse_id === horse.id,
    );
    const { debrief, ownerLine } = splitDebrief(message?.body ?? null);
    const assistant = message?.from_person
      ? world.people.find((p) => p.id === message.from_person)
      : undefined;
    const won = run.position === 1;
    return [
      {
        horse,
        run,
        jockey: jockeyPerson
          ? formatPersonShort(jockeyPerson.first_name, jockeyPerson.last_name)
          : "",
        against: won ? nameOf(second?.horse_id) : nameOf(winner?.horse_id),
        margin: won ? (second?.lengths_behind ?? 0) : run.lengths_behind,
        prizeGross,
        prizeToYard,
        own,
        ownerName: owner ? `${owner.first_name} ${owner.last_name}` : null,
        assistantName: assistant ? assistant.first_name : null,
        debrief,
        ownerLine,
        condition: conditionWords(run.fatigue_added, `${raceId}/${horse.id}`),
        sharpened: run.fitness_change > 0,
        moment: run.moment ?? null,
      },
    ];
  });
}

/** The debrief message carries the owner's line as a last paragraph: `Name: "words"`. */
export function splitDebrief(body: string | null): {
  debrief: string | null;
  ownerLine: string | null;
} {
  if (!body) return { debrief: null, ownerLine: null };
  const parts = body.split("\n\n");
  const last = parts[parts.length - 1] ?? "";
  const quoted = /^[^:"]+: "(.*)"$/s.exec(last);
  if (quoted && parts.length > 1) {
    return { debrief: parts.slice(0, -1).join("\n\n"), ownerLine: quoted[1] ?? null };
  }
  return { debrief: body, ownerLine: null };
}

/**
 * How much the race took out of the horse, in the yard's words; `seed` (race and horse)
 * picks one of several phrasings, the first without one.
 */
export function conditionWords(fatigueAdded: number, seed?: string): string {
  const pool =
    fatigueAdded >= 40
      ? [
          "That took plenty out. A quiet fortnight.",
          "A hard race; the lad says the legs are cold but the horse is tired. A fortnight easy.",
          "Flat out to the line and it shows. Nothing for a fortnight.",
          "Emptied the tank. Box walk tomorrow, then a quiet fortnight.",
        ]
      : fatigueAdded >= 30
        ? [
            "A hard race. Ten days before anything strenuous.",
            "Blew for a while after. Ten days easy.",
            "Had a race there. A quiet ten days and then back to work.",
            "Will be stiff in the morning. Ten days.",
          ]
        : [
            "Took little out. Could run again soon.",
            "Walked back in cool. Could go again inside a fortnight.",
            "Ate up tonight as if nothing had happened. Soon.",
            "Pulled up full of running. Next week, if there's a race.",
            "None the worse. Back in work the day after tomorrow.",
          ];
  if (seed === undefined) return pool[0] as string;
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return pool[h % pool.length] as string;
}

/** "Won", "2nd", "11th": the placing as the screen shows it. */
export function placingLabel(position: number): string {
  if (position === 1) return "Won";
  const v = position % 100;
  const suffix =
    v >= 11 && v <= 13 ? "th" : ["th", "st", "nd", "rd"][position % 10 > 3 ? 0 : position % 10];
  return `${position}${suffix}`;
}
