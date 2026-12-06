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
