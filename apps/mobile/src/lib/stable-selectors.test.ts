import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Zustand selectors return stable references (CLAUDE.md). A selector that builds a new Set,
 * Map, array or object returns a fresh value on every call, so the component re-renders
 * forever ("Maximum update depth exceeded", 4 Dec 2026 on News). This guard reads every
 * `useXStore((s) => …)` call in the app and fails on one that builds a value; select the
 * stored value and derive in a `useMemo` instead.
 */

const SRC = join(__dirname, "..");
const SELECTOR = /use[A-Z]\w*Store\(\s*\((\w+)\)\s*=>/g;
const BUILDS = [
  /\bnew (Set|Map)\b/,
  /\.(map|filter|flatMap|slice|concat)\(/,
  /\?\?\s*\[\]/,
  /\?\?\s*\{\}/,
  /=>\s*\[/,
  /=>\s*\(\{/,
  /=>\s*\{\s*\w+:/,
];

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (/\.(ts|tsx)$/.test(entry) && !entry.endsWith(".test.ts")) out.push(full);
  }
  return out;
}

/** The selector's body: from the arrow to the bracket that closes the hook call. */
function selectorBody(text: string, start: number): string {
  let depth = 1;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (c === "(") depth++;
    else if (c === ")") {
      depth--;
      if (depth === 0) return text.slice(start, i);
    }
  }
  return text.slice(start);
}

describe("store selectors return stable references", () => {
  it("no selector in apps/mobile/src builds a new Set, Map, array or object", () => {
    const offenders: string[] = [];
    for (const file of walk(SRC)) {
      const text = readFileSync(file, "utf8");
      for (const m of text.matchAll(SELECTOR)) {
        // The body starts after "=>"; the hook's own "(" is already open.
        const body = selectorBody(text, (m.index ?? 0) + m[0].length);
        for (const pattern of BUILDS) {
          if (pattern.test(body)) {
            const line = text.slice(0, m.index).split("\n").length;
            offenders.push(`${relative(SRC, file)}:${line} builds a value (${pattern})`);
            break;
          }
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it("catches the pattern that broke News", () => {
    const bad = `const ids = useWorldStore((s) => new Set((s.world?.player?.following ?? []).map((f) => f.horse_id)));`;
    const m = [...bad.matchAll(SELECTOR)][0];
    const body = selectorBody(bad, (m?.index ?? 0) + (m?.[0].length ?? 0));
    expect(BUILDS.some((p) => p.test(body))).toBe(true);
    const good = `const list = useWorldStore((s) => s.world?.player?.following);`;
    const g = [...good.matchAll(SELECTOR)][0];
    expect(
      BUILDS.some((p) => p.test(selectorBody(good, (g?.index ?? 0) + (g?.[0].length ?? 0)))),
    ).toBe(false);
  });
});
