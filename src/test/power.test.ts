import { describe, expect, it } from "vitest";

import { GAMES } from "@/lib/games";
import { pirateTraitsLine, standing, startingEnergy, toPirateTraits, transformerPower } from "@/lib/power";

const base = { realm: 3, stage: 2, power: 0, max_ki: 10 };
const STAGE = /Early|Middle|Late|Peak|Stage/;

describe("Each game keeps its own power system", () => {
  it("only Murim has Early, Middle, Late and Peak stages", () => {
    expect(standing("murim", base).rank).toMatch(/Middle Stage/);
    for (const g of GAMES.filter((x) => x.theme !== "murim")) expect(standing(g.theme, base).rank).not.toMatch(STAGE);
    expect(standing("custom", base, ["Rookie", "Captain", "Legend"]).rank).toBe("Legend");
  });

  it("a Transformer has no realm: it is stronger the more Energon it holds", () => {
    const weak = standing("transformers", { ...base, realm: 12, stage: 4, max_ki: 100 });
    const strong = standing("transformers", { ...base, realm: 1, stage: 1, max_ki: 20_000 });
    expect(weak.rank).toBe("Power 100");
    expect(strong.rank).toBe("Power 20,000");
    expect(strong.proficiency).toBeGreaterThan(weak.proficiency);
  });

  it("a Transformer is also stronger with parts built into its body", () => {
    expect(transformerPower({ max_ki: 400, power: 0 })).toBe(400);
    expect(transformerPower({ max_ki: 400, power: 250 })).toBe(650);
    expect(standing("transformers", { ...base, max_ki: 400, power: 250 }).proficiency).toBeGreaterThan(standing("transformers", { ...base, max_ki: 400 }).proficiency);
  });

  it("One Piece ranks by bounty and Dragon Ball by power level", () => {
    expect(standing("onepiece", base).rank).toBe("No bounty yet");
    expect(standing("onepiece", { ...base, power: 300_000_000 }).rank).toBe("Bounty ฿300,000,000 · Super Rookie");
    expect(standing("dragonball", { ...base, power: 9001 }).rank).toBe("Power Level 9,001");
    expect(standing("dragonball", { ...base, power: 150_000_000 }).proficiency).toBeGreaterThan(standing("dragonball", { ...base, power: 9001 }).proficiency);
  });

  it("Haki and a Devil Fruit have to be gained: a One Piece character starts with neither", () => {
    expect(startingEnergy("onepiece")).toBe(0);
    expect(startingEnergy("dragonball")).toBe(10);
    expect(toPirateTraits({})).toEqual({ devilFruit: "", haki: [] });
    expect(pirateTraitsLine(toPirateTraits(null))).toBe("Devil Fruit: none. Haki: not awakened.");
    expect(toPirateTraits({ devil_fruit: "Gomu Gomu no Mi", haki: ["armament", "made-up"] })).toEqual({ devilFruit: "Gomu Gomu no Mi", haki: ["armament"] });
  });

  it("D&D 5e uses levels 1 to 20 with the fifth-edition proficiency bonus", () => {
    expect(standing("dnd5e", base).rank).toBe("Level 1 · Local Hero");
    expect(standing("dnd5e", { ...base, power: 5 })).toMatchObject({ rank: "Level 5 · Hero of the Realm", proficiency: 3 });
    expect(standing("dnd5e", { ...base, power: 99 })).toMatchObject({ rank: "Level 20 · Master of the World", proficiency: 6 });
  });
});
