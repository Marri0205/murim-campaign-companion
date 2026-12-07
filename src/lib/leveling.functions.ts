import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import type { SupabaseClient } from "@supabase/supabase-js";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { CLAIM_MINUTES, MAX_OPEN_CLAIMS, claimState } from "@/lib/claims";
import { ATTRIBUTES, abilityMod } from "@/lib/game";
import { logGain, toGrowth } from "@/lib/growth";
import { afterDeed, afterFight, gainUnit, levelPlan, rewardCap } from "@/lib/leveling";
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
  return { c, theme, conMod: abilityMod(roleScore(stats, "constitution")), isOwner: c.owner_id === ctx.userId, isDm, dmId: camp?.data?.dm_id ?? null, inCampaign: c.campaign_id !== null,
    // A campaign has its Dungeon Master's amounts; a character in no campaign has its player's.
    rewards: c.campaign_id ? toRewards(camp?.data?.rewards) : toGrowth(c.growth).rewards,
  };
}

type Admin = SupabaseClient<Database>;
type Loaded = NonNullable<Awaited<ReturnType<typeof load>>>;

/** Sends a notice once: the same text is never stacked while the earlier one is still unread. */
async function notify(admin: Admin, userId: string, body: string) {
  const has = await admin.from("notifications").select("id").eq("user_id", userId).eq("body", body).limit(1);
  if ((has.data ?? []).length === 0) await admin.from("notifications").insert({ user_id: userId, body });
}

/**
 * Inside a campaign levelling up is the Dungeon Master's decision, so when a character has just reached the
 * amount its next step needs, both the Dungeon Master and the player are told.
 */
async function tellIfReady(admin: Admin, got: Loaded, after: Partial<Row> | object, always = false) {
  if (!got.inCampaign || !got.dmId) return;
  const before = levelPlan(got.theme, got.c, got.conMod);
  const plan = levelPlan(got.theme, { ...got.c, ...after }, got.conMod);
  if (!plan.ready || !plan.next || (before.ready && !always)) return;
  await notify(admin, got.dmId, `${got.c.name} has reached enough ${plan.unit} for ${plan.next}. Levelling up is your decision: take the step from the character's Training tab.`);
  if (got.c.owner_id !== got.dmId) await notify(admin, got.c.owner_id, `${got.c.name} has reached enough ${plan.unit} for ${plan.next}. Your Dungeon Master decides when the step is taken.`);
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
    // Inside a campaign the step is the Dungeon Master's to take; a character in no campaign is levelled by its player.
    if (!(got.inCampaign ? got.isDm : got.isOwner)) return { ok: false, error: got.inCampaign ? "Inside a campaign the Dungeon Master decides when a character levels up." : "Only the character's player can level it up." };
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
      // An amount of their own is the Dungeon Master's to give: a player alone always gets the standard amount.
      const own = data.amount !== undefined && got.inCampaign && got.isDm ? data.amount : undefined;
      if (data.amount !== undefined && own === undefined) {
        refused++;
        continue;
      }
      const patch = afterFight(got.theme, got.c, data.difficulty, new Date().toISOString(), own === undefined ? { rewards: got.rewards } : { amount: own });
      const saved = await supabaseAdmin.from("characters").update(patch).eq("id", got.c.id).eq("updated_at", got.c.updated_at).select("id");
      if (saved.error || saved.data.length === 0) refused++;
      else {
        recorded++;
        await tellIfReady(supabaseAdmin, got, patch);
      }
    }
    return { recorded, refused };
  });

/**
 * Rewards something that is not a fight (a quest, a discovery, good play) toward the next level, in the game's
 * own measure. Inside a campaign only the Dungeon Master gives it, for any amount; outside one the character's
 * owner may give the deeds of their standards only.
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
    // Outside a campaign a player only gives the deeds of the standards set at the start, for their set amount.
    if (!got.inCampaign && !got.rewards.deeds.some((d) => d.label === data.what && d.amount === data.amount)) {
      return { ok: false, error: "Outside a campaign only the deeds in your standards can be rewarded, for their set amount." };
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const patch = afterDeed(got.theme, got.c, data.what, data.amount, new Date().toISOString());
    const saved = await supabaseAdmin.from("characters").update(patch).eq("id", got.c.id).eq("updated_at", got.c.updated_at).select("id");
    if (saved.error || saved.data.length === 0) return { ok: false, error: "The reward could not be saved. Try again." };
    await tellIfReady(supabaseAdmin, got, patch);
    return { ok: true, now: data.what };
  });

/**
 * A player inside a campaign adds progress to their own character. Nothing is added yet: it is kept as a request
 * that shows on the sheet, the Dungeon Master is alerted, and it goes back by itself when it is not approved
 * within the hour.
 */
export const claimProgress = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ characterId: z.string().uuid(), what: z.string().trim().min(1).max(80), amount: z.number().int().min(1).max(MAX_AWARD) }).parse(d),
  )
  .handler(async ({ data, context }): Promise<Result> => {
    const got = await load(context, data.characterId);
    if (!got || !got.isOwner) return { ok: false, error: "You can only add to your own character." };
    if (!got.inCampaign || !got.c.campaign_id || !got.dmId) return { ok: false, error: "Outside a campaign nothing needs approval." };
    if (got.isDm) return { ok: false, error: "You are the Dungeon Master here: add the amount directly." };
    const open = await context.supabase.from("progress_claims").select("id").eq("character_id", got.c.id).eq("status", "pending").gt("expires_at", new Date().toISOString());
    if ((open.data ?? []).length >= MAX_OPEN_CLAIMS) return { ok: false, error: `${MAX_OPEN_CLAIMS} requests are already waiting for your Dungeon Master.` };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const saved = await supabaseAdmin.from("progress_claims").insert({
      campaign_id: got.c.campaign_id,
      character_id: got.c.id,
      user_id: context.userId,
      dm_id: got.dmId,
      character_name: got.c.name,
      what: data.what,
      amount: data.amount,
      unit: gainUnit(got.theme),
      expires_at: new Date(Date.now() + CLAIM_MINUTES * 60_000).toISOString(),
    });
    if (saved.error) return { ok: false, error: "The request could not be sent. Try again." };
    return { ok: true, now: data.what };
  });

/** The Dungeon Master approves a waiting request (the amount is then really added) or refuses it (it goes back). */
export const resolveClaim = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ claimId: z.string().uuid(), approve: z.boolean() }).parse(d))
  .handler(async ({ data, context }): Promise<Result> => {
    const found = await context.supabase.from("progress_claims").select("*").eq("id", data.claimId).maybeSingle();
    const claim = found.data;
    if (!claim || claim.dm_id !== context.userId) return { ok: false, error: "Only the campaign's Dungeon Master can answer this." };
    if (claimState(claim, Date.now()) !== "waiting") return { ok: false, error: "This request is no longer waiting: it was answered or its hour ran out." };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const now = new Date().toISOString();
    // Taken first and only while still waiting, so the same request can never be added twice.
    const taken = await supabaseAdmin.from("progress_claims").update({ status: data.approve ? "approved" : "refused", resolved_at: now }).eq("id", claim.id).eq("status", "pending").gt("expires_at", now).select("id");
    if (taken.error || taken.data.length === 0) return { ok: false, error: "This request is no longer waiting." };
    const amount = `+${claim.amount.toLocaleString("en-US")} ${claim.unit}`;
    if (!data.approve) {
      await notify(supabaseAdmin, claim.user_id, `Your Dungeon Master did not approve ${amount} for ${claim.character_name} (${claim.what}). It went back.`);
      return { ok: true, now: "refused" };
    }
    const got = await load(context, claim.character_id);
    const patch = got && got.c.campaign_id === claim.campaign_id ? afterDeed(got.theme, got.c, claim.what, claim.amount, now) : null;
    const saved = got && patch ? await supabaseAdmin.from("characters").update(patch).eq("id", got.c.id).eq("updated_at", got.c.updated_at).select("id") : null;
    if (!got || !patch || !saved || saved.error || saved.data.length === 0) {
      await supabaseAdmin.from("progress_claims").update({ status: "pending", resolved_at: null }).eq("id", claim.id);
      return { ok: false, error: "The amount could not be added. Try again." };
    }
    await notify(supabaseAdmin, claim.user_id, `Your Dungeon Master approved ${amount} for ${claim.character_name} (${claim.what}).`);
    await tellIfReady(supabaseAdmin, got, patch);
    return { ok: true, now: "approved" };
  });

/**
 * Called by a sheet when training or play has just carried a character past what its next step needs, so the
 * Dungeon Master hears of it whatever gave the last bit. It only ever says what the saved character shows.
 */
export const announceReady = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ characterId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }): Promise<{ told: boolean }> => {
    const got = await load(context, data.characterId);
    if (!got || !(got.isOwner || got.isDm) || !got.inCampaign) return { told: false };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await tellIfReady(supabaseAdmin, got, {}, true);
    return { told: true };
  });

type Judged = { ok: true; amount: number; reason: string } | { ok: false; error: string };

/**
 * Lets the AI decide what a piece of training is worth when the Dungeon Master would rather not: it is given the
 * campaign's standards and may give nothing, and never more than the largest amount in them. Dungeon Master only,
 * like the other AI helpers, so a player cannot spend AI credits or reward themselves.
 */
export const judgeTraining = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ characterId: z.string().uuid(), what: z.string().trim().min(1).max(200), reps: z.number().int().min(1).max(10_000_000).default(1) }).parse(d),
  )
  .handler(async ({ data, context }): Promise<Judged> => {
    const got = await load(context, data.characterId);
    if (!got) return { ok: false, error: "Character not found." };
    if (!got.inCampaign || !got.isDm) return { ok: false, error: "Only the campaign's Dungeon Master can ask the AI to judge training." };
    const unit = gainUnit(got.theme);
    const cap = rewardCap(got.theme, got.c, got.rewards);
    const { streamResponse, GatewayError } = await import("@lovable.dev/ai-gateway");
    let amount = 0;
    let reason = "";
    try {
      const stream = await streamResponse({
        model: "openai/gpt-6.1-sol",
        instructions: `You help the Dungeon Master of a tabletop RPG decide how much ${unit} a character earns from one piece of training. Training gives small amounts: a normal session is worth ${got.rewards.actions.practice}, and nothing may be worth more than ${cap}. Give 0 when the training is trivial or makes no sense. Answer with the whole-number amount and a reason of at most twelve words.`,
        input: [{ role: "user", content: `${got.c.name} trained: ${data.what}. Repetitions: ${data.reps}.` }],
        text: {
          format: {
            type: "json_schema",
            name: "training",
            strict: true,
            schema: { type: "object", properties: { amount: { type: "integer" }, reason: { type: "string" } }, required: ["amount", "reason"], additionalProperties: false },
          },
        },
      });
      let text = "";
      for await (const event of stream) {
        if (event.type === "response.output_text.delta") text += event.delta;
      }
      const parsed = z.object({ amount: z.number(), reason: z.string() }).parse(JSON.parse(text));
      amount = Math.min(cap, Math.max(0, Math.floor(parsed.amount)));
      reason = parsed.reason.trim().slice(0, 120);
    } catch (error) {
      if (error instanceof GatewayError) {
        console.error("Training judge failed", error.code, error.httpStatus);
        if (error.httpStatus === 402) return { ok: false, error: "The AI helper is out of credits." };
        if (error.httpStatus === 429) return { ok: false, error: "The AI helper is busy. Wait a moment and try again." };
      } else console.error("Training judge gave an unreadable answer", error);
      return { ok: false, error: "The AI helper could not judge that. Set an amount yourself." };
    }
    if (amount === 0) return { ok: true, amount, reason };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const patch = afterDeed(got.theme, got.c, `Training: ${data.what}`.slice(0, 80), amount, new Date().toISOString());
    const saved = await supabaseAdmin.from("characters").update(patch).eq("id", got.c.id).eq("updated_at", got.c.updated_at).select("id");
    if (saved.error || saved.data.length === 0) return { ok: false, error: "The reward could not be saved. Try again." };
    await tellIfReady(supabaseAdmin, got, patch);
    return { ok: true, amount, reason };
  });
