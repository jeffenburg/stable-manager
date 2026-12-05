import { nextMessageId, yardVoice } from "../racing/messages";
import type { IsoDate, Message, World } from "../schema";
import { planOf, regimeIndex, winterHoliday } from "../training/regimes";

/**
 * The winter plans (DESIGN.md §6 "Turned out"; 5 Dec 2026): on the turf review's day the
 * stand-in says who goes out in the paddock, who stays in for the all-weather, and which of
 * the trainer's own would suit a holiday. Pure.
 */
export function winterPlans(world: World, date: IsoDate): World {
  const playerId = world.player_stable_id;
  if (!playerId || !world.player?.reviews?.some((r) => r.date === date)) return world;
  const index = regimeIndex(world, date);
  const yard = index.yards.get(playerId);
  const ours = world.horses
    .filter((h) => h.stable_id === playerId && h.status === "in_training")
    .sort((a, b) => (a.name < b.name ? -1 : 1));
  if (ours.length === 0) return world;
  const busy = (id: string) => index.targets.has(id) || index.runningSoon.has(id);
  const out = ours.filter(
    (h) => planOf(h).mode === "assistant" && winterHoliday(h, yard) && !busy(h.id),
  );
  const mine = ours.filter(
    (h) => planOf(h).mode === "manual" && winterHoliday(h, yard) && !busy(h.id),
  );
  const staying = ours.filter((h) => !out.includes(h) && !mine.includes(h));
  const list = (names: string[]) =>
    names.length <= 1
      ? (names[0] ?? "")
      : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  const paragraphs = [
    out.length > 0
      ? `I'm turning ${list(out.map((h) => h.name))} out for the winter. A few weeks in the paddock does them the world of good; they'll be back in work in February, sooner if one has a target.`
      : null,
    staying.length > 0
      ? `${list(staying.map((h) => h.name))} ${staying.length === 1 ? "stays" : "stay"} in to race on the all-weather.`
      : null,
    mine.length > 0
      ? `${list(mine.map((h) => h.name))} ${mine.length === 1 ? "is" : "are"} in your hands. ${mine.length === 1 ? "That one" : "They"} would suit a holiday too: Turned out is on the regime sheet.`
      : null,
  ].filter((p): p is string => p !== null);
  const voice = yardVoice(world);
  const message: Message = {
    id: nextMessageId(world),
    stable_id: playerId,
    date,
    kind: "yard_note",
    from_person: voice?.id ?? null,
    subject: "Winter plans",
    body: `${paragraphs.join("\n\n")}${voice ? `\n\n— ${voice.first_name}` : ""}`,
    race_id: null,
    horse_id: null,
    actions: [],
    read_at: null,
  };
  return { ...world, messages: [...world.messages, message] };
}
