import { describe, expect, it } from "vitest";

import { SOLO_DAILY_TURNS, soloTurnsLeft, toSoloMessages } from "@/lib/solo";

describe("Solo play", () => {
  it("allows 60 turns a day and never goes below zero", () => {
    expect(SOLO_DAILY_TURNS).toBe(60);
    expect(soloTurnsLeft(0)).toBe(60);
    expect(soloTurnsLeft(59)).toBe(1);
    expect(soloTurnsLeft(60)).toBe(0);
    expect(soloTurnsLeft(75)).toBe(0);
  });

  it("reads a saved conversation and drops anything malformed", () => {
    expect(toSoloMessages([{ role: "player", text: "I draw my sword" }, { role: "dm", text: "Steel rings." }, { text: "" }, 4, null])).toEqual([
      { role: "player", text: "I draw my sword" },
      { role: "dm", text: "Steel rings." },
    ]);
    expect(toSoloMessages("nope")).toEqual([]);
  });
});
