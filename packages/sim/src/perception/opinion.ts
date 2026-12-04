import type { PerceivedAttributes, Sex } from "../schema";
import { describeGoing, horseTypeCode } from "./type-code";

/**
 * Staff opinion in prose, built only from perceived attributes (DESIGN.md
 * §5 "Perceived attributes": five-point descriptions, uncertainty carried in
 * the words). Deterministic: the same beliefs always read the same way, so
 * the player learns the vocabulary. Reused by messages and the AI later.
 */

export interface StaffOpinion {
  /** The assistant trainer's view: type, ground, stamina and pace. */
  assistant: string;
  /** The head lad's view: soundness, temperament and condition. */
  headLad: string;
}

/**
 * `seed` (the horse's id) picks which of several phrasings each belief gets, so two horses
 * with the same belief do not read identically while one horse always reads the same;
 * without a seed the first phrasing is used (3 Dec 2026).
 */
export function staffOpinion(p: PerceivedAttributes, sex: Sex, seed?: string): StaffOpinion {
  const v = variantPicker(seed);
  return { assistant: assistantView(p, v), headLad: headLadView(p, sex, v) };
}

type Pick = (key: string, options: readonly string[]) => string;

function variantPicker(seed: string | undefined): Pick {
  return (key, options) => {
    if (seed === undefined) return options[0] as string;
    let h = 2166136261;
    for (const ch of `${seed}/${key}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
    return options[h % options.length] as string;
  };
}

function assistantView(p: PerceivedAttributes, v: Pick): string {
  const parts: string[] = [];
  switch (horseTypeCode(p)) {
    case "SP":
      parts.push(v("type", ["looks a sprinter", "a sprinter, I'd say", "all speed; a sprinter"]));
      break;
    case "SM":
      parts.push(
        v("type", [
          "looks a sprinter-miler",
          "six or seven furlongs is the game",
          "a sprinter-miler type",
        ]),
      );
      break;
    case "M":
      parts.push(
        v("type", ["looks a miler", "a mile should be the trip", "a miler through and through"]),
      );
      break;
    case "MD":
      parts.push(
        v("type", [
          "should want middle distances",
          "a mile and a quarter to a mile and a half, I'd think",
          "a middle-distance horse",
        ]),
      );
      break;
    case "ST":
      parts.push(v("type", ["looks a stayer", "the further the better", "a stayer, all day long"]));
      break;
    case "AW":
      parts.push(
        v("type", [
          "looks an all-weather horse",
          "the sand suits",
          "an all-weather horse if ever I saw one",
        ]),
      );
      break;
    default:
      parts.push(
        v("type", [
          "hard to say what trip suits yet",
          "no idea of the trip yet",
          "trip a mystery for now",
        ]),
      );
  }
  switch (describeGoing(p)) {
    case "Good or faster":
      parts.push(
        v("going", [
          "probably best on fast ground",
          "wants it quick underfoot",
          "a fast-ground horse",
        ]),
      );
      break;
    case "Soft or slower":
      parts.push(
        v("going", [
          "wants some cut in the ground",
          "comes alive when it rains",
          "a soft-ground horse",
        ]),
      );
      break;
    case "Any":
      parts.push(
        v("going", ["handles most ground", "goes on anything", "ground doesn't matter much"]),
      );
      break;
    case "Good":
      parts.push(
        v("going", ["goes on good ground", "happiest on good ground", "good ground is the thing"]),
      );
      break;
    default:
      parts.push(
        v("going", ["ground preference unknown", "no clue on the ground yet", "ground untested"]),
      );
  }
  if (p.stamina.sd >= 10)
    parts.push(v("stam", ["stamina unproven", "stamina a question", "no proof of stamina yet"]));
  else if (p.stamina.mean >= 65)
    parts.push(v("stam", ["stays well", "gets the trip and more", "stamina no worry"]));
  else if (p.stamina.mean <= 40)
    parts.push(v("stam", ["does not get far", "runs out of petrol", "stamina is the weakness"]));
  if (p.speed.sd < 10) {
    if (p.speed.mean >= 70)
      parts.push(v("speed", ["plenty of toe", "a real turn of foot", "quick"]));
    else if (p.speed.mean <= 40)
      parts.push(v("speed", ["short of pace", "one-paced", "lacks a gear"]));
  }
  return sentence(parts);
}

function headLadView(p: PerceivedAttributes, sex: Sex, v: Pick): string {
  const she = sex === "filly" || sex === "mare";
  const subject = she ? "she" : "he";
  const object = she ? "her" : "him";
  const parts: string[] = [];
  if (p.soundness.sd < 10) {
    if (p.soundness.mean >= 75)
      parts.push(v("sound", ["sound as a bell", "never a day's lameness", "legs like iron"]));
    else if (p.soundness.mean <= 40)
      parts.push(
        v("sound", [
          `${subject} needs minding, legs are a worry`,
          `${subject} needs minding, I check those legs every morning`,
          `${subject} needs minding, the legs won't stand much`,
        ]),
      );
  }
  if (p.temperament.sd < 10) {
    if (p.temperament.mean <= 40)
      parts.push(
        v("temper", [
          "a bit of a character in the box",
          `${subject} has opinions, and shares them`,
          "not the easiest to do",
        ]),
      );
    else if (p.temperament.mean >= 75)
      parts.push(
        v("temper", [`nothing bothers ${object}`, "a lovely quiet horse to do", "bombproof"]),
      );
  }
  if (p.constitution.sd < 10) {
    if (p.constitution.mean >= 70)
      parts.push(v("const", ["takes plenty of racing", "thrives on work", "a tough horse"]));
    else if (p.constitution.mean <= 40)
      parts.push(
        v("const", [
          "takes a while to get over a run",
          "a delicate sort",
          "needs time between races",
        ]),
      );
  }
  if (parts.length === 0) {
    parts.push(
      v("well", [
        `eating up and well in ${she ? "herself" : "himself"}`,
        `doing well, eating everything ${subject}'s given`,
        "a good doer, no trouble",
      ]),
    );
    parts.push(
      v("early", ["too early to say more", "ask me again in a month", "nothing to add yet"]),
    );
  }
  return sentence(parts);
}

function sentence(parts: string[]): string {
  const joined = parts.join("; ");
  return `${joined.charAt(0).toUpperCase()}${joined.slice(1)}.`;
}

/** 1–5 confidence from the average sd of the 1–100 attributes (15 → 1, 3 → 5). */
export function confidenceDots(p: PerceivedAttributes): number {
  const sds = [
    p.speed,
    p.stamina,
    p.acceleration,
    p.cruising,
    p.gate,
    p.balance,
    p.temperament,
    p.courage,
    p.soundness,
    p.constitution,
    p.trainability,
  ].map((e) => e.sd);
  const avg = sds.reduce((a, b) => a + b, 0) / sds.length;
  return Math.max(1, Math.min(5, Math.round(5 - (avg - 2) / 3.25)));
}
