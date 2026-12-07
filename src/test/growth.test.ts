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
    const cut = { id: "m", kind: "skill" as const, name: "Cutting the air", intent: "cut space", percent: 100, reps: 400_000, learned: false };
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

describe("levelling up", () => {
  it("slows mastery at every 25% reached", async () => {
    const { masteryAfter } = await import("@/lib/growth");
    expect(masteryAfter(0, 10)).toBe(10);
    expect(masteryAfter(25, 10)).toBe(30);
    expect(masteryAfter(50, 10)).toBe(52.5);
    expect(masteryAfter(75, 8)).toBe(76);
    expect(masteryAfter(20, 15)).toBe(30);
    expect(masteryAfter(99, 1000)).toBe(100);
  });

  it("asks for significantly more EXP at each level", async () => {
    const { expToNextLevel, levelPlan } = await import("@/lib/leveling");
    expect(expToNextLevel(1)).toBe(100);
    expect(expToNextLevel(2)).toBe(150);
    expect(expToNextLevel(10)).toBeGreaterThan(expToNextLevel(9) * 1.4);
    const base = { realm: 1, stage: 1, power: 1, hp: 20, max_hp: 20, ki: 10, max_ki: 10 };
    expect(levelPlan("onepiece", { ...base, growth: { exp: 99 } }).patch).toBeNull();
    const up = levelPlan("onepiece", { ...base, growth: { exp: 120 } }, 1).patch;
    expect(up?.level).toBe(2);
    expect(up?.growth.exp).toBe(20);
    expect(up?.max_hp).toBe(26);
    expect(up?.realm).toBeUndefined();
    expect(levelPlan("dnd5e", { ...base, power: 20, growth: { exp: 1e9 } }).next).toBeNull();
    expect(levelPlan("dnd5e", { ...base, power: 3, growth: { exp: 1e6 } }).patch?.power).toBe(4);
  });

  it("cultivates in Murim only: 12 realms of Early, Middle, Late and Peak, each stage harder", async () => {
    const { cultivationCost, levelPlan } = await import("@/lib/leveling");
    let last = 0;
    let steps = 0;
    for (let realm = 1; realm <= 12; realm++)
      for (let stage = 1; stage <= 4; stage++) {
        const cost = cultivationCost(realm, stage);
        expect(cost).toBeGreaterThan(last);
        last = cost;
        steps++;
      }
    expect(steps).toBe(48);
    expect(cultivationCost(2, 1)).toBe(cultivationCost(1, 1) * 3);
    const base = { power: 0, hp: 20, max_hp: 20, ki: 10, max_ki: 10, growth: { exp: 1e9 } };
    expect(levelPlan("murim", { ...base, realm: 1, stage: 1 }).patch).toMatchObject({ realm: 1, stage: 2 });
    expect(levelPlan("murim", { ...base, realm: 1, stage: 4 }).patch).toMatchObject({ realm: 2, stage: 1 });
    expect(levelPlan("murim", { ...base, realm: 12, stage: 4 }).next).toBeNull();
    expect(levelPlan(null, { ...base, realm: 1, stage: 1, growth: { exp: 99 } }).ready).toBe(false);
  });

  it("lets the Dungeon Master set the exact amount the next step needs, in every game", async () => {
    const { levelPlan } = await import("@/lib/leveling");
    const base = { realm: 1, stage: 1, power: 1, hp: 20, max_hp: 20, ki: 10, max_ki: 10, level: 1, growth: { exp: 60 } };
    for (const game of ["murim", "onepiece", "dnd5e", "custom"]) {
      expect(levelPlan(game, base).ready).toBe(false);
      const set = levelPlan(game, { ...base, next_cost: 50 });
      expect(set).toMatchObject({ cost: 50, custom: true, ready: true });
      expect(set.patch?.growth.exp).toBe(10);
      expect(set.patch?.next_cost).toBeNull();
    }
    expect(levelPlan("dragonball", { ...base, power: 40, next_cost: 30 }).patch?.level).toBe(2);
    expect(levelPlan("transformers", { ...base, max_ki: 100, power: 0, next_cost: 5000 }).ready).toBe(false);
  });

  it("raises a Dragon Ball power level with each fight, training and exploring, without levelling by itself", async () => {
    const { afterFight, fightPowerGain, levelPlan, powerLevelNeeded } = await import("@/lib/leveling");
    const base = { realm: 1, stage: 1, power: 0, hp: 20, max_hp: 20, ki: 10, max_ki: 10, level: 1, growth: { exp: 0 } };
    expect(fightPowerGain(0)).toBe(10);
    expect(fightPowerGain(9000)).toBe(900);
    expect(afterFight("dragonball", base)).toMatchObject({ power: 10 });
    expect(powerLevelNeeded(2)).toBe(powerLevelNeeded(1) * 10);
    // Enough for level 2, but the fight only adds: the step is taken by hand.
    expect(afterFight("dragonball", { ...base, power: 95 })).toMatchObject({ power: 105 });
    // Training and exploring count toward the power level.
    expect(levelPlan("dragonball", { ...base, power: 95, growth: { exp: 5 } })).toMatchObject({ unit: "Power Level", have: 100, cost: 100, ready: true, spends: false });
    expect(levelPlan("dragonball", { ...base, power: 99 })).toMatchObject({ have: 99, ready: false });
  });

  it("only gives EXP for a fight in every other game: the level waits for the player or the Dungeon Master", async () => {
    const { afterFight } = await import("@/lib/leveling");
    const base = { realm: 1, stage: 1, power: 0, hp: 20, max_hp: 20, ki: 10, max_ki: 10, level: 1, growth: { exp: 98 } };
    for (const game of ["murim", "onepiece", "transformers", "dnd5e", "custom"]) {
      expect(afterFight(game, base)).toEqual({ growth: expect.objectContaining({ exp: 100 }) });
    }
  });

  it("gives more for a harder fight, in each game's own measure, and notes what was gained", async () => {
    const { FIGHT_DIFFICULTIES, afterFight, fightGain, gainUnit } = await import("@/lib/leveling");
    const base = { realm: 1, stage: 1, power: 1000, hp: 20, max_hp: 20, ki: 10, max_ki: 10, level: 1, growth: { exp: 0 } };
    for (const game of ["murim", "onepiece", "dragonball", "transformers", "dnd5e", "custom"]) {
      const gains = FIGHT_DIFFICULTIES.map((d) => fightGain(game, base, d.key));
      expect([...gains].sort((a, b) => a - b)).toEqual(gains);
      expect(new Set(gains).size).toBe(gains.length);
    }
    // Only Dragon Ball has a power level and only a Transformer has power.
    expect(["murim", "onepiece", "dragonball", "transformers", "dnd5e", "custom"].map(gainUnit)).toEqual(["EXP", "EXP", "Power Level", "Power", "EXP", "EXP"]);
    const hard = afterFight("dragonball", base, "hard", "2026-12-07T00:00:00Z");
    expect(hard.power).toBe(1200);
    expect(hard.growth).toMatchObject({ exp: 0, fights: 1, log: [{ what: "Hard fight", amount: 200, unit: "Power Level" }] });
    expect(afterFight("murim", base, "deadly").growth).toMatchObject({ exp: 10, fights: 1, log: [{ what: "Deadly fight", amount: 10, unit: "EXP" }] });
  });

  it("uses the amounts that were set instead of the usual ones, and the Dungeon Master's own amount for one fight", async () => {
    const { afterFight, fightGain } = await import("@/lib/leveling");
    const { toRewards } = await import("@/lib/rewards");
    const base = { realm: 1, stage: 1, power: 1000, hp: 20, max_hp: 20, ki: 10, max_ki: 10, level: 1, growth: { exp: 0 } };
    const rewards = toRewards({ fights: { hard: 40, easy: "x" }, actions: { explore: 7 }, deeds: [{ label: "Saved a village", amount: 50 }, { label: "", amount: 1 }] });
    expect(rewards.fights).toMatchObject({ hard: 40, easy: null });
    expect(rewards.actions).toEqual({ practice: 1, explore: 7, technique: 1, equip: 1 });
    expect(rewards.deeds).toEqual([{ label: "Saved a village", amount: 50 }]);
    expect(toRewards(null).deeds.length).toBe(4);
    // An empty box keeps the usual amount; a typed 0 means the fight gives nothing.
    expect(toRewards({ fights: { easy: null, even: "", hard: 0 } }).fights).toMatchObject({ easy: null, even: null, hard: 0 });
    expect(fightGain("murim", base, "hard", rewards)).toBe(40);
    expect(fightGain("murim", base, "easy", rewards)).toBe(1);
    expect(fightGain("dragonball", base, "hard", rewards)).toBe(40);
    expect(fightGain("dragonball", base, "even", rewards)).toBe(100);
    expect(afterFight("onepiece", base, "hard", "", { rewards }).growth.exp).toBe(40);
    expect(afterFight("onepiece", base, "hard", "", { amount: 300 }).growth).toMatchObject({ exp: 300, log: [{ amount: 300 }] });
    expect(afterFight("dragonball", base, "easy", "", { amount: 5000 }).power).toBe(6000);
  });

  it("gives a little for every training session, by the amount set for it, and caps what the AI may give", async () => {
    const { practise, toGrowth } = await import("@/lib/growth");
    const { rewardCap } = await import("@/lib/leveling");
    const { toRewards } = await import("@/lib/rewards");
    const id = () => "m1";
    const usual = practise(toGrowth({}), { name: "Sword drills", intent: "", reps: 100 }, id).exp;
    expect(usual).toBeGreaterThan(0);
    expect(practise(toGrowth({}), { name: "Sword drills", intent: "", reps: 100 }, id, 4).exp).toBe(usual * 4);
    // Set to nothing, training still builds mastery but gives no experience.
    const none = practise(toGrowth({}), { name: "Sword drills", intent: "", reps: 100 }, id, 0);
    expect(none.exp).toBe(0);
    expect(none.masteries[0]?.percent).toBeGreaterThan(0);
    const base = { power: 0, growth: {} };
    expect(rewardCap("murim", base, toRewards(null))).toBe(25);
    expect(rewardCap("murim", base, toRewards({ fights: { legendary: 500 } }))).toBe(500);
    // Standards set at the start are remembered as locked.
    expect(toGrowth({ rewardsLocked: true }).rewardsLocked).toBe(true);
    expect(toGrowth({}).rewardsLocked).toBe(false);
  });

  it("reads the gain the AI Dungeon Master decided, hides it from the text and caps it at the standards", async () => {
    const { takeGain } = await import("@/lib/solo");
    expect(takeGain("You win.\n[[GAIN: 5 | Won the duel]]", 25)).toEqual({ text: "You win.", gain: { amount: 5, what: "Won the duel" } });
    expect(takeGain("You win. [[GAIN: 900000 | Everything]]", 25).gain).toEqual({ amount: 25, what: "Everything" });
    expect(takeGain("Nothing happens.", 25)).toEqual({ text: "Nothing happens.", gain: null });
    expect(takeGain("Odd [[GAIN: lots]] line", 25)).toEqual({ text: "Odd  line", gain: null });
  });

  it("counts other deeds toward the next level in every game", async () => {
    const { afterDeed, levelPlan } = await import("@/lib/leveling");
    const base = { realm: 1, stage: 1, power: 90, hp: 20, max_hp: 20, ki: 10, max_ki: 10, level: 1, growth: { exp: 0 } };
    const quest = afterDeed("dragonball", base, "Finished a quest", 10);
    expect(quest.growth).toMatchObject({ exp: 10, log: [{ what: "Finished a quest", amount: 10, unit: "Power Level" }] });
    expect(levelPlan("dragonball", { ...base, ...quest })).toMatchObject({ have: 100, ready: true });
    expect(levelPlan("onepiece", { ...base, ...afterDeed("onepiece", { growth: { exp: 95 } }, "Made a discovery", 5) })).toMatchObject({ unit: "EXP", have: 100, ready: true });
    expect(afterDeed("murim", base, "x", -5).growth.exp).toBe(1);
  });

  it("spends EXP on a level-up but never takes power level, Energon or parts away", async () => {
    const { levelPlan } = await import("@/lib/leveling");
    const base = { realm: 1, stage: 1, power: 0, hp: 20, max_hp: 20, ki: 10, max_ki: 10, level: 1, growth: { exp: 120 } };
    expect(levelPlan("onepiece", base).patch).toMatchObject({ level: 2, growth: { exp: 20 } });
    expect(levelPlan("murim", base).patch).toMatchObject({ stage: 2, growth: { exp: 20 } });
    const fighter = levelPlan("dragonball", { ...base, power: 400 }).patch;
    expect(fighter).toMatchObject({ level: 2, growth: { exp: 120 } });
    expect(fighter?.power).toBeUndefined();
    const bot = levelPlan("transformers", { ...base, ki: 300, max_ki: 300, power: 250 });
    expect(bot).toMatchObject({ unit: "Power", have: 670, cost: 500, ready: true });
    expect(bot.patch).toMatchObject({ level: 2, growth: { exp: 120 } });
    expect(bot.patch?.power).toBeUndefined();
    expect(bot.patch?.max_ki).toBeUndefined();
    expect(bot.patch?.ki).toBeUndefined();
    // The Dungeon Master's own amount decides when the step can be taken.
    expect(levelPlan("onepiece", { ...base, next_cost: 500 }).ready).toBe(false);
  });
});
