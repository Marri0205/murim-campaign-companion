import { describe, expect, it } from "vitest";

import { GAMES } from "@/lib/games";
import { DEVIL_FRUITS, withDevilFruit } from "@/lib/devil-fruits";
import { encumbrance, weightShift } from "@/lib/game";
import { VEHICLE_SPEED, combatNumbers, pirateTraitsLine, standing, toPirateTraits, transformerPower } from "@/lib/power";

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
    const strong = standing("transformers", { ...base, realm: 1, stage: 1, max_ki: 20_000, level: 5 });
    expect(weak.rank).toBe("Power 100 · Level 1");
    expect(strong.rank).toBe("Power 20,000 · Level 5");
    expect(strong.proficiency).toBeGreaterThan(weak.proficiency);
    expect(weak.proficiency).toBe(2);
  });

  it("a Transformer is also stronger with parts built into its body", () => {
    expect(transformerPower({ max_ki: 400, power: 0 })).toBe(400);
    expect(transformerPower({ max_ki: 400, power: 250 })).toBe(650);
    expect(standing("transformers", { ...base, max_ki: 400, power: 250 }).rank).toBe("Power 650 · Level 1");
  });

  it("One Piece ranks by bounty and Dragon Ball by power level", () => {
    expect(standing("onepiece", base).rank).toBe("Level 1 · No bounty yet");
    expect(standing("onepiece", { ...base, power: 300_000_000, level: 4 }).rank).toBe("Level 4 · Bounty ฿300,000,000 · Super Rookie");
    expect(standing("dragonball", { ...base, power: 9001, level: 3 }).rank).toBe("Power Level 9,001 · Level 3");
    expect(standing("dragonball", { ...base, power: 150_000_000, level: 9 }).proficiency).toBeGreaterThan(standing("dragonball", { ...base, power: 9001, level: 3 }).proficiency);
  });

  it("Haki and a Devil Fruit have to be gained: a One Piece character starts with neither", () => {
    expect(toPirateTraits({})).toEqual({ devilFruit: "", haki: [] });
    expect(pirateTraitsLine(toPirateTraits(null))).toBe("Devil Fruit: none. Haki: not awakened.");
    expect(toPirateTraits({ devil_fruit: "Gomu Gomu no Mi", haki: ["armament", "made-up"] })).toEqual({ devilFruit: "Gomu Gomu no Mi", haki: ["armament"] });
  });

  it("gaining a Devil Fruit adds its moves at once, each with a stamina cost", () => {
    let n = 0;
    const id = () => `id${n++}`;
    const own = [{ id: "a", name: "Sword slash", description: "", kiCost: 1, damage: "1d6" }];
    const gained = withDevilFruit(own, "Mera Mera no Mi", id);
    expect(gained.map((t) => t.name)).toEqual(["Sword slash", "Higan", "Enjomo", "Hiken"]);
    expect(gained.slice(1).every((t) => t.kiCost > 0 && t.fruit === "Mera Mera no Mi")).toBe(true);
    // A new fruit replaces the old fruit's moves; an unlisted fruit leaves them for the Dungeon Master to write.
    expect(withDevilFruit(gained, "Hie Hie no Mi", id).map((t) => t.name)).toEqual(["Sword slash", "Ice Saber", "Partisan", "Ice Age"]);
    expect(withDevilFruit(gained, "Homemade fruit", id)).toEqual(own);
    for (const f of DEVIL_FRUITS) expect(f.moves.every((m) => m[1] > 0)).toBe(true);
  });

  it("weight is judged against the character's own kind: a Transformer is not slowed for weighing tons", () => {
    const cybertronian = [4000, 70000] as const;
    expect(weightShift(40_000, 0)).toEqual({ strength: 3, dexterity: -3 });
    expect(weightShift(40_000, 200, cybertronian)).toEqual({ strength: 0, dexterity: 0 });
    expect(weightShift(110_000, 0, cybertronian)).toEqual({ strength: 1, dexterity: -1 });
    expect(weightShift(2000, 0, cybertronian)).toEqual({ strength: -1, dexterity: 1 });
    // The carrying rules stay, scaled to size: 500 lb burdens a human but not a Transformer.
    expect(encumbrance(500, 10, 150).level).toBe("heavy");
    expect(encumbrance(500, 10, 40_000, cybertronian).level).toBe("light");
  });

  it("AC, hit dice and HP rise from the modifiers in every game, and vehicle mode is faster", () => {
    const low = combatNumbers([{ label: "Speed", value: 10 }, { label: "Endurance", value: 10 }], 1);
    const high = combatNumbers([{ label: "Speed", value: 16 }, { label: "Endurance", value: 14 }], 3);
    expect(low).toMatchObject({ armorClass: 10, hitDice: "1d8", maxHp: 20, speed: 30 });
    expect(high).toMatchObject({ armorClass: 13, initiative: 3, hitDice: "3d8", hitDieBonus: 2, maxHp: 36, speed: 45 });
    expect(combatNumbers([{ label: "Speed", value: 16 }], 3, true).speed).toBe(45 * VEHICLE_SPEED);
    expect(combatNumbers([{ label: "Dexterity", value: 14 }, { label: "Constitution", value: 12 }], 1).armorClass).toBe(12);
  });

  it("D&D 5e uses levels 1 to 20 with the fifth-edition proficiency bonus", () => {
    expect(standing("dnd5e", base).rank).toBe("Level 1 · Local Hero");
    expect(standing("dnd5e", { ...base, power: 5 })).toMatchObject({ rank: "Level 5 · Hero of the Realm", proficiency: 3 });
    expect(standing("dnd5e", { ...base, power: 99 })).toMatchObject({ rank: "Level 20 · Master of the World", proficiency: 6 });
  });
});
