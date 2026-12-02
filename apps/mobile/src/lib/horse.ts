import { type Horse, horseTypeCode, type Person, racingAge, type World } from "@stable/sim";

/** Horse-level display helpers. Perceived attributes only; the hidden layer never reaches the app. */

export const SEX_LETTER: Record<Horse["sex"], string> = {
  colt: "c",
  filly: "f",
  gelding: "g",
  horse: "h",
  mare: "m",
};

/** "3 f" */
export function ageSex(horse: Horse, currentDate: string): string {
  return `${racingAge(horse.dob, currentDate)} ${SEX_LETTER[horse.sex]}`;
}

/** The GB flat mark, or null while unraced / unassessed. */
export function flatMark(horse: Horse): number | null {
  return (
    horse.state.handicap_marks.find((m) => m.jurisdiction === "GB" && m.code === "flat")?.mark ??
    null
  );
}

export function typeCode(horse: Horse) {
  return horseTypeCode(horse.perceived_attributes);
}

/** "Mrs J. Hartley" style is for later; for now "J. Hartley". */
export function ownerName(world: World, horse: Horse): string {
  const owner: Person | undefined = world.people.find((p) => p.id === horse.owner_id);
  return owner ? `${owner.first_name.charAt(0)}. ${owner.last_name}` : "—";
}

/** The next-run column: nothing is entered yet, injuries show as "Inj Nw". */
export function nextRunLabel(horse: Horse): { text: string; tone: "accent" | "bad" | "muted" } {
  const injury = horse.state.injuries[0];
  if (injury) return { text: `Inj ${Math.max(1, Math.ceil(injury.days_out / 7))}w`, tone: "bad" };
  return { text: "—", tone: "muted" };
}
