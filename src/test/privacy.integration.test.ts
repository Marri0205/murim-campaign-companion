import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Run against two disposable authenticated accounts; never store their tokens here.
const sessionA = process.env["PRIVACY_SESSION_A"];
const sessionB = process.env["PRIVACY_SESSION_B"];
const suite = sessionA && sessionB ? describe : describe.skip;

function account(path: string | undefined) {
  if (!path) throw new Error("A disposable test session is required");
  const session = JSON.parse(readFileSync(path, "utf8")) as { access_token: string; user_id: string };
  const client = createClient(import.meta.env['VITE_SUPABASE_URL'], import.meta.env['VITE_SUPABASE_PUBLISHABLE_KEY'], {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: `privacy-test-${session.user_id}` },
    global: { headers: { Authorization: `Bearer ${session.access_token}` } },
  });
  return { client, id: session.user_id };
}

suite("Live campaign privacy", () => {
  let owner: ReturnType<typeof account>;
  let player: ReturnType<typeof account>;
  let systemId = "";
  let campaignId = "";
  let inviteCode = "";
  let characterId = "";

  beforeAll(async () => {
    owner = account(sessionA);
    player = account(sessionB);
    const system = await owner.client.from("game_systems").insert({ owner_id: owner.id, name: "Privacy test rules", stats: [{ key: "power", label: "Power" }], tiers: ["First"] }).select("id").single();
    expect(system.error).toBeNull();
    if (!system.data) throw new Error("Test rule set was not created");
    systemId = system.data.id;
    const campaign = await owner.client.from("campaigns").insert({ dm_id: owner.id, name: "Privacy test campaign", system_id: systemId }).select("id, invite_code").single();
    expect(campaign.error).toBeNull();
    if (!campaign.data) throw new Error("Test campaign was not created");
    campaignId = campaign.data.id;
    inviteCode = campaign.data.invite_code;
  });

  afterAll(async () => {
    if (characterId) expect((await player.client.from("characters").delete().eq("id", characterId)).error).toBeNull();
    if (campaignId) expect((await owner.client.from("campaigns").delete().eq("id", campaignId)).error).toBeNull();
    if (systemId) expect((await owner.client.from("game_systems").delete().eq("id", systemId)).error).toBeNull();
  });

  it("allows users to read their own profile", async () => {
    const result = await player.client.from("profiles").select("id").eq("id", player.id);
    expect(result.error).toBeNull();
    expect(result.data).toEqual([{ id: player.id }]);
  });

  it("hides unrelated users' profiles", async () => {
    const result = await player.client.from("profiles").select("id").eq("id", owner.id);
    expect(result.error).toBeNull();
    expect(result.data).toEqual([]);
  });

  it("allows creators to read their own rule sets", async () => {
    const result = await owner.client.from("game_systems").select("id").eq("id", systemId);
    expect(result.error).toBeNull();
    expect(result.data).toEqual([{ id: systemId }]);
  });

  it("hides unrelated creators' rule sets", async () => {
    const result = await player.client.from("game_systems").select("id").eq("id", systemId);
    expect(result.error).toBeNull();
    expect(result.data).toEqual([]);
  });

  it("rejects gaining private rule access by attaching a guessed rule ID", async () => {
    const result = await player.client.from("characters").insert({ owner_id: player.id, name: "Forbidden test character", system_id: systemId }).select("id");
    expect(result.error?.code).toBe("42501");
    expect(result.data).toBeNull();
  });

  it("keeps profiles and rules available to players who join the creator's campaign", async () => {
    const joined = await player.client.rpc("join_campaign", { _code: inviteCode });
    expect(joined.error).toBeNull();
    expect(joined.data).toBe(campaignId);
    const profile = await player.client.from("profiles").select("id").eq("id", owner.id);
    expect(profile.error).toBeNull();
    expect(profile.data).toEqual([{ id: owner.id }]);
    const rules = await player.client.from("game_systems").select("id").eq("id", systemId);
    expect(rules.error).toBeNull();
    expect(rules.data).toEqual([{ id: systemId }]);
    const character = await player.client.from("characters").insert({ owner_id: player.id, name: "Privacy test character", system_id: systemId }).select("id").single();
    expect(character.error).toBeNull();
    if (!character.data) throw new Error("Authorized character was not created");
    characterId = character.data.id;
    const attached = await player.client.from("characters").update({ campaign_id: campaignId }).eq("id", characterId);
    expect(attached.error).toBeNull();
  });

  it("refuses a character made for another game", async () => {
    const murim = await player.client.from("characters").insert({ owner_id: player.id, name: "Wrong game test character" }).select("id").single();
    expect(murim.error).toBeNull();
    if (!murim.data) throw new Error("Murim character was not created");
    const attached = await player.client.from("characters").update({ campaign_id: campaignId }).eq("id", murim.data.id).select("id");
    expect(attached.error?.message).toContain("different game");
    expect((await player.client.from("characters").delete().eq("id", murim.data.id)).error).toBeNull();
  });
});