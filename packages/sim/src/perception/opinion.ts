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

export function staffOpinion(p: PerceivedAttributes, sex: Sex): StaffOpinion {
  return { assistant: assistantView(p), headLad: headLadView(p, sex) };
}

function assistantView(p: PerceivedAttributes): string {
  const parts: string[] = [];
  switch (horseTypeCode(p)) {
    case "SP":
      parts.push("looks a sprinter");
      break;
    case "SM":
      parts.push("looks a sprinter-miler");
      break;
    case "M":
      parts.push("looks a miler");
      break;
    case "MD":
      parts.push("should want middle distances");
      break;
    case "ST":
      parts.push("looks a stayer");
      break;
    case "AW":
      parts.push("looks an all-weather horse");
      break;
    default:
      parts.push("hard to say what trip suits yet");
  }
  switch (describeGoing(p)) {
    case "Good or faster":
      parts.push("probably best on fast ground");
      break;
    case "Soft or slower":
      parts.push("wants some cut in the ground");
      break;
    case "Any":
      parts.push("handles most ground");
      break;
    case "Good":
      parts.push("goes on good ground");
      break;
    default:
      parts.push("ground preference unknown");
  }
  if (p.stamina.sd >= 10) parts.push("stamina unproven");
  else if (p.stamina.mean >= 65) parts.push("stays well");
  else if (p.stamina.mean <= 40) parts.push("does not get far");
  if (p.speed.sd < 10) {
    if (p.speed.mean >= 70) parts.push("plenty of toe");
    else if (p.speed.mean <= 40) parts.push("short of pace");
  }
  return sentence(parts);
}

function headLadView(p: PerceivedAttributes, sex: Sex): string {
  const she = sex === "filly" || sex === "mare";
  const subject = she ? "she" : "he";
  const object = she ? "her" : "him";
  const parts: string[] = [];
  if (p.soundness.sd < 10) {
    if (p.soundness.mean >= 75) parts.push("sound as a bell");
    else if (p.soundness.mean <= 40) parts.push(`${subject} needs minding, legs are a worry`);
  }
  if (p.temperament.sd < 10) {
    if (p.temperament.mean <= 40) parts.push(`a bit of a character in the box`);
    else if (p.temperament.mean >= 75) parts.push(`nothing bothers ${object}`);
  }
  if (p.constitution.sd < 10) {
    if (p.constitution.mean >= 70) parts.push("takes plenty of racing");
    else if (p.constitution.mean <= 40) parts.push("takes a while to get over a run");
  }
  if (parts.length === 0) {
    parts.push(`eating up and well in ${she ? "herself" : "himself"}`);
    parts.push("too early to say more");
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
