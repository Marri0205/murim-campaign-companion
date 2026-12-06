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

import { soloPassActive } from "@/lib/solo";

describe("the solo pass", () => {
  const now = new Date("2026-12-06T12:00:00Z");
  it("is needed to play: no pass, no solo play", () => {
    expect(soloPassActive(null, now)).toBe(false);
  });
  it("lets its holder play while the monthly pass is running", () => {
    expect(soloPassActive({ status: "active", current_period_end: "2027-01-06T12:00:00Z" }, now)).toBe(true);
    expect(soloPassActive({ status: "past_due", current_period_end: "2026-12-01T12:00:00Z" }, now)).toBe(true);
  });
  it("keeps working after cancelling until the paid month ends, then stops", () => {
    expect(soloPassActive({ status: "canceled", current_period_end: "2026-12-20T12:00:00Z" }, now)).toBe(true);
    expect(soloPassActive({ status: "canceled", current_period_end: "2026-12-01T12:00:00Z" }, now)).toBe(false);
    expect(soloPassActive({ status: "canceled", current_period_end: null }, now)).toBe(false);
  });
  it("stops while the pass is paused", () => {
    expect(soloPassActive({ status: "paused", current_period_end: "2027-01-06T12:00:00Z" }, now)).toBe(false);
  });
});

import { soloAllowed } from "@/lib/solo";

describe("free solo play", () => {
  it("is not given by being an admin: without a pass or the owner's say-so, nobody plays", () => {
    expect(soloAllowed({ owner: false, granted: false, pass: null })).toBe(false);
  });
  it("is given by a solo code or the owner's personal approval", () => {
    expect(soloAllowed({ owner: false, granted: true, pass: null })).toBe(true);
  });
  it("is always open to the owner and to anyone with a running pass", () => {
    expect(soloAllowed({ owner: true, granted: false, pass: null })).toBe(true);
    expect(soloAllowed({ owner: false, granted: false, pass: { status: "active", current_period_end: null } })).toBe(true);
  });
});
