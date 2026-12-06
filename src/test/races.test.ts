import { describe, expect, it } from "vitest";

import { GAMES } from "@/lib/games";
import { POINT_BUY_BUDGET, pointBuyTotal } from "@/lib/game";
import { RACES, raceIsOpen, findRace, formatHeight, randomBuild, randomPointBuy, typicalBuild } from "@/lib/races";

const seeded = (seed: number) => () => {
  seed = (seed * 9301 + 49297) % 233280;
  return seed / 233280;
};

describe("Races", () => {
  it("every built-in game has its own races", () => {
    for (const g of GAMES) expect(RACES[g.theme]?.length ?? 0).toBeGreaterThan(4);
  });

  it("a random character gets a race from its game, sized inside that race's range", () => {
    for (const g of GAMES) {
      const rng = seeded(g.theme.length);
      for (let i = 0; i < 50; i++) {
        const b = randomBuild(g.theme, rng);
        const race = findRace(g.theme, b.race);
        expect(race).toBeDefined();
        if (!race) continue;
        expect(b.height).toBeGreaterThanOrEqual(race.height[0]);
        expect(b.height).toBeLessThanOrEqual(race.height[1]);
        expect(b.weight).toBeGreaterThanOrEqual(race.weight[0]);
        expect(b.weight).toBeLessThanOrEqual(race.weight[1]);
      }
    }
  });

  it("only Murim and custom games accept a race typed by the player", () => {
    expect(raceIsOpen("murim")).toBe(true);
    expect(raceIsOpen("custom")).toBe(true);
    for (const theme of ["onepiece", "dragonball", "transformers", "dnd5e"]) expect(raceIsOpen(theme)).toBe(false);
  });

  it("a game without a race list still rolls a height and weight", () => {
    const b = randomBuild("custom", seeded(3));
    expect(b.race).toBe("");
    expect(b.height).toBeGreaterThanOrEqual(60);
  });

  it("random attributes obey the 27-point buy", () => {
    for (let s = 1; s < 30; s++) {
      const scores = Object.values(randomPointBuy(seeded(s)));
      expect(pointBuyTotal(scores)).toBeLessThanOrEqual(POINT_BUY_BUDGET);
      expect(Math.min(...scores)).toBeGreaterThanOrEqual(8);
      expect(Math.max(...scores)).toBeLessThanOrEqual(15);
    }
  });

  it("shows height in feet and inches", () => {
    expect(formatHeight(68)).toBe("5 ft 8 in");
    expect(typicalBuild({ name: "x", height: [60, 76], weight: [100, 200] })).toEqual({ height: 68, weight: 150 });
  });
});
