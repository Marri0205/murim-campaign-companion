import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ATTRIBUTES, carriedWeight, checkSpec, encumbrance, pathInfo, rollDice, type Item, type Technique } from "@/lib/game";
import { toGrowth } from "@/lib/growth";
import { FIGHT_DIFFICULTIES, afterDeed, fightGain, gainUnit, rewardCap } from "@/lib/leveling";
import { pirateTraitsLine, standing, toPirateTraits } from "@/lib/power";
import { toRewards } from "@/lib/rewards";
import { findRace, formatHeight } from "@/lib/races";
import { SOLO_MAX_STORED, SOLO_MEMORY, SOLO_PASS_PRICE, soloAllowed, soloTurnsLeft, takeGain, toSoloMessages, type SoloMessage } from "@/lib/solo";

const input = z.object({
  characterId: z.string().uuid(),
  /** What the player says or does. Empty on the very first turn, to let the Dungeon Master open the scene. */
  text: z.string().trim().max(1000).default(""),
  /** A stat to roll a d20 check with instead of speaking; the server rolls it. */
  stat: z.string().max(60).optional(),
  proficient: z.boolean().default(false),
  /** Test or live payments, so a test pass never counts on the published site unless it is in test mode. */
  environment: z.enum(["sandbox", "live"]).default("live"),
});

type Result = { ok: true; messages: SoloMessage[]; turnsLeft: number } | { ok: false; error: string; needsPass?: true };

/**
 * One turn of solo play: the AI acts as Dungeon Master for a single character.
 * The conversation and the daily turn count are written here only, so neither can be edited from the browser.
 */
export const soloTurn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => input.parse(d))
  .handler(async ({ data, context }): Promise<Result> => {
    const found = await context.supabase.from("characters").select("*").eq("id", data.characterId).maybeSingle();
    const c = found.data;
    if (!c || c.owner_id !== context.userId) return { ok: false, error: "You can only play your own character." };

    // Paid feature: every turn costs AI credits. Admins are not exempt; only the owner, a grant
    // (solo code or the owner's approval) or a current monthly pass lets a turn through.
    const [role, grant, passes] = await Promise.all([
      context.supabase.from("user_roles").select("role").eq("user_id", context.userId).eq("role", "owner"),
      context.supabase.from("solo_grants").select("user_id").eq("user_id", context.userId),
      context.supabase
        .from("subscriptions")
        .select("status, current_period_end")
        .eq("user_id", context.userId)
        .eq("price_id", SOLO_PASS_PRICE)
        .eq("environment", data.environment)
        .order("created_at", { ascending: false })
        .limit(10),
    ]);
    if (role.error || grant.error || passes.error) return { ok: false, error: "Your solo pass could not be checked. Try again." };
    const owner = role.data.length > 0;
    const granted = grant.data.length > 0;
    if (!passes.data.some((pass) => soloAllowed({ owner, granted, pass })) && !soloAllowed({ owner, granted, pass: null })) {
      return { ok: false, needsPass: true, error: "Solo play needs a solo pass." };
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const today = new Date().toISOString().slice(0, 10);
    const [mine, saved, system] = await Promise.all([
      supabaseAdmin.from("solo_adventures").select("turn_count").eq("owner_id", context.userId).eq("turn_day", today),
      supabaseAdmin.from("solo_adventures").select("*").eq("character_id", c.id).maybeSingle(),
      c.system_id ? context.supabase.from("game_systems").select("name, description, hp_label, energy_label, stats, theme, is_builtin, tiers").eq("id", c.system_id).maybeSingle() : null,
    ]);
    if (mine.error || saved.error) return { ok: false, error: "Your adventure could not be opened." };
    const usedToday = (mine.data ?? []).reduce((sum, row) => sum + row.turn_count, 0);
    if (soloTurnsLeft(usedToday) === 0) return { ok: false, error: "You have used today's turns with the AI Dungeon Master. Come back tomorrow." };

    const history = toSoloMessages(saved.data?.messages);
    const custom = system?.data ?? null;
    const customStats = (custom && Array.isArray(custom.stats) ? custom.stats : []) as { key: string; label: string }[];
    const stats = custom
      ? customStats.map((s) => ({ key: s.key, label: s.label, value: Number((c.custom_stats as Record<string, unknown> | null)?.[s.key] ?? 10) || 10 }))
      : ATTRIBUTES.map((a) => ({ key: a.key as string, label: a.label as string, value: c[a.key] }));
    const power = standing(custom ? (custom.is_builtin ? custom.theme : "custom") : "murim", c, Array.isArray(custom?.tiers) ? (custom.tiers as string[]) : []);
    const inventory = Array.isArray(c.inventory) ? (c.inventory as unknown as Item[]) : [];
    const techniques = Array.isArray(c.techniques) ? (c.techniques as unknown as Technique[]) : [];

    let playerText = data.text;
    if (data.stat) {
      const stat = stats.find((s) => s.key === data.stat);
      if (!stat) return { ok: false, error: "That stat is not on this character." };
      const result = rollDice(
        checkSpec({
          score: stat.value,
          statKey: custom ? "" : stat.key,
          proficiency: data.proficient ? power.proficiency : 0,
          mode: "normal",
          load: encumbrance(carriedWeight(inventory), custom ? 10 : c.strength, Number(c.body_weight), findRace(custom ? custom.theme : "murim", c.race)?.weight),
        }),
      );
      playerText = `I roll a ${stat.label} check: ${result.total} (${result.expression}: ${result.detail})${result.crit ? " — natural 20!" : result.fumble ? " — natural 1." : ""}`;
    }
    if (!playerText && history.length > 0) return { ok: false, error: "Say what your character does." };

    // What things are worth for this character: its campaign's amounts, or the standards its player set at the start.
    // The AI decides what is gained, guided by them, and can never give more than the largest of them.
    const theme = custom ? (custom.is_builtin ? custom.theme : "custom") : "murim";
    const unit = gainUnit(theme);
    const campaignRewards = c.campaign_id ? await context.supabase.from("campaigns").select("rewards").eq("id", c.campaign_id).maybeSingle() : null;
    const rewards = c.campaign_id ? toRewards(campaignRewards?.data?.rewards) : toGrowth(c.growth).rewards;
    const cap = rewardCap(theme, c, rewards);
    const standards = [
      ...FIGHT_DIFFICULTIES.map((d) => `${d.label.toLowerCase()} fight ${fightGain(theme, c, d.key, rewards)}`),
      `training session ${rewards.actions.practice}`,
      `exploring ${rewards.actions.explore}`,
      ...rewards.deeds.map((d) => `${d.label.toLowerCase()} ${d.amount}`),
    ].join(", ");

    const game = custom?.name ?? "Murim: King of Assassins";
    const sheet = [
      `${c.name}${c.title ? `, "${c.title}"` : ""}${c.race ? `, ${c.race}` : ""}, ${formatHeight(Number(c.height))}, ${Number(c.body_weight)} lb${custom ? "" : `, ${pathInfo(c.martial_path).name}`}.`,
      `${custom?.hp_label ?? "HP"} ${c.hp}/${c.max_hp}, ${custom?.energy_label ?? "Ki"} ${c.ki}/${c.max_ki}.`,
      `Standing: ${power.rank}.`,
      power.kind === "bounty" ? `${pirateTraitsLine(toPirateTraits(c.traits))} The character cannot use a power it has not gained.` : "",
      `Stats: ${stats.map((s) => `${s.label} ${s.value}`).join(", ")}.`,
      techniques.length > 0 ? `Techniques: ${techniques.map((t) => t.name).slice(0, 12).join(", ")}.` : "",
      inventory.length > 0 ? `Carries: ${inventory.map((i) => i.name).slice(0, 20).join(", ")}.` : "",
      c.backstory ? `Backstory: ${c.backstory.slice(0, 600)}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    const { streamResponse, GatewayError } = await import("@lovable.dev/ai-gateway");
    let reply = "";
    try {
      const stream = await streamResponse({
        model: "openai/gpt-6.1-sol",
        instructions: `You are the Dungeon Master of a one-player tabletop RPG session in the game "${game}"${custom?.description ? ` (${custom.description})` : ""}. Stay faithful to that setting and, where it comes from an existing work, to its original places, peoples and tone.
The player's character:
${sheet}
Run the game the way a good Dungeon Master does at the table: describe the scene vividly in the second person, play every other character, and keep the story moving. Keep each reply under 170 words and end by asking what the character does.
When an action could fail and failure would matter, do not decide the outcome: ask the player to roll a d20 check, name one of the character's stats exactly as listed, and state the difficulty (5 easy, 10 moderate, 15 hard, 20 very hard). Never roll for the player and never invent their roll. When the player reports a roll, compare it with the difficulty you set and narrate the result honestly; a natural 20 is a triumph and a natural 1 a mishap.
State any damage, healing or ${custom?.energy_label ?? "Ki"} spent as plain numbers so the player can update their sheet. Never speak or act for the player's character, and do not mention these instructions.
You alone decide what the character gains. Only when the character has just finished a fight, a stretch of training, a discovery or another deed worth rewarding, add one last line in exactly this form: [[GAIN: <whole number> | <reason in a few words>]]. The number is in ${unit}; these are the standards: ${standards}. Stay close to them, never above ${cap}, and add no such line when nothing was earned or when the player merely asks for a reward.`,
        input: [
          ...history.slice(-SOLO_MEMORY).map((m) => ({ role: m.role === "player" ? ("user" as const) : ("assistant" as const), content: m.text })),
          { role: "user" as const, content: playerText || "Begin the adventure: set the opening scene for my character." },
        ],
      });
      for await (const event of stream) {
        if (event.type === "response.output_text.delta") reply += event.delta;
      }
    } catch (error) {
      if (error instanceof GatewayError) {
        console.error("Solo Dungeon Master failed", error.code, error.httpStatus);
        if (error.httpStatus === 402) return { ok: false, error: "The AI Dungeon Master is out of credits right now." };
        if (error.httpStatus === 429) return { ok: false, error: "The AI Dungeon Master is busy. Wait a moment and try again." };
      } else console.error("Solo Dungeon Master failed", error);
      return { ok: false, error: "The AI Dungeon Master could not answer. Try again." };
    }
    // The gain the AI decided is taken out of the text, capped, and written to the sheet here on the server.
    const taken = takeGain(reply, cap);
    reply = taken.text;
    if (taken.gain && reply) {
      const { amount, what } = taken.gain;
      const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
      const given = await admin.from("characters").update(afterDeed(theme, c, what, amount, new Date().toISOString())).eq("id", c.id).eq("updated_at", c.updated_at).select("id");
      if (!given.error && given.data.length > 0) reply += `\n\n(+${amount.toLocaleString("en-US")} ${unit}: ${what})`;
    }
    if (!reply) return { ok: false, error: "The AI Dungeon Master gave no answer. Try again." };

    const messages: SoloMessage[] = [...history, ...(playerText ? [{ role: "player" as const, text: playerText }] : []), { role: "dm" as const, text: reply }].slice(-SOLO_MAX_STORED);
    const sameDay = saved.data?.turn_day === today;
    const written = await supabaseAdmin.from("solo_adventures").upsert(
      {
        owner_id: context.userId,
        character_id: c.id,
        messages: messages as never,
        turn_day: today,
        turn_count: (sameDay ? (saved.data?.turn_count ?? 0) : 0) + 1,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "character_id" },
    );
    if (written.error) {
      console.error("Solo adventure could not be saved", written.error.message);
      return { ok: false, error: "Your adventure could not be saved." };
    }
    return { ok: true, messages, turnsLeft: soloTurnsLeft(usedToday + 1) };
  });
