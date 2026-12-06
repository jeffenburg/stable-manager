import {
  type Course,
  type Effort,
  type Horse,
  type IsoDate,
  type Jockey,
  type MoreInstructions,
  PLAIN_ORDERS,
  type Quirk,
  type Race,
  type RidePosition,
  type RunningInstruction,
  type World,
} from "../schema";
import { activeEntries } from "./entries";
import { jockeyStars } from "./jockeys";
import { type RunRaceResult, runRace } from "./results";

/**
 * The player's say over a run (DESIGN.md §7 "Headgear and tactics", §14
 * "Pre-race screen"): instructions on an entry, the races left pending for
 * the player on race day, and starting one of them.
 */

export interface InstructionPatch {
  instructions?: RunningInstruction | null;
  effort?: Effort;
  position?: RidePosition | null;
  /** More instructions (DESIGN.md §7); null clears them. */
  more?: MoreInstructions | null;
}

/** The tactics, effort and position on an entry; anything left out is unchanged. */
export function setInstructions(world: World, entryId: string, patch: InstructionPatch): World {
  return {
    ...world,
    entries: world.entries.map((e) =>
      e.id === entryId
        ? {
            ...e,
            instructions: patch.instructions === undefined ? e.instructions : patch.instructions,
            effort: patch.effort ?? e.effort,
            position: patch.position === undefined ? e.position : patch.position,
            ...(patch.more === undefined
              ? {}
              : patch.more === null
                ? { more: undefined }
                : { more: patch.more }),
          }
        : e,
    ),
  };
}

/** Whether the player has a declared runner in the race. */
export function hasPlayerRunner(world: World, raceId: string): boolean {
  if (world.player_stable_id === null) return false;
  return activeEntries(world, raceId).some(
    (e) => e.declared && e.stable_id === world.player_stable_id,
  );
}

/**
 * Declared races with a runner of the player's that have reached their day
 * and not been run: the tick leaves these for the pre-race screen. Off-time
 * order, earliest day first.
 */
export function pendingRaces(world: World, date: IsoDate = world.current_date): Race[] {
  const fixtureDate = new Map(world.fixtures.map((f) => [f.id, f.date]));
  return world.races
    .filter(
      (r) =>
        r.status === "declared" &&
        (fixtureDate.get(r.fixture_id) ?? "") <= date &&
        hasPlayerRunner(world, r.id),
    )
    .sort(
      (a, b) =>
        (fixtureDate.get(a.fixture_id) ?? "").localeCompare(fixtureDate.get(b.fixture_id) ?? "") ||
        a.off_time.localeCompare(b.off_time) ||
        a.id.localeCompare(b.id),
    );
}

/**
 * Start a pending race now: the same seed the tick would use, so a replay is
 * identical, and the same write-back. Null before race day or when the race is not
 * declared.
 */
export function startRace(
  world: World,
  raceId: string,
  date: IsoDate = world.current_date,
): RunRaceResult | null {
  const race = world.races.find((r) => r.id === raceId);
  if (race?.status !== "declared") return null;
  const fixture = world.fixtures.find((f) => f.id === race.fixture_id);
  if (!fixture || fixture.date > date) return null;
  return runRace(world, race, date);
}

/** A full set of orders: the basic three and the more. */
export interface Orders {
  instructions: RunningInstruction | null;
  effort: Effort;
  position: RidePosition | null;
  more: MoreInstructions;
}

/**
 * The assistant's suggestion (DESIGN.md §7 "More instructions"; 5 Dec 2026): orders built from
 * the horse's known quirks, its running style, the course and the jockey, with a one-line
 * reason. Reads only what the yard knows (the perceived quirks, the public stars).
 */
export function suggestOrders(
  world: World,
  horse: Horse,
  course: Course,
  jockey: Jockey | null,
): Orders & { reason: string } {
  const quirks: Quirk[] = horse.perceived_attributes.quirks ?? [];
  const she = horse.sex === "filly" || horse.sex === "mare";
  const him = she ? "her" : "him";
  const runs = horse.state.handicap_marks.find((m) => m.code === "flat")?.runs_count ?? 0;
  const more: MoreInstructions = { ...PLAIN_ORDERS };
  let instructions: RunningInstruction | null = null;
  let effort: Effort = "normal";
  const why: string[] = [];
  if (quirks.includes("keen")) {
    more.cover = "get";
    instructions = "hold_up";
    why.push(`get ${him} covered up, ${she ? "she" : "he"}'s keen`);
  }
  if (quirks.includes("hates_kickback")) {
    more.cover = "clear";
    why.push(`keep ${him} clear of the kickback`);
  }
  if (quirks.includes("idles")) {
    more.hold_front = true;
    why.push(`don't let ${him} hit the front too soon`);
  }
  if (quirks.includes("needs_pace")) {
    more.no_pace = "make";
    why.push("make it if there's no pace");
  }
  if (quirks.includes("dominates")) {
    instructions = "make_all";
    why.push(`let ${him} bowl along in front`);
  }
  if (quirks.includes("slow_to_stride") && instructions !== "make_all") {
    instructions = "hold_up";
    why.push(`${she ? "she" : "he"}'s slow into ${she ? "her" : "his"} stride, so drop ${him} in`);
  }
  if (quirks.includes("lazy")) {
    effort = "all_out";
    why.push(`${she ? "she" : "he"} needs a strong ride`);
  }
  const hangs = quirks.find((q) => q === "hangs_left" || q === "hangs_right");
  if (hangs) {
    const wrong = hangs === "hangs_left" ? "right" : "left";
    if (course.handedness === wrong)
      why.push(
        `${she ? "she" : "he"} hangs ${hangs === "hangs_left" ? "left" : "right"}, the wrong way round here`,
      );
  }
  if (runs < 3 && quirks.length === 0) {
    more.education = runs === 0;
    why.push(
      runs === 0
        ? `an education: let ${him} learn, no hard race`
        : "still learning, ride to the style",
    );
  }
  if (instructions === null && horse.running_style !== "unknown") {
    instructions =
      horse.running_style === "front_runner"
        ? "front_run"
        : horse.running_style === "prominent"
          ? "prominent"
          : horse.running_style === "hold_up"
            ? "hold_up"
            : "mid_division";
  }
  const reading = jockey ? rideReading(world, jockey, instructions, more) : "";
  const reason =
    why.length > 0
      ? `${why[0]?.charAt(0).toUpperCase()}${why[0]?.slice(1)}${why.length > 1 ? `; ${why.slice(1).join("; ")}` : ""}.`
      : "Ride to his usual style; nothing we know of needs saying.".replace(
          "his",
          she ? "her" : "his",
        );
  return {
    instructions,
    effort,
    position: null,
    more,
    reason: reading ? `${reason} ${reading}` : reason,
  };
}

/**
 * The orders read against the jockey (DESIGN.md §7): a strength worth using and the risk these
 * orders run with this rider, from their public stars ("Okafor is a strong finisher but can get
 * there too soon. Hold him up as late as you dare.").
 */
export function rideReading(
  world: World,
  jockey: Jockey,
  instructions: RunningInstruction | null,
  more: MoreInstructions = PLAIN_ORDERS,
): string {
  const s = jockeyStars(world, jockey);
  const name = jockey.last_name;
  const good =
    s.strength >= 4
      ? "a strong finisher"
      : s.pace_judgement >= 4
        ? "a fine judge of pace"
        : s.tactics >= 4
          ? "good at finding a gap"
          : s.starts >= 4
            ? "quick from the stalls"
            : null;
  const risk =
    (instructions === "make_all" || instructions === "front_run") && s.pace_judgement <= 2
      ? "can go too fast in front"
      : (instructions === "hold_up" || instructions === "ride_for_luck" || more.move === "gap") &&
          s.tactics <= 2
        ? "can get stuck in a big field"
        : (more.move === "late" || more.hold_front) && s.timing <= 2
          ? "can leave it too late"
          : s.timing <= 2
            ? "can get there too soon"
            : more.cover === "get" && s.horse_handling <= 2
              ? "isn't the best at settling one"
              : null;
  if (!good && !risk) return "";
  if (good && risk) return `${name} is ${good} but ${risk}.`;
  return good ? `${name} is ${good}.` : `${name} ${risk}.`;
}

/** The trainer's usual instructions for a horse, applied at declaration; null clears them. */
export function setUsualOrders(world: World, horseId: string, usual: Orders | null): World {
  return {
    ...world,
    horses: world.horses.map((h) =>
      h.id === horseId
        ? {
            ...h,
            state: {
              ...h.state,
              usual: usual
                ? {
                    instructions: usual.instructions,
                    effort: usual.effort,
                    position: usual.position,
                    more: usual.more,
                  }
                : undefined,
            },
          }
        : h,
    ),
  };
}
