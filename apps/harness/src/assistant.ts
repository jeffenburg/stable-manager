import { createRng, POLICIES, runPending, type Staff, tickDay, type World } from "@stable/sim";
import { careerWorld } from "./econ";

/**
 * `pnpm harness assistant` (DESIGN.md §9 "The assistant trainer"; brief 6.8 part B, 5 Dec 2026):
 * the same career run by the sensible policy with an assistant trainer of 30, 50 and 80 in every
 * attribute (and no blind spot), all horses in the assistant's hands. Reports winners, injuries,
 * the yard's error on speed at the end, and the horses' average fitness and freshness: it should
 * be noticeable, not decisive, about one decent horse over a season.
 */
export interface AssistantRow {
  level: number;
  winners: number;
  runs: number;
  injuries: number;
  speedError: number;
  fitness: number;
  freshness: number;
}

function withAssistant(world: World, level: number): World {
  const playerId = world.player_stable_id as string;
  const maxId = world.people.reduce((m, p) => Math.max(m, Number(p.id.replace(/\D/g, "")) || 0), 0);
  const assistant: Staff = {
    id: `person_${String(maxId + 1).padStart(5, "0")}`,
    role: "staff",
    first_name: "Harness",
    last_name: "Assistant",
    nationality: "GB",
    dob: "1985-01-01",
    reputation: 40,
    stable_id: playerId,
    relationship_to_player: 0,
    contract: { wage_per_month: 3200, ends: "2030-12-31" },
    morale: 70,
    ambition: 40,
    attributes: {
      staff_role: "assistant_trainer",
      judgement: level,
      management: level,
      horsemanship: level,
      voice: 50,
      bias: { speed: 0, stamina: 0 },
    },
  };
  // Any assistant trainer the yard had goes, so this one is the yard's.
  const people = world.people.filter(
    (p) =>
      !(
        p.role === "staff" &&
        p.stable_id === playerId &&
        p.attributes.staff_role === "assistant_trainer"
      ),
  );
  return { ...world, people: [...people, assistant] };
}

/** Twelve of the world's horses moved into the yard, ours outright, so the numbers mean something. */
function biggerYard(world: World): World {
  const playerId = world.player_stable_id as string;
  const stable = world.stables.find((s) => s.id === playerId);
  if (!stable) return world;
  const pick = new Set(
    world.horses
      .filter((h) => h.stable_id !== playerId && h.status === "in_training")
      .filter((_, i) => i % 50 === 0)
      .slice(0, 12)
      .map((h) => h.id),
  );
  return {
    ...world,
    stables: world.stables.map((s) =>
      s.id === playerId ? { ...s, box_count: Math.max(s.box_count, 20) } : s,
    ),
    entries: world.entries.filter((e) => !pick.has(e.horse_id)),
    horses: world.horses.map((h) =>
      pick.has(h.id)
        ? {
            ...h,
            stable_id: playerId,
            owner_id: stable.trainer_person,
            state: { ...h.state, plan: undefined },
          }
        : h,
    ),
  };
}

export function runAssistant(seed: string, days: number): AssistantRow[] {
  const base = biggerYard(careerWorld(seed, 1));
  return [30, 50, 80].map((level) => {
    let world = withAssistant(base, level);
    const rng = createRng(`${seed}/assistant-harness`);
    let fit = 0;
    let fresh = 0;
    let samples = 0;
    let injuries = 0;
    for (let d = 0; d < days; d++) {
      // The policy picks the races; the training stays in the assistant's hands.
      const picked = POLICIES.sensible.act(world, rng.fork(world.current_date));
      const acted: World = {
        ...picked,
        horses: picked.horses.map((h) =>
          h.stable_id === picked.player_stable_id
            ? {
                ...h,
                state: {
                  ...h.state,
                  regime: undefined,
                  plan: { mode: "assistant", target_race_id: h.state.plan?.target_race_id ?? null },
                },
              }
            : h,
        ),
      };
      const before = new Set(world.horses.filter((h) => h.status === "injured").map((h) => h.id));
      world = runPending(tickDay(acted).world);
      const ours = world.horses.filter(
        (h) => h.stable_id === world.player_stable_id && h.status !== "retired",
      );
      injuries += ours.filter((h) => h.status === "injured" && !before.has(h.id)).length;
      for (const h of ours) {
        fit += h.state.fitness;
        fresh += h.state.freshness;
        samples++;
      }
    }
    const playerId = world.player_stable_id;
    const runs = world.runs.filter((r) => r.stable_id === playerId);
    const ours = world.horses.filter((h) => h.stable_id === playerId && h.status !== "retired");
    const err =
      ours.reduce(
        (s, h) => s + Math.abs(h.perceived_attributes.speed.mean - h.true_attributes.speed),
        0,
      ) / Math.max(1, ours.length);
    return {
      level,
      winners: runs.filter((r) => r.position === 1).length,
      runs: runs.length,
      injuries,
      speedError: Math.round(err * 100) / 100,
      fitness: Math.round((fit / Math.max(1, samples)) * 10) / 10,
      freshness: Math.round((fresh / Math.max(1, samples)) * 10) / 10,
    };
  });
}

export function formatAssistant(rows: AssistantRow[], days: number): string {
  return `${[
    `${days} days of the sensible policy, one career, the assistant changed`,
    "",
    "Assistant  Winners  Runs  Injuries  Speed error  Fitness  Freshness",
    ...rows.map(
      (r) =>
        `${String(r.level).padEnd(9)}  ${String(r.winners).padStart(7)}  ${String(r.runs).padStart(4)}  ${String(r.injuries).padStart(8)}  ${r.speedError.toFixed(2).padStart(11)}  ${r.fitness.toFixed(1).padStart(7)}  ${r.freshness.toFixed(1).padStart(9)}`,
    ),
  ].join("\n")}\n`;
}
