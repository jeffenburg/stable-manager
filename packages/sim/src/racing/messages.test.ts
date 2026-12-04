import { describe, expect, it } from "vitest";
import { generateWorld } from "../generate/world";
import { createRng } from "../rng";
import type { World } from "../schema";
import { tickDay } from "../tick/day";
import { debriefFor, ownerLine } from "./debrief";
import { enterHorse } from "./entries";
import { startRace } from "./instructions";
import { inbox, markAllRead, markMessageRead, unreadCount } from "./messages";

const generated = generateWorld("42");
const player = generated.stables[0];
if (!player) throw new Error("no stables");
const playerId = player.id;
const start: World = { ...generated, player_stable_id: playerId };

function ourRaceDay(): { world: World; raceId: string; horseId: string } {
  const fixtures = new Map(start.fixtures.map((f) => [f.id, f.date]));
  const horses = start.horses.filter((h) => h.stable_id === playerId);
  const races = [...start.races].sort((a, b) =>
    (fixtures.get(a.fixture_id) ?? "").localeCompare(fixtures.get(b.fixture_id) ?? ""),
  );
  let entered: { world: World; raceId: string; horseId: string } | null = null;
  for (const race of races) {
    for (const horse of horses) {
      const res = enterHorse(start, horse.id, race.id);
      if (res.ok) {
        entered = { world: res.world, raceId: race.id, horseId: horse.id };
        break;
      }
    }
    if (entered) break;
  }
  if (!entered) throw new Error("nothing enterable");
  let w = entered.world;
  for (let i = 0; i < 40; i++) {
    const t = tickDay(w);
    w = t.world;
    if (t.events.some((e) => e.type === "race_pending" && e.race_id === entered?.raceId)) {
      return { world: w, raceId: entered.raceId, horseId: entered.horseId };
    }
  }
  throw new Error("race never came up");
}

describe("the race debrief", () => {
  const { world, raceId, horseId } = ourRaceDay();
  const started = startRace(world, raceId);
  if (!started) throw new Error("did not start");
  const after = started.world;

  it("lands one message from the assistant per runner of ours, unread, with the owner's line", () => {
    const debriefs = (w: World) => w.messages.filter((x) => x.kind === "race_debrief");
    expect(debriefs(world)).toEqual([]);
    expect(debriefs(after)).toHaveLength(1);
    const m = debriefs(after)[0];
    if (!m) throw new Error("message");
    expect(m.kind).toBe("race_debrief");
    expect(m.horse_id).toBe(horseId);
    expect(m.race_id).toBe(raceId);
    expect(m.read_at).toBeNull();
    expect(m.stable_id).toBe(playerId);
    const assistant = after.people.find(
      (p) =>
        p.role === "staff" &&
        p.stable_id === playerId &&
        p.attributes.staff_role === "assistant_trainer",
    );
    expect(m.from_person).toBe(assistant?.id ?? null);
    const horse = after.horses.find((h) => h.id === horseId);
    expect(m.subject.startsWith(`${horse?.name}: `)).toBe(true);
    expect(m.body.length).toBeGreaterThan(40);
    const owner = after.people.find((p) => p.id === horse?.owner_id);
    expect(m.body).toContain(`${owner?.first_name} ${owner?.last_name}:`);
    expect(unreadCount(after)).toBe(unreadCount(world) + 1);
  });

  it("reads the same whichever way the race is run", () => {
    // The tick goes on to the next day, whose training writes its own messages (work
    // reports, the vet), so only the race's debriefs are compared.
    const debriefs = (w: World) =>
      w.messages.filter((m) => m.kind === "race_debrief").map((m) => m.body);
    const viaTick = tickDay(world).world;
    expect(debriefs(viaTick)).toEqual(debriefs(after));
    expect(debriefs(after)).toHaveLength(1);
  });

  it("can be marked read once, and the inbox puts unread first", () => {
    const m = after.messages.find((x) => x.kind === "race_debrief");
    if (!m) throw new Error("message");
    const read = markMessageRead(after, m.id);
    const find = (w: World) => w.messages.find((x) => x.id === m.id);
    expect(find(read)?.read_at).toBe(after.current_date);
    expect(unreadCount(read)).toBe(unreadCount(after) - 1);
    expect(find(markMessageRead(read, m.id, "2099-01-01"))?.read_at).toBe(after.current_date);
    const two: World = {
      ...read,
      messages: [
        { ...m, read_at: after.current_date },
        { ...m, id: "msg_999998", read_at: null, subject: "Later, unread" },
        { ...m, id: "msg_999999", read_at: after.current_date, subject: "Later, read" },
      ],
    };
    expect(inbox(two).map((x) => x.id)).toEqual(["msg_999998", "msg_999999", m.id]);
    // Mark all read: every unread message dated today, the read ones untouched, inert when nothing is unread.
    const all = markAllRead(two);
    expect(unreadCount(all)).toBe(0);
    expect(all.messages.find((x) => x.id === "msg_999998")?.read_at).toBe(two.current_date);
    expect(all.messages.find((x) => x.id === "msg_999999")?.read_at).toBe(after.current_date);
    expect(markAllRead(all)).toBe(all);
  });

  it("explains the run from the log and ends with what comes next", () => {
    const record = after.race_logs.find((l) => l.id === raceId);
    const run = after.runs.find((r) => r.race_id === raceId && r.horse_id === horseId);
    const horse = world.horses.find((h) => h.id === horseId);
    if (!record || !run || !horse) throw new Error("fixture");
    const text = debriefFor({
      log: record.log,
      runner: record.log.runners.indexOf(horseId),
      horse,
      run,
      trackName: "Newmarket",
      going: run.going,
      rng: createRng("x"),
    });
    // The forward line: when the horse runs again, in one of the yard's ways of saying it.
    expect(text).toMatch(/week|days|arguments|soon|fortnight|month|again|tomorrow|on the go/i);
    expect(text).toMatch(/\.$/);
    expect(
      debriefFor({
        log: record.log,
        runner: record.log.runners.indexOf(horseId),
        horse,
        run,
        trackName: "Newmarket",
        going: run.going,
        rng: createRng("x"),
      }),
    ).toBe(text);
  });

  it("gives an impatient owner a sharper line than a patient one when beaten", () => {
    const horse = world.horses.find((h) => h.id === horseId);
    const owner = world.people.find((p) => p.id === horse?.owner_id);
    const run = after.runs.find((r) => r.horse_id === horseId);
    if (!horse || owner?.role !== "owner" || !run) throw new Error("fixture");
    const beaten = { ...run, position: 7, runners: 10, lengths_behind: 6 };
    const impatient = { ...owner, attributes: { ...owner.attributes, patience: 20 } };
    const patient = { ...owner, attributes: { ...owner.attributes, patience: 80 } };
    expect(ownerLine(impatient, horse, beaten, createRng("o"))).toMatch(
      /poor|Disappointing|not paying/,
    );
    expect(ownerLine(patient, horse, beaten, createRng("o"))).toMatch(/Not our day|learn|sound/);
    expect(ownerLine(patient, horse, { ...run, position: 1 }, createRng("o"))).toMatch(
      /Marvellous|Delighted|well done/i,
    );
  });
});
