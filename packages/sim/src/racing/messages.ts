import type { IsoDate, Message, World } from "../schema";

/** The inbox (DESIGN.md §14 "Home"): reading and counting messages. Pure. */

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

export function nextMessageId(world: World): string {
  return `msg_${String(world.messages.length + 1).padStart(6, "0")}`;
}
