import { describe, expect, it } from "vitest";

import { frozenByDeath, toBio, toCondition } from "@/lib/profile";

describe("character condition", () => {
  it("starts with no injuries, no effects and alive", () => {
    expect(toCondition({})).toEqual({ injuries: [], effects: [], dead: false, death_note: "" });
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
});
