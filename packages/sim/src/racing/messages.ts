import type { IsoDate, Message, Staff, World } from "../schema";

/** The inbox (DESIGN.md §14 "Home"): reading and counting messages. Pure. */

/** Mark every unread message read, dated today. */
export function markAllRead(world: World, date: IsoDate = world.current_date): World {
  if (!world.messages.some((m) => m.read_at === null)) return world;
  return {
    ...world,
    messages: world.messages.map((m) => (m.read_at === null ? { ...m, read_at: date } : m)),
  };
}

export function markMessageRead(
  world: World,
  messageId: string,
  date: IsoDate = world.current_date,
): World {
  return {
    ...world,
    messages: world.messages.map((m) =>
      m.id === messageId && m.read_at === null ? { ...m, read_at: date } : m,
    ),
  };
}

export function unreadCount(world: World): number {
  return world.messages.filter((m) => m.read_at === null).length;
}

/** Messages newest first, unread before read on the same day. */
export function inbox(world: World): Message[] {
  return [...world.messages].sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      Number(a.read_at !== null) - Number(b.read_at !== null) ||
      b.id.localeCompare(a.id),
  );
}

/**
 * Who writes for the yard: the assistant trainer, else the head lad, else
 * nobody (the game itself signs). A 12-box yard starts with no assistant
 * (DESIGN.md §2, §9), so most careers hear from the head lad first.
 */
export function yardVoice(world: World): Staff | null {
  const staff = world.people.filter(
    (p): p is Staff => p.role === "staff" && p.stable_id === world.player_stable_id,
  );
  return (
    staff.find((p) => p.attributes.staff_role === "assistant_trainer") ??
    staff.find((p) => p.attributes.staff_role === "head_lad") ??
    null
  );
}

/**
 * The next message id: one past the highest in use (7 Dec 2026: it was the count plus one, and
 * once the rolling notes replaced last week's, the count fell behind the ids and a new message
 * took one already in use, "Encountered two children with the same key msg_000205").
 */
export function nextMessageId(world: World): string {
  let max = 0;
  for (const m of world.messages) {
    const n = Number(m.id.slice(4));
    if (Number.isFinite(n) && n > max) max = n;
  }
  return `msg_${String(max + 1).padStart(6, "0")}`;
}
