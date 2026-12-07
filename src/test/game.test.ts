import { describe, expect, it } from "vitest";

import {
  MAX_HP_CAP,
  MAX_KI_CAP,
  REALMS,
  STAGES,
  START_HP,
  START_KI,
  abilityMod,
  applyDelta,
  clampMaxHp,
  clampMaxKi,
  parseDice,
  pointBuyTotal,
  rollDice,
  spendKi,
} from "@/lib/game";

const seq = (values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length] ?? 0;
};

describe("Murim rules", () => {
  it("starts characters at 20 HP and 10 Ki", () => {
    expect(START_HP).toBe(20);
    expect(START_KI).toBe(10);
  });

  it("caps maximum HP at 99,999 and maximum Ki at 50,000", () => {
    expect(MAX_HP_CAP).toBe(99_999);
    expect(MAX_KI_CAP).toBe(50_000);
    expect(clampMaxHp(250_000)).toBe(99_999);
    expect(clampMaxKi(80_000)).toBe(50_000);
    expect(clampMaxHp(-5)).toBe(1);
  });

  it("has twelve cultivation realms with four stages each", () => {
    expect(REALMS).toHaveLength(12);
    expect(STAGES).toHaveLength(4);
  });

  it("keeps HP and Ki between 0 and the maximum", () => {
    expect(applyDelta(20, -50, 20)).toBe(0);
    expect(applyDelta(5, 100, 20)).toBe(20);
    expect(applyDelta(10, -3, 20)).toBe(7);
  });

  it("consumes Ki when a technique is used and refuses without enough Ki", () => {
    expect(spendKi(10, 3)).toEqual({ ok: true, ki: 7 });
    expect(spendKi(2, 3)).toEqual({ ok: false, ki: 2 });
  });

  it("uses D&D 5e ability modifiers", () => {
    expect(abilityMod(8)).toBe(-1);
    expect(abilityMod(10)).toBe(0);
    expect(abilityMod(15)).toBe(2);
    expect(abilityMod(20)).toBe(5);
  });

  it("rolls advantage and disadvantage on a d20 and flags natural 20 and 1", () => {
    const adv = rollDice({ count: 1, sides: 20, modifier: 3, mode: "advantage" }, seq([0.2, 0.99]));
    expect(adv.rolls).toEqual([5, 20]);
    expect(adv.total).toBe(23);
    expect(adv.crit).toBe(true);
    const dis = rollDice({ count: 1, sides: 20, modifier: 0, mode: "disadvantage" }, seq([0, 0.5]));
    expect(dis.total).toBe(1);
    expect(dis.fumble).toBe(true);
  });

  it("sums several dice plus the modifier", () => {
    const r = rollDice({ count: 3, sides: 6, modifier: 2 }, seq([0, 0.5, 0.99]));
    expect(r.rolls).toEqual([1, 4, 6]);
    expect(r.total).toBe(13);
  });

  it("parses damage dice", () => {
    expect(parseDice("2d6+3")).toEqual({ count: 2, sides: 6, modifier: 3 });
    expect(parseDice("d20")).toEqual({ count: 1, sides: 20, modifier: 0 });
    expect(parseDice("fire")).toBeNull();
  });

  it("allows 27 points of starting attributes", () => {
    expect(pointBuyTotal([15, 15, 15, 8, 8, 8])).toBe(27);
    expect(pointBuyTotal([15, 15, 15, 9, 8, 8])).toBeGreaterThan(27);
  });
});

import { MAP_COLS, MAP_ROWS, normalizeTiles, paintTile } from "@/lib/world";

describe("Map tiles", () => {
  it("always produces a full grid of known terrain", () => {
    const tiles = normalizeTiles(["##~~", "x?"]);
    expect(tiles).toHaveLength(MAP_COLS * MAP_ROWS);
    expect(tiles.slice(0, 6)).toBe("##~~..");
    expect(tiles.slice(MAP_COLS, MAP_COLS + 2)).toBe("..");
  });

  it("paints one tile and ignores unknown terrain", () => {
    const tiles = normalizeTiles([]);
    expect(paintTile(tiles, MAP_COLS, 1, 1, "#")[MAP_COLS + 1]).toBe("#");
    expect(paintTile(tiles, MAP_COLS, 1, 1, "Z")).toBe(tiles);
  });
});

import { carriedWeight, carryCapacity, checkSpec, combineMode, encumbrance } from "@/lib/game";
import { resizeTiles, secretsFound, toHiddenThings } from "@/lib/world";

describe("Carry weight", () => {
  it("adds each item's weight times its quantity", () => {
    expect(carriedWeight([{ qty: 2, weight: 3 }, { qty: 1, weight: 40 }, { qty: 5 }])).toBe(46);
  });

  it("burdens a character past 5 and 10 times their Strength", () => {
    expect(carryCapacity(10)).toBe(150);
    expect(encumbrance(50, 10).level).toBe("light");
    expect(encumbrance(51, 10)).toMatchObject({ level: "encumbered", penalty: -2, physicalDisadvantage: false });
    expect(encumbrance(101, 10)).toMatchObject({ level: "heavy", penalty: -5, physicalDisadvantage: true });
  });

  it("lowers checks under load and gives disadvantage on physical checks when heavy", () => {
    const heavy = encumbrance(200, 10);
    expect(checkSpec({ score: 14, statKey: "wisdom", proficiency: 2, mode: "normal", load: heavy })).toMatchObject({ modifier: -1, mode: "normal" });
    expect(checkSpec({ score: 14, statKey: "dexterity", proficiency: 0, mode: "normal", load: heavy })).toMatchObject({ modifier: -3, mode: "disadvantage" });
    expect(combineMode("advantage", true)).toBe("normal");
  });
});

describe("Hidden things", () => {
  const secrets = [
    { id: "door", skill: "perception", dc: 15, x: 5, y: 5, radius: 3 },
    { id: "ledger", skill: "investigation", dc: 10, x: 0, y: 0, radius: 0 },
  ];

  it("reveals only on the right skill, a high enough roll and within reach", () => {
    const near = { x: 7, y: 6 };
    expect(secretsFound(secrets, { skill: "perception", total: 15, position: near }).map((s) => s.id)).toEqual(["door"]);
    expect(secretsFound(secrets, { skill: "perception", total: 14, position: near })).toEqual([]);
    expect(secretsFound(secrets, { skill: "perception", total: 30, position: { x: 12, y: 5 } })).toEqual([]);
    expect(secretsFound(secrets, { skill: "perception", total: 30, position: null })).toEqual([]);
    expect(secretsFound(secrets, { skill: "investigation", total: 10, position: null }).map((s) => s.id)).toEqual(["ledger"]);
  });

  it("keeps AI suggestions on the map with a known skill", () => {
    const [s] = toHiddenThings([{ title: "Trap", detail: "", skill: "smell", dc: 99, x: 80, y: -3 }], 24, 16);
    expect(s).toMatchObject({ skill: "perception", dc: 40, x: 23, y: 0 });
  });

  it("keeps the drawn corner when a map grows", () => {
    const grown = resizeTiles("##..", 2, 4, 3);
    expect(grown).toBe("##.." + ".." + ".." + "....");
  });
});

import { keepsGamePublic } from "@/lib/game";

describe("public games on a monthly plan", () => {
  it("stay public while the plan is running", () => {
    expect(keepsGamePublic("active")).toBe(true);
    expect(keepsGamePublic("past_due")).toBe(true);
  });
  it("go private again once the plan is canceled or paused", () => {
    expect(keepsGamePublic("canceled")).toBe(false);
    expect(keepsGamePublic("paused")).toBe(false);
  });
});

import { weightShift } from "@/lib/game";

describe("Body weight and carried weight change Strength and Dexterity", () => {
  it("counts both weights together", () => {
    expect(weightShift(150, 0)).toEqual({ strength: 0, dexterity: 0 });
    expect(weightShift(150, 100)).toEqual({ strength: 1, dexterity: -1 });
    expect(weightShift(250, 0)).toEqual({ strength: 1, dexterity: -1 });
    expect(weightShift(90, 5)).toEqual({ strength: -1, dexterity: 1 });
    expect(weightShift(5000, 0)).toEqual({ strength: 3, dexterity: -3 });
  });

  it("applies on top of the carrying rules, to Strength and Dexterity rolls only", () => {
    const load = encumbrance(60, 10, 200); // encumbered (-2), total 260 lb: +1 Strength, -1 Dexterity
    expect(load).toMatchObject({ level: "encumbered", penalty: -2 });
    expect(checkSpec({ score: 10, statKey: "strength", proficiency: 0, mode: "normal", load }).modifier).toBe(-1);
    expect(checkSpec({ score: 10, statKey: "dexterity", proficiency: 0, mode: "normal", load }).modifier).toBe(-3);
    expect(checkSpec({ score: 10, statKey: "wisdom", proficiency: 0, mode: "normal", load }).modifier).toBe(-2);
  });
});

import { SKILLS, abilityMod as mod5e, abilityStat, passiveScore } from "@/lib/game";

describe("fifth-edition modifiers", () => {
  it("turns a score into (score - 10) / 2, rounded down", () => {
    expect([1, 8, 9, 10, 11, 15, 20, 30].map(mod5e)).toEqual([-5, -1, -1, 0, 0, 2, 5, 10]);
  });
  it("lists the eighteen 5e skills and finds each one's stat by key or by name", () => {
    expect(SKILLS).toHaveLength(18);
    expect(abilityStat([{ key: "wisdom", label: "Wisdom", value: 14 }], "wisdom")?.value).toBe(14);
    expect(abilityStat([{ key: "s5", label: " Wisdom ", value: 16 }], "wisdom")?.value).toBe(16);
    expect(abilityStat([{ key: "power", label: "Power", value: 16 }], "wisdom")).toBeUndefined();
  });
  it("makes a passive score 10 plus the modifier", () => {
    expect(passiveScore(mod5e(14))).toBe(12);
  });
});

import { autoProficiencies, proficiencyLevels, trainedBonus } from "@/lib/game";

describe("proficiency and half proficiency", () => {
  const stats = [
    { key: "strength", label: "Strength", value: 10 },
    { key: "dexterity", label: "Dexterity", value: 16 },
    { key: "wisdom", label: "Wisdom", value: 14 },
  ];
  it("adds the full bonus when proficient and half, rounded down, when half proficient", () => {
    expect([trainedBonus(1, 3), trainedBonus(0.5, 3), trainedBonus(0, 3), trainedBonus(undefined, 3)]).toEqual([3, 1, 0, 0]);
  });
  it("sets levels from the character's own stats", () => {
    const auto = autoProficiencies(stats);
    expect(auto["save:dexterity"]).toBe(1);
    expect(auto["save:wisdom"]).toBe(1);
    expect(auto["save:strength"]).toBeUndefined();
    expect(auto["skill:stealth"]).toBe(1);
    expect(auto["skill:perception"]).toBe(0.5);
    expect(auto["skill:athletics"]).toBeUndefined();
  });
  it("lets a level set by hand win over the automatic one and ignores bad values", () => {
    const levels = proficiencyLevels(stats, { "skill:athletics": 1, "skill:stealth": 0, "save:wisdom": 7 });
    expect(levels["skill:athletics"]).toBe(1);
    expect(levels["skill:stealth"]).toBe(0);
    expect(levels["save:wisdom"]).toBe(1);
  });
});
