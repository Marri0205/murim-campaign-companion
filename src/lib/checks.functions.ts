import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  ATTRIBUTES,
  SKILL_KEYS,
  proficiencyLevels,
  skillProfKey,
  trainedBonus,
  abilityStat,
  carriedWeight,
  checkSpec,
  encumbrance,
  rollDice,
  skillInfo,
  type Item,
  type RollResult,
} from "@/lib/game";
import { standing } from "@/lib/power";
import { findRace } from "@/lib/races";
import { secretsFound } from "@/lib/world";

const input = z.object({
  characterId: z.string().uuid(),
  skill: z.enum(SKILL_KEYS),
  mode: z.enum(["normal", "advantage", "disadvantage"]),
});

type Found = { title: string; detail: string };
type Result = { ok: true; result: RollResult; label: string; found: Found[] } | { ok: false; error: string };

/**
 * A skill check rolled on the server, so a player cannot choose their own result.
 * Whatever the roll uncovers on the map is revealed to that character only.
 */
export const rollSkillCheck = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => input.parse(d))
  .handler(async ({ data, context }): Promise<Result> => {
    const found = await context.supabase.from("characters").select("*").eq("id", data.characterId).maybeSingle();
    const c = found.data;
    if (!c || c.owner_id !== context.userId) return { ok: false, error: "You can only roll for your own character." };

    const skill = skillInfo(data.skill);
    const custom = c.system_id !== null;
    const system = c.system_id ? await context.supabase.from("game_systems").select("theme, is_builtin, tiers, stats").eq("id", c.system_id).maybeSingle() : null;
    const theme = system?.data ? (system.data.is_builtin ? system.data.theme : "custom") : "murim";
    const tiers = Array.isArray(system?.data?.tiers) ? (system.data.tiers as string[]) : [];
    const inventory = Array.isArray(c.inventory) ? (c.inventory as unknown as Item[]) : [];
    // A game with its own stat list rolls a skill with the stat of the same name; without one it is a plain d20.
    const sheet = c.custom_stats && typeof c.custom_stats === "object" && !Array.isArray(c.custom_stats) ? c.custom_stats : {};
    const listed = Array.isArray(system?.data?.stats) ? (system.data.stats as unknown as { key: string; label: string }[]) : [];
    const stats = custom
      ? listed.map((s) => ({ key: String(s.key), label: String(s.label), value: Number(sheet[String(s.key)] ?? 10) || 10 }))
      : ATTRIBUTES.map((a) => ({ key: a.key as string, label: a.label as string, value: c[a.key] }));
    const own = abilityStat(stats, skill.ability);
    // How trained the character is comes from the sheet, never from the caller.
    const level = proficiencyLevels(stats, c.proficiencies)[skillProfKey(skill.key)];
    const result = rollDice(
      checkSpec({
        score: custom ? (own?.value ?? 10) : c[skill.ability],
        statKey: custom ? (own ? skill.ability : "") : skill.ability,
        proficiency: trainedBonus(level, standing(theme, c, tiers).proficiency),
        mode: data.mode,
        load: encumbrance(carriedWeight(inventory), custom ? 10 : c.strength, Number(c.body_weight), findRace(theme, c.race)?.weight),
      }),
    );
    const label = `${skill.label} check`;

    const logged = await context.supabase.from("dice_rolls").insert({
      user_id: context.userId,
      campaign_id: c.campaign_id,
      roller: c.name,
      label,
      expression: result.expression,
      total: result.total,
      detail: result.detail,
    });
    if (logged.error) return { ok: false, error: "The roll could not be recorded." };
    if (!c.campaign_id) return { ok: true, result, label, found: [] };

    // The caller owns this character; hidden things are read with elevated access and only matches are revealed.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [secrets, token] = await Promise.all([
      supabaseAdmin.from("map_secrets").select("*").eq("campaign_id", c.campaign_id).eq("skill", data.skill),
      supabaseAdmin.from("map_tokens").select("x, y").eq("character_id", c.id).maybeSingle(),
    ]);
    const hits = secretsFound(secrets.data ?? [], { skill: data.skill, total: result.total, position: token.data ?? null });
    if (hits.length === 0) return { ok: true, result, label, found: [] };

    const campaignId = c.campaign_id;
    const saved = await supabaseAdmin
      .from("secret_discoveries")
      .upsert(
        hits.map((s) => ({ campaign_id: campaignId, secret_id: s.id, character_id: c.id, title: s.title, detail: s.detail, x: s.x, y: s.y })),
        { onConflict: "secret_id,character_id", ignoreDuplicates: true },
      )
      .select("title, detail");
    if (saved.error) console.error("Discoveries could not be saved", saved.error.message);
    return { ok: true, result, label, found: saved.data ?? [] };
  });
