import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The app renders perceived attributes only (CLAUDE.md, DESIGN.md §5). This
 * guard fails the build if any source file under apps/mobile/src mentions
 * the true-attribute field, under either its schema name or the §16 column.
 */

const FORBIDDEN = [/\btrue_attributes\b/, /\btrue_attrs\b/];
const SRC = join(__dirname, "..");

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (/\.(ts|tsx)$/.test(entry) && !entry.endsWith(".test.ts")) out.push(full);
  }
  return out;
}

describe("no true attributes in the app", () => {
  it("no source file under apps/mobile/src references true attributes", () => {
    const offenders: string[] = [];
    for (const file of walk(SRC)) {
      const text = readFileSync(file, "utf8");
      for (const pattern of FORBIDDEN) {
        if (pattern.test(text)) offenders.push(`${relative(SRC, file)} matches ${pattern}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("the guard itself scans a meaningful number of files", () => {
    expect(walk(SRC).length).toBeGreaterThan(10);
  });
});
