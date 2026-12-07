import { describe, expect, it } from "vitest";

import { NAMELESS_TITLE, classKeys, classTitle, pathNameFor } from "@/lib/game";
import { INSIGHT_NEEDED, comprehendedTechnique, comprehension, practiceExp, practiceGain, practise, toGrowth, touchMastery } from "@/lib/growth";
import { spellNumbers } from "@/lib/power";

let n = 0;
const id = () => `id-${++n}`;

describe("growing by doing", () => {
  it("builds a new ability from repeating an action", () => {
    const g = practise(toGrowth({}), { name: "Lumberjacking", intent: "", reps: 100 }, id);
    expect(g.masteries).toHaveLength(1);
    expect(g.masteries[0]?.name).toBe("Lumberjacking");
    expect(g.masteries[0]?.percent).toBe(practiceGain(100, false));
    expect(g.masteries[0]?.percent).toBeGreaterThan(0);
  });

  it("gains more when there is intent behind the practice", () => {
    expect(practiceGain(100_000, true)).toBeGreaterThan(practiceGain(100_000, false));
  });

  it("gives EXP slowly", () => {
    expect(practiceExp(1)).toBe(1);
    expect(practiceExp(100_000)).toBeLessThanOrEqual(10);
    expect(practise(toGrowth({}), { name: "Running", intent: "", reps: 10 }, id).exp).toBeGreaterThan(0);
  });

  it("gains mastery each time a weapon or ability is taken up, never past 100%", () => {
    let g = touchMastery(toGrowth({}), "Iron sword", 1, 1, id);
    g = touchMastery(g, "iron sword", 1, 1, id);
    expect(g.masteries).toHaveLength(1);
    expect(g.masteries[0]?.percent).toBe(2);
    expect(g.exp).toBe(2);
    expect(touchMastery(g, "Iron sword", 500, 0, id).masteries[0]?.percent).toBe(100);
  });

  it("lets a cultivator comprehend a space attack only with intent, full mastery and enough insight", () => {
    const cut = { id: "m", name: "Cutting the air", intent: "cut space", percent: 100, reps: 400_000, learned: false };
    expect(comprehension(cut, INSIGHT_NEEDED, true).ok).toBe(true);
    expect(comprehension(cut, INSIGHT_NEEDED - 1, true).ok).toBe(false);
    expect(comprehension({ ...cut, percent: 99 }, 9, true).ok).toBe(false);
    expect(comprehension({ ...cut, intent: "" }, 9, true).ok).toBe(false);
    // Cultivation worlds only.
    expect(comprehension(cut, 9, false).ok).toBe(false);
    expect(comprehendedTechnique(cut, "t").name).toBe("Cut space");
  });
});

describe("Murim classes", () => {
  it("allows several classes and keeps older single-path characters", () => {
    expect(classKeys({ martial_path: "sword", classes: ["fist", "sword", "fist", "nonsense"] })).toEqual(["fist", "sword"]);
    expect(classKeys({ martial_path: "spear", classes: [] })).toEqual(["spear"]);
  });

  it("renames a path by the side the cultivator reaches, keeping every path open", () => {
    const names = (["neutral", "orthodox", "demonic"] as const).map((a) => pathNameFor("sword", a));
    expect(new Set(names).size).toBe(3);
    expect(classTitle({ martial_path: "sword", classes: ["sword", "fist"], alignment: "demonic" })).toBe("Demonic Sword / Asura Fist");
  });

  it("starts a character as a nameless warrior", () => {
    expect(NAMELESS_TITLE).toBe("Nameless Warrior");
  });
});

describe("spell numbers", () => {
  it("follow 5e: attack is proficiency plus the modifier, the save DC is 8 more", () => {
    const stats = [{ key: "strength", label: "Strength", value: 18 }, { key: "wisdom", label: "Wisdom", value: 14 }, { key: "charisma", label: "Charisma", value: 10 }];
    expect(spellNumbers(stats, 2)).toEqual({ stat: "Wisdom", attack: 4, dc: 12 });
  });
});
