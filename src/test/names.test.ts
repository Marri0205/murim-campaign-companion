import { describe, expect, it } from "vitest";

import { GAMES } from "@/lib/games";
import { randomName } from "@/lib/names";

const seeded = (seed: number) => () => {
  seed = (seed * 9301 + 49297) % 233280;
  return seed / 233280;
};
const sample = (theme: string) => {
  const rng = seeded(7);
  return new Set(Array.from({ length: 200 }, () => randomName(theme, rng)));
};

describe("Generated names", () => {
  it("every built-in game generates names in its own style", () => {
    const sets = GAMES.map((g) => sample(g.theme));
    for (const [i, a] of sets.entries()) {
      expect(a.size).toBeGreaterThan(10);
      for (const [j, b] of sets.entries()) {
        if (i !== j) expect([...a].filter((n) => b.has(n))).toEqual([]);
      }
    }
  });

  it("a custom game gets an ordinary name, not one from a built-in game", () => {
    const custom = sample("custom");
    expect(custom.size).toBeGreaterThan(10);
    for (const g of GAMES) expect([...custom].filter((n) => sample(g.theme).has(n))).toEqual([]);
  });

  it("names fit the 60-character name field", () => {
    for (const theme of [...GAMES.map((g) => g.theme), "custom"]) for (const n of sample(theme)) expect(n.length).toBeLessThanOrEqual(60);
  });
});
