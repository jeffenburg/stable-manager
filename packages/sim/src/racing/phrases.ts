import { logCell, RACE_EVENT, type RaceLog } from "../schema";

/**
 * In-running comments from the log, in the form book's clipped voice
 * ("held up in rear, short of room 2f out, kept on"). Deterministic: the
 * same log always reads the same way.
 */

export function phraseFor(log: RaceLog, runner: number): string {
  const S = log.segments.length;
  const n = log.runners.length;
  const finish = log.result.order.indexOf(runner);
  const rankAt = (k: number) => rankOf(log, runner, k);
  const earlyRank = rankAt(Math.min(1, S - 1));
  const midRank = rankAt(Math.floor(S / 2));
  const ledThroughout = Array.from({ length: S }, (_, k) => rankAt(k)).every((r) => r === 0);
  const events = new Set<number>();
  for (let k = 0; k < S; k++) events.add(logCell(log, "event", runner, k));
  const lengths = log.result.lengths_behind[finish] ?? 0;

  const parts: string[] = [];

  // Early position.
  if (events.has(RACE_EVENT.slow_start)) parts.push("slowly away");
  if (earlyRank === 0) parts.push(ledThroughout ? "made all" : "led");
  else if (earlyRank < Math.max(2, Math.ceil(n * 0.3))) parts.push("prominent");
  else if (earlyRank < n * 0.65) parts.push("in midfield");
  else parts.push("held up in rear");

  // The ride's mistakes (DESIGN.md §8 "How the ride matters"; 5 Dec 2026).
  if (events.has(RACE_EVENT.pulled_hard)) parts.push("pulled hard, wasted energy early");
  if (events.has(RACE_EVENT.pace_error))
    parts.push(earlyRank <= 1 ? "went off too fast" : "given too much to do");
  if (events.has(RACE_EVENT.wide)) parts.push("raced wide on the bend");
  if (events.has(RACE_EVENT.ran_green)) parts.push("ran green");
  if (events.has(RACE_EVENT.kicked_early)) parts.push("rider went for home too soon");
  if (events.has(RACE_EVENT.left_late)) parts.push("rider left it too late");

  // Trouble.
  if (events.has(RACE_EVENT.blocked)) {
    parts.push(
      events.has(RACE_EVENT.switched) ? "short of room 2f out, switched" : "short of room 2f out",
    );
  }

  // Finish.
  if (finish === 0) {
    if (ledThroughout) parts.push(lengths_to_second(log) > 2 ? "kept on strongly" : "kept on well");
    else if (midRank === 0) parts.push("ridden out");
    else if (earlyRank >= n * 0.65) parts.push("ran on to lead inside final furlong");
    else parts.push("led 1f out, ridden out");
  } else if (events.has(RACE_EVENT.weakened)) {
    parts.push(midRank <= 1 ? "weakened final furlong" : "weakened");
  } else if (finish < 3) {
    parts.push(earlyRank > midRank || midRank > finish ? "kept on" : "kept on, not pace of winner");
  } else if (earlyRank >= n * 0.65 && lengths > 4) {
    parts.push(lengths > 8 ? "never got into it" : "never a factor");
  } else if (lengths > 8) {
    parts.push(midRank > finish ? "never dangerous" : "faded");
  } else if (midRank > finish) {
    parts.push("stayed on, never nearer");
  } else if (events.has(RACE_EVENT.kicked)) {
    parts.push("effort 2f out, no extra");
  } else {
    parts.push("one pace");
  }

  return dedupe(parts).join(", ");
}

function rankOf(log: RaceLog, runner: number, k: number): number {
  const mine = logCell(log, "position", runner, k);
  let rank = 0;
  for (let j = 0; j < log.runners.length; j++) {
    if (j === runner) continue;
    const other = logCell(log, "position", j, k);
    if (other > mine || (other === mine && j < runner)) rank++;
  }
  return rank;
}

function lengths_to_second(log: RaceLog): number {
  return log.result.lengths_behind[1] ?? 0;
}

function dedupe(parts: string[]): string[] {
  return parts.filter((p, i) => parts.indexOf(p) === i);
}
