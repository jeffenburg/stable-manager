import type { RaceLog } from "@stable/sim";
import { useEffect, useState } from "react";
import { readRaceLog } from "../db/careers";
import { deserialiseRaceLog } from "../lib/saves";
import { useWorldStore } from "./world-store";

/**
 * The log of one race: from the World when the race ran this session, else
 * from the race_log table (DESIGN.md §15 "Local saves"). `undefined` while the
 * table is being read, `null` when the race has no log.
 */
export function useRaceLog(raceId: string | undefined): RaceLog | null | undefined {
  const inMemory = useWorldStore(
    (s) => s.world?.race_logs.find((l) => l.id === raceId)?.log ?? null,
  );
  const careerId = useWorldStore((s) => s.careerId);
  const [stored, setStored] = useState<{ raceId: string; log: RaceLog | null } | null>(null);

  useEffect(() => {
    if (inMemory || !raceId || !careerId) return;
    let live = true;
    readRaceLog(careerId, raceId)
      .then((json) => {
        if (live) setStored({ raceId, log: json ? deserialiseRaceLog(json) : null });
      })
      .catch((e) => {
        console.error(`[saves] race log ${raceId}: ${e instanceof Error ? e.message : String(e)}`);
        if (live) setStored({ raceId, log: null });
      });
    return () => {
      live = false;
    };
  }, [inMemory, raceId, careerId]);

  if (inMemory) return inMemory;
  if (stored && stored.raceId === raceId) return stored.log;
  return undefined;
}
