import { generateWorld } from "@stable/sim";
import { describe, expect, it } from "vitest";
import { personRoleWords, STAFF_ROLE_LABEL, signOff } from "./people";

describe("people words", () => {
  const world = generateWorld("42");
  it("names every role", () => {
    const seen = new Set<string>();
    for (const p of world.people) {
      const words = personRoleWords(p);
      expect(words.length).toBeGreaterThan(2);
      seen.add(words);
      expect(signOff(p)).toBe(`${p.first_name} ${p.last_name}, ${words}`);
    }
    expect(seen.has("owner")).toBe(true);
    expect(seen.has("head lad")).toBe(true);
    expect(Object.keys(STAFF_ROLE_LABEL)).toHaveLength(9);
  });
});
