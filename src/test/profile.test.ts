import { describe, expect, it } from "vitest";

import { deathSave, deathSaveState, frozenByDeath, toBio, toCondition } from "@/lib/profile";
import { raceTraits } from "@/lib/race-traits";
import { RACES } from "@/lib/races";

describe("character condition", () => {
  it("starts with no injuries, no effects and alive", () => {
    expect(toCondition({})).toEqual({ injuries: [], effects: [], dead: false, death_note: "", saves: { successes: 0, failures: 0 }, tempAc: 0 });
    expect(toBio(null).titles).toEqual([]);
  });

  it("freezes a dead character for its player but not for the Dungeon Master", () => {
    expect(frozenByDeath({ dead: true }, false)).toBe(true);
    expect(frozenByDeath({ dead: true }, true)).toBe(false);
    expect(frozenByDeath({ dead: false }, false)).toBe(false);
    // Only a real "dead" mark counts, not any truthy text.
    expect(frozenByDeath({ dead: "yes" }, false)).toBe(false);
  });

  it("drops malformed entries and unknown effect kinds", () => {
    const c = toCondition({ injuries: [{ id: "a", name: "Lost left eye" }, { name: "no id" }, 3], effects: [{ id: "b", name: "Poisoned", kind: "curse" }, { id: "c", name: "Blessed", kind: "buff" }] });
    expect(c.injuries).toEqual([{ id: "a", name: "Lost left eye", note: "" }]);
    expect(c.effects.map((e) => e.kind)).toEqual(["status", "buff"]);
  });

  it("rolls death saves as in fifth edition", () => {
    const none = { successes: 0, failures: 0 };
    expect(deathSave(none, 10)).toEqual({ saves: { successes: 1, failures: 0 }, outcome: "success" });
    expect(deathSave(none, 9)).toEqual({ saves: { successes: 0, failures: 1 }, outcome: "failure" });
    expect(deathSave(none, 1)).toEqual({ saves: { successes: 0, failures: 2 }, outcome: "two-failures" });
    expect(deathSave({ successes: 2, failures: 2 }, 20)).toEqual({ saves: none, outcome: "back-up" });
    expect(deathSaveState({ successes: 3, failures: 2 })).toBe("stable");
    expect(deathSaveState({ successes: 2, failures: 3 })).toBe("failed");
    expect(deathSaveState({ successes: 2, failures: 2 })).toBe("rolling");
    // Three failures do not kill by themselves: the Dungeon Master decides.
    expect(toCondition({ saves: { failures: 3 } }).dead).toBe(false);
  });

  it("lists traits for every race of every built-in game", () => {
    for (const [theme, races] of Object.entries(RACES)) {
      for (const race of races) expect(raceTraits(theme, race.name).length, `${theme}: ${race.name}`).toBeGreaterThan(0);
    }
    expect(raceTraits("onepiece", "Made-up race")).toEqual([]);
  });
});
