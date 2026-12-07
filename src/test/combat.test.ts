import { describe, expect, it } from "vitest";

import { endTurn, turnOrder, turnState } from "@/lib/combat";
import { GAMES } from "@/lib/games";
import { practise, toGrowth, touchMastery } from "@/lib/growth";
import { toNpcSheet, trainNpc } from "@/lib/npc";
import { masterable } from "@/lib/styles";

const f = (id: string, initiative: number, created_at = "2026-01-01") => ({ id, initiative, created_at });
let n = 0;
const id = () => `x-${++n}`;

describe("turns and initiative", () => {
  const list = [f("slow", 4), f("fast", 18), f("mid", 11)];

  it("orders the battle by initiative, highest first, ties by who joined first", () => {
    expect(turnOrder(list).map((x) => x.id)).toEqual(["fast", "mid", "slow"]);
    expect(turnOrder([f("b", 10, "2026-01-02"), f("a", 10, "2026-01-01")]).map((x) => x.id)).toEqual(["a", "b"]);
  });

  it("gives the first turn to the highest initiative and passes it down", () => {
    expect(endTurn(list, null, 1)).toEqual({ turn: "fast", round: 1 });
    expect(endTurn(list, "fast", 1)).toEqual({ turn: "mid", round: 1 });
  });

  it("starts a new round after the last fighter", () => {
    expect(endTurn(list, "slow", 1)).toEqual({ turn: "fast", round: 2 });
  });

  it("says who is acting and who is next", () => {
    const s = turnState(list, "mid");
    expect(s.current?.id).toBe("mid");
    expect(s.next?.id).toBe("slow");
    expect(turnState(list, null).current).toBeUndefined();
  });
});

describe("group training and NPCs", () => {
  it("raises an NPC's ability when it trains, and adds it when new", () => {
    let sheet = trainNpc(toNpcSheet({}), "Sword arts", 100, id);
    expect(sheet.abilities).toHaveLength(1);
    const first = sheet.abilities[0]?.mastery ?? 0;
    expect(first).toBeGreaterThan(0);
    sheet = trainNpc(sheet, "sword arts", 100, id);
    expect(sheet.abilities).toHaveLength(1);
    expect(sheet.abilities[0]?.mastery).toBeGreaterThan(first);
  });

  it("gives nothing to someone who did not train", () => {
    const sitting = toGrowth({});
    const training = practise(toGrowth({}), { name: "Sword arts", intent: "", reps: 100, kind: "style" }, id);
    expect(training.exp).toBeGreaterThan(0);
    expect(sitting.exp).toBe(0);
    expect(sitting.masteries).toHaveLength(0);
  });

  it("reads an NPC sheet safely", () => {
    const s = toNpcSheet({ level: 5, maxHp: 80, hp: 500, stats: { strength: 16 }, abilities: [{ id: "a", name: "Bite", mastery: 250 }, { name: "no id" }] });
    expect(s.hp).toBe(80);
    expect(s.stats["strength"]).toBe(16);
    expect(s.abilities).toHaveLength(1);
    expect(s.abilities[0]?.mastery).toBe(100);
  });
});

describe("mastery of weapons, armor and fighting styles", () => {
  it("remembers what kind of thing is mastered", () => {
    const g = touchMastery(toGrowth({}), "Three-Sword Style", 5, 0, id, "", 0, "style");
    expect(g.masteries[0]?.kind).toBe("style");
    expect(toGrowth(JSON.parse(JSON.stringify(g))).masteries[0]?.kind).toBe("style");
    expect(toGrowth({ masteries: [{ id: "m", name: "Old" }] }).masteries[0]?.kind).toBe("skill");
  });

  it("gives every built-in game its own fighting styles, armor and weapons", () => {
    for (const game of GAMES) {
      for (const kind of ["style", "armor", "weapon"] as const) expect(masterable(game.theme, kind).length).toBeGreaterThan(0);
    }
  });

  it("keeps one game's fighting styles out of the others", () => {
    for (const a of GAMES) {
      for (const b of GAMES) {
        if (a.theme === b.theme) continue;
        const other = new Set(masterable(b.theme, "style"));
        expect(masterable(a.theme, "style").filter((s) => other.has(s))).toEqual([]);
      }
    }
    expect(masterable("custom", "style")).toEqual([]);
  });
});

describe("NPC attitude and fate", () => {
  it("starts neutral, run by the Dungeon Master and standing", async () => {
    const { toNpcSheet: read, felled } = await import("@/lib/npc");
    const s = read({});
    expect(s.attitude).toBe("neutral");
    expect(s.independent).toBe(false);
    expect(felled(s, "killed").state).toBe("dead");
    expect(felled(s, "knocked_out")).toMatchObject({ state: "knocked_out", hp: 0 });
    expect(read({ attitude: "very_hostile", independent: true }).attitude).toBe("very_hostile");
    expect(read({ attitude: "furious" }).attitude).toBe("neutral");
  });
});
