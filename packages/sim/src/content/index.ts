import { jurisdictionsJson, tracksJson, wfaJson, yearTemplateJson } from "@stable/content";
import { z } from "zod";
import {
  type Jurisdiction,
  JurisdictionSchema,
  type SeasonTemplate,
  SeasonTemplateSchema,
  type Track,
  TrackSchema,
  WfaSchema,
  type WfaTable,
} from "../schema";

/**
 * Typed, validated access to @stable/content. Parsing happens once per
 * process and throws with a precise path if a content file is malformed.
 */

let tracksCache: readonly Track[] | undefined;
let jurisdictionsCache: readonly Jurisdiction[] | undefined;
let yearCache: SeasonTemplate | undefined;
let wfaCache: WfaTable | undefined;

export function loadTracks(): readonly Track[] {
  tracksCache ??= z.array(TrackSchema).parse(tracksJson);
  return tracksCache;
}

export function loadJurisdictions(): readonly Jurisdiction[] {
  jurisdictionsCache ??= z.array(JurisdictionSchema).parse(jurisdictionsJson);
  return jurisdictionsCache;
}

export function loadJurisdiction(code: string): Jurisdiction {
  const j = loadJurisdictions().find((x) => x.code === code);
  if (!j) throw new Error(`No jurisdiction "${code}" in content`);
  return j;
}

/** The racing year's fixture template (DESIGN.md §4 "The racing year"). */
export function loadYearTemplate(): SeasonTemplate {
  yearCache ??= SeasonTemplateSchema.parse(yearTemplateJson);
  return yearCache;
}

export function loadWfa(): WfaTable {
  wfaCache ??= WfaSchema.parse(wfaJson);
  return wfaCache;
}
