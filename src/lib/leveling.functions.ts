import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ATTRIBUTES, abilityMod } from "@/lib/game";
import { levelPlan } from "@/lib/leveling";
import { roleScore } from "@/lib/power";

type Result = { ok: true; now: string } | { ok: false; error: string };

/**
 * Takes the next level (or cultivation stage) and spends its EXP. Done on the server because realm, level and
 * maximum health are locked for players inside a campaign: here the cost is checked before they change.
 */
export const levelUp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ characterId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }): Promise<Result> => {
    const found = await context.supabase.from("characters").select("*").eq("id", data.characterId).maybeSingle();
    const c = found.data;
    if (!c) return { ok: false, error: "Character not found." };
    if (c.owner_id !== context.userId) {
      const camp = c.campaign_id ? await context.supabase.from("campaigns").select("dm_id").eq("id", c.campaign_id).maybeSingle() : null;
      if (camp?.data?.dm_id !== context.userId) return { ok: false, error: "Only the character's player or Dungeon Master can level it up." };
    }
    const system = c.system_id ? await context.supabase.from("game_systems").select("theme, is_builtin, stats").eq("id", c.system_id).maybeSingle() : null;
    if (c.system_id && !system?.data) return { ok: false, error: "This character's game could not be read." };
    const theme = system?.data ? (system.data.is_builtin ? system.data.theme : "custom") : "murim";
    const sheet = c.custom_stats && typeof c.custom_stats === "object" && !Array.isArray(c.custom_stats) ? c.custom_stats : {};
    const listed = Array.isArray(system?.data?.stats) ? (system.data.stats as unknown as { key: string; label: string }[]) : [];
    const stats = c.system_id
      ? listed.map((s) => ({ label: String(s.label), value: Number(sheet[String(s.key)] ?? 10) || 10 }))
      : ATTRIBUTES.map((a) => ({ label: a.label as string, value: c[a.key] }));

    const plan = levelPlan(theme, c, abilityMod(roleScore(stats, "constitution")));
    if (!plan.next) return { ok: false, error: "Already at the highest level." };
    if (!plan.patch) return { ok: false, error: `Not enough EXP: ${plan.cost.toLocaleString("en-US")} needed, ${plan.exp.toLocaleString("en-US")} earned.` };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Only if nothing changed meanwhile, so the same EXP is never spent twice.
    const saved = await supabaseAdmin.from("characters").update(plan.patch).eq("id", c.id).eq("updated_at", c.updated_at).select("id");
    if (saved.error || saved.data.length === 0) return { ok: false, error: "The level-up could not be saved. Try again." };
    return { ok: true, now: plan.next };
  });
