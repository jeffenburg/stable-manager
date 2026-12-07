import { addDays, type DayEvent, type World } from "@stable/sim";
import { meetingWords } from "./meetings";
import { shortTrackName } from "./races";

/**
 * The day tick overlay's log (DESIGN.md §14 "Day tick overlay"): one line per
 * step, generated from the events the sim emitted, never written separately.
 * Pure, so the lines can be tested without a screen.
 */

export interface OurRun {
  race_id: string;
  /** Our horses in the race, in finishing order. */
  horse_names: string[];
  track: string;
  off_time: string;
  /** Finishing positions of our horses, in the same order; empty while the race is pending. */
  positions: number[];
  runners: number;
  /** Waiting for the player to start it (the pre-race screen). */
  pending: boolean;
}

export interface TickLog {
  lines: string[];
  ourRuns: OurRun[];
}

export function tickLogLines(world: World, events: readonly DayEvent[]): TickLog {
  const races = new Map(world.races.map((r) => [r.id, r]));
  const tracks = new Map(world.tracks.map((t) => [t.id, shortTrackName(t.name)]));
  const horses = new Map(world.horses.map((h) => [h.id, h.name]));
  const playerId = world.player_stable_id;
  const lines: string[] = [];

  // The named meetings (DESIGN.md §4): today's by name first, tomorrow's as a warning.
  const todayMeeting = world.fixtures.find((f) => f.date === world.current_date && f.meeting_name);
  if (todayMeeting) lines.push(meetingWords(todayMeeting) ?? "");
  const tomorrow = addDays(world.current_date, 1);
  const tomorrowMeeting = world.fixtures.find((f) => f.date === tomorrow && f.meeting_name);
  if (
    tomorrowMeeting &&
    !(todayMeeting && todayMeeting.meeting_name === tomorrowMeeting.meeting_name)
  )
    lines.push(`Tomorrow: ${meetingWords(tomorrowMeeting)}`);

  const closed = events.filter((e) => e.type === "entries_closed");
  if (closed.length > 0) {
    const ours = closed.reduce((n, e) => {
      const mine = world.entries.filter(
        (x) => x.race_id === e.race_id && x.stable_id === playerId && x.withdrawn_reason === null,
      ).length;
      return n + mine;
    }, 0);
    lines.push(
      `Entries close: ${closed.length} ${closed.length === 1 ? "race" : "races"}${
        ours > 0 ? `, ${ours} of ours entered` : ""
      }`,
    );
  }

  const declared = events.filter((e) => e.type === "declared");
  if (declared.length > 0) {
    const names = [
      ...new Set(declared.map((e) => tracks.get(races.get(e.race_id)?.track_id ?? "") ?? "?")),
    ];
    lines.push(`Declarations: ${names.join(", ")}`);
  }

  const training = events.find((e) => e.type === "training");
  if (training && training.type === "training") {
    if (training.worked > 0) {
      lines.push(
        `Training: ${training.worked} of ours ${training.worked === 1 ? "worked" : "worked"}`,
      );
    }
    for (const id of training.injured_horse_ids) {
      lines.push(`Injury: ${horses.get(id) ?? id}`);
    }
  }

  const marks = events.find((e) => e.type === "marks");
  if (marks && marks.type === "marks") {
    lines.push(
      `Handicapper: ${marks.changed} ${marks.changed === 1 ? "rating" : "ratings"} reassessed`,
    );
    for (const o of marks.ours) {
      lines.push(
        o.from === null
          ? `${o.name}: a first OR of ${o.to}`
          : `${o.name}: ${o.to > o.from ? "up" : "down"} ${Math.abs(o.to - o.from)} to ${o.to}`,
      );
    }
  }

  // Meetings lost to the weather (DESIGN.md §4).
  for (const e of events) {
    if (e.type !== "abandoned") continue;
    lines.push(
      `Abandoned: ${tracks.get(e.track_id) ?? "a meeting"} (${e.reason === "frost" ? "frost" : "waterlogged"})${
        e.our_entries > 0
          ? `, ${e.our_entries} of ours, fee${e.our_entries === 1 ? "" : "s"} refunded`
          : ""
      }`,
    );
  }

  const market = events.find((e) => e.type === "market");
  if (market && market.type === "market" && (market.listed > 0 || market.sold > 0)) {
    lines.push(`Market: ${market.listed} listed, ${market.sold} sold between the yards`);
  }

  const targets = events.find((e) => e.type === "targets");
  if (targets && targets.type === "targets") {
    const parts: string[] = [];
    if (targets.reminded > 0)
      parts.push(
        `${targets.reminded} ${targets.reminded === 1 ? "entry" : "entries"} closing soon`,
      );
    if (targets.dropped > 0)
      parts.push(`${targets.dropped} ${targets.dropped === 1 ? "target" : "targets"} dropped`);
    lines.push(`The office: ${parts.join(", ")}`);
  }

  const run = events.flatMap((e) => (e.type === "race_run" ? [e] : []));
  if (run.length > 0) {
    const meetings = new Set(run.map((e) => races.get(e.race_id)?.fixture_id));
    lines.push(
      `Racing: ${run.length} ${run.length === 1 ? "race" : "races"} at ${meetings.size} ${
        meetings.size === 1 ? "meeting" : "meetings"
      }`,
    );
  }

  const ourRuns: OurRun[] = [];
  for (const e of events) {
    if (e.type !== "race_pending") continue;
    const race = races.get(e.race_id);
    const track = tracks.get(race?.track_id ?? "") ?? "?";
    const names = e.our_horse_ids.map((id) => horses.get(id) ?? id);
    ourRuns.push({
      race_id: e.race_id,
      horse_names: names,
      track,
      off_time: race?.off_time ?? "",
      positions: [],
      runners: world.entries.filter(
        (x) => x.race_id === e.race_id && x.declared && x.withdrawn_reason === null,
      ).length,
      pending: true,
    });
    // No log line: the overlay names the runner over its Go to the race button (7 Dec 2026).
  }
  for (const e of run) {
    if (e.our_horse_ids.length === 0) continue;
    const race = races.get(e.race_id);
    const track = tracks.get(race?.track_id ?? "") ?? "?";
    const positions = e.our_horse_ids.map(
      (id) => world.runs.find((r) => r.race_id === e.race_id && r.horse_id === id)?.position ?? 0,
    );
    const names = e.our_horse_ids.map((id) => horses.get(id) ?? id);
    ourRuns.push({
      race_id: e.race_id,
      horse_names: names,
      track,
      off_time: race?.off_time ?? "",
      positions,
      runners: e.runners,
      pending: false,
    });
    lines.push(
      `Our runner: ${names.join(" and ")}, ${track} ${race?.off_time ?? ""} — ${positions.map((p) => placingWords(p, e.runners)).join(", ")}`,
    );
    // The moment's weight (DESIGN.md §12): the overlay names a big day, a career day or a blow.
    for (const m of e.our_moments ?? []) {
      const name = horses.get(m.horse_id) ?? m.horse_id;
      if (m.tier === "career_day") lines.push(`A career day for the yard: ${name}`);
      else if (m.tier === "big_day") lines.push(`A big day for the yard: ${name}`);
      else if (m.blow >= 3) lines.push(`A bad day: ${name}, fancied and well beaten`);
    }
  }

  const money = events.find((e) => e.type === "money");
  if (money && money.type === "money") {
    const pounds = (n: number) => `£${Math.round(n).toLocaleString("en-GB")}`;
    if (money.month_end) {
      const m = money.month_end;
      const income = m.fees_in + m.recharges_in;
      const out = m.rent + m.wages + m.feed + m.routine;
      lines.push(`Fees in: ${pounds(income)}`);
      lines.push(
        `Bills paid: ${pounds(out)} (rent ${pounds(m.rent)}, wages ${pounds(m.wages)}, feed ${pounds(m.feed)}, vet and farrier ${pounds(m.routine)})`,
      );
    }
    if (money.month_end && money.month_end.late_owners.length > 0) {
      lines.push(`Not paid: ${money.month_end.late_owners.join(", ")}`);
    }
    if (money.late_in > 0) lines.push(`Late payment in: ${pounds(money.late_in)}`);
    if (money.prize_in > 0) lines.push(`Prize money: ${pounds(money.prize_in)}`);
    if (money.race_costs > 0) lines.push(`Race-day costs: ${pounds(money.race_costs)}`);
    if (money.month_end) lines.push(`Balance: ${pounds(money.balance)}`);
  }

  if (lines.length === 0) lines.push("A quiet day in the yard");
  return { lines, ourRuns };
}

/** "won", "2nd of 11", "7th of 11". */
export function placingWords(position: number, runners: number): string {
  if (position === 1) return "won";
  return `${ordinal(position)} of ${runners}`;
}

export function ordinal(n: number): string {
  const v = n % 100;
  if (v >= 11 && v <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}
