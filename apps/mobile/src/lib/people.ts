import type { Person, StaffRole } from "@stable/sim";

/** Job titles for people as the app names them. Pure. */

export const STAFF_ROLE_LABEL: Record<StaffRole, string> = {
  assistant_trainer: "assistant trainer",
  head_lad: "head lad",
  work_rider: "work rider",
  travelling_head: "travelling head lad",
  stable_hand: "stable hand",
  secretary: "secretary",
  vet: "vet",
  farrier: "farrier",
  physio: "physio",
};

/** "head lad", "owner", "trainer", "jockey". */
export function personRoleWords(person: Person): string {
  if (person.role === "staff") return STAFF_ROLE_LABEL[person.attributes.staff_role];
  return person.role;
}

/** "Tom Hartley, head lad" for a sign-off. */
export function signOff(person: Person): string {
  return `${person.first_name} ${person.last_name}, ${personRoleWords(person)}`;
}
