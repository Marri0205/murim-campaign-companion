import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import type { SupabaseClient } from "@supabase/supabase-js";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { ATTRIBUTES, abilityMod } from "@/lib/game";
import { logGain, toGrowth } from "@/lib/growth";
import { afterDeed, afterFight, levelPlan } from "@/lib/leveling";
import { DIFFICULTY_KEYS, MAX_AWARD, toRewards } from "@/lib/rewards";
import { roleScore } from "@/lib/power";

type Result = { ok: true; now: string } | { ok: false; error: string };

type Access = { supabase: SupabaseClient<Database>; userId: string };
type Row = Database["public"]["Tables"]["characters"]["Row"];

/** Reads a character with its game's theme and Constitution modifier, and whether the caller plays or runs it. */
async function load(ctx: Access, characterId: string) {
  const found = await ctx.supabase.from("characters").select("*").eq("id", characterId).maybeSingle();
  const c: Row | null = found.data;
  if (!c) return null;
  const camp = c.campaign_id ? await ctx.supabase.from("campaigns").select("dm_id, rewards").eq("id", c.campaign_id).maybeSingle() : null;
  const isDm = camp?.data?.dm_id === ctx.userId;
  const system = c.system_id ? await ctx.supabase.from("game_systems").select("theme, is_builtin, stats").eq("id", c.system_id).maybeSingle() : null;
  if (c.system_id && !system?.data) return null;
  const theme = system?.data ? (system.data.is_builtin ? system.data.theme : "custom") : "murim";
  const sheet = c.custom_stats && typeof c.custom_stats === "object" && !Array.isArray(c.custom_stats) ? c.custom_stats : {};
  const listed = Array.isArray(system?.data?.stats) ? (system.data.stats as unknown as { key: string; label: string }[]) : [];
  const stats = c.system_id
    ? listed.map((s) => ({ label: String(s.label), value: Number(sheet[String(s.key)] ?? 10) || 10 }))
    : ATTRIBUTES.map((a) => ({ label: a.label as string, value: c[a.key] }));
  return { c, theme, conMod: abilityMod(roleScore(stats, "constitution")), isOwner: c.owner_id === ctx.userId, isDm, inCampaign: c.campaign_id !== null,
    // A campaign has its Dungeon Master's amounts; a character in no campaign has its player's.
    rewards: c.campaign_id ? toRewards(camp?.data?.rewards) : toGrowth(c.growth).rewards,
  };
}

/**
 * Takes the next level (or cultivation stage), spending its EXP where the game levels with EXP. Done on the
 * server because realm, level and maximum health are locked for players inside a campaign: here the amount
 * needed (the usual one, or the one the Dungeon Master set) is checked before they change.
 */
export const levelUp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ characterId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }): Promise<Result> => {
    const got = await load(context, data.characterId);
    if (!got) return { ok: false, error: "Character not found." };
    if (!got.isOwner && !got.isDm) return { ok: false, error: "Only the character's player or Dungeon Master can level it up." };
    const { c } = got;
    const plan = levelPlan(got.theme, c, got.conMod);
    if (!plan.next) return { ok: false, error: "Already at the highest level." };
    if (!plan.patch) return { ok: false, error: `Not enough ${plan.unit}: ${plan.cost.toLocaleString("en-US")} needed, ${plan.have.toLocaleString("en-US")} reached.` };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Only if nothing changed meanwhile, so the same EXP is never spent twice.
    const patch = { ...plan.patch, growth: logGain(plan.patch.growth, `Reached ${plan.next}`, 0, "", new Date().toISOString()) };
    const saved = await supabaseAdmin.from("characters").update(patch).eq("id", c.id).eq("updated_at", c.updated_at).select("id");
    if (saved.error || saved.data.length === 0) return { ok: false, error: "The level-up could not be saved. Try again." };
    return { ok: true, now: plan.next };
  });

/**
 * Records one finished fight for each character: a Dragon Ball power level rises, every other game gains fight
 * EXP, more the harder the fight was. Inside a campaign only the Dungeon Master may record it and say how hard it
 * was, so a player cannot reward themselves; outside a campaign the character's owner may.
 */
export const recordFight = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ characterIds: z.array(z.string().uuid()).min(1).max(30), difficulty: z.enum(DIFFICULTY_KEYS).default("even"), amount: z.number().int().min(0).max(MAX_AWARD).optional() }).parse(d))
  .handler(async ({ data, context }): Promise<{ recorded: number; refused: number }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let recorded = 0;
    let refused = 0;
    for (const id of new Set(data.characterIds)) {
      const got = await load(context, id);
      if (!got || !(got.inCampaign ? got.isDm : got.isOwner)) {
        refused++;
        continue;
      }
      const patch = afterFight(got.theme, got.c, data.difficulty, new Date().toISOString(), data.amount === undefined ? { rewards: got.rewards } : { amount: data.amount });
      const saved = await supabaseAdmin.from("characters").update(patch).eq("id", got.c.id).eq("updated_at", got.c.updated_at).select("id");
      if (saved.error || saved.data.length === 0) refused++;
      else recorded++;
    }
    return { recorded, refused };
  });

/**
 * Rewards something that is not a fight (a quest, a discovery, good play) toward the next level, in the game's
 * own measure. Inside a campaign only the Dungeon Master gives it; outside one the character's owner may.
 */
export const awardProgress = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ characterId: z.string().uuid(), what: z.string().trim().min(1).max(80), amount: z.number().int().min(1).max(MAX_AWARD) }).parse(d),
  )
  .handler(async ({ data, context }): Promise<Result> => {
    const got = await load(context, data.characterId);
    if (!got) return { ok: false, error: "Character not found." };
    if (!(got.inCampaign ? got.isDm : got.isOwner)) return { ok: false, error: "Inside a campaign only the Dungeon Master gives rewards." };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const patch = afterDeed(got.theme, got.c, data.what, data.amount, new Date().toISOString());
    const saved = await supabaseAdmin.from("characters").update(patch).eq("id", got.c.id).eq("updated_at", got.c.updated_at).select("id");
    if (saved.error || saved.data.length === 0) return { ok: false, error: "The reward could not be saved. Try again." };
    return { ok: true, now: data.what };
  });
