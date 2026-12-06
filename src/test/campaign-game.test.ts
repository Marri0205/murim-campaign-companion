import { describe, expect, it } from "vitest";

import { campaignGameChoices, fitsCampaign, gameOf } from "@/lib/games";

const row = (id: string, name: string, theme: string, extra: Partial<{ is_builtin: boolean; is_public: boolean; owner_id: string }> = {}) => ({
  id,
  name,
  theme,
  is_builtin: false,
  is_public: false,
  owner_id: "someone",
  ...extra,
});
const systems = [
  row("db", "Dragon Ball", "dragonball", { is_builtin: true }),
  row("tf", "Transformers", "transformers", { is_builtin: true }),
  row("mine", "My Verse", "custom", { owner_id: "me" }),
  row("theirs", "Private Verse", "custom"),
  row("open", "Open Verse", "custom", { is_public: true }),
];

describe("A campaign belongs to one game", () => {
  it("a Murim character cannot be placed in a Dragon Ball campaign", () => {
    expect(fitsCampaign({ system_id: null }, { system_id: "db" })).toBe(false);
  });

  it("a character fits a campaign of its own game, built-in or custom", () => {
    expect(fitsCampaign({ system_id: null }, { system_id: null })).toBe(true);
    expect(fitsCampaign({ system_id: "db" }, { system_id: "db" })).toBe(true);
    expect(fitsCampaign({ system_id: "mine" }, { system_id: "mine" })).toBe(true);
    expect(fitsCampaign({ system_id: "db" }, { system_id: "tf" })).toBe(false);
    expect(fitsCampaign({ system_id: "db" }, { system_id: null })).toBe(false);
  });

  it("a Dungeon Master picks from the built-in games, their own games and public ones", () => {
    expect(campaignGameChoices(systems, "me").map((c) => c.value)).toEqual(["", "db", "tf", "mine", "open"]);
  });

  it("a campaign with no game set is Murim", () => {
    expect(gameOf(null, systems).label).toBe("Murim");
    expect(gameOf("db", systems)).toMatchObject({ label: "Dragon Ball", theme: "dragonball" });
  });
});
