import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";

async function hash(code: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code.trim().toUpperCase()));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function hasRole(db: SupabaseClient<Database>, userId: string, role: "owner" | "admin") {
  const { data } = await db.from("user_roles").select("role").eq("user_id", userId).eq("role", role);
  return (data ?? []).length > 0;
}

/** Owner only: makes a one-time solo code to hand to an admin. Only its fingerprint is stored, so it is shown once. */
export const createSoloCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ ok: true; code: string } | { ok: false; error: string }> => {
    if (!(await hasRole(context.supabase, context.userId, "owner"))) return { ok: false, error: "Only the owner can create solo codes." };
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const code = [...crypto.getRandomValues(new Uint8Array(12))].map((n) => alphabet[n % alphabet.length]).join("");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const saved = await supabaseAdmin.from("solo_codes").insert({ code_hash: await hash(code) });
    if (saved.error) return { ok: false, error: "The code could not be created. Try again." };
    return { ok: true, code };
  });

/** An admin trades a solo code from the owner for free solo play. Each code works once; five tries an hour. */
export const redeemSoloCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ code: z.string().trim().min(1).max(60) }).parse(d))
  .handler(async ({ data, context }): Promise<{ ok: boolean; error?: string }> => {
    if (!(await hasRole(context.supabase, context.userId, "admin"))) return { ok: false, error: "Solo codes are for admins only." };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const attempts = await supabaseAdmin.from("admin_code_attempts").select("id", { count: "exact", head: true }).eq("user_id", context.userId).gte("created_at", since);
    if (attempts.error) return { ok: false, error: "The code could not be checked. Try again." };
    if ((attempts.count ?? 0) >= 5) return { ok: false, error: "Too many attempts. Try again in an hour." };
    await supabaseAdmin.from("admin_code_attempts").insert({ user_id: context.userId });

    // Claiming and checking are one step, so a code can never be used twice.
    const claimed = await supabaseAdmin
      .from("solo_codes")
      .update({ used_by: context.userId, used_at: new Date().toISOString() })
      .eq("code_hash", await hash(data.code))
      .is("used_at", null)
      .select("id");
    if (claimed.error) return { ok: false, error: "The code could not be checked. Try again." };
    if (claimed.data.length === 0) return { ok: false, error: "That code is not right, or it has already been used." };
    const granted = await supabaseAdmin.from("solo_grants").upsert({ user_id: context.userId, source: "code" }, { onConflict: "user_id" });
    if (granted.error) return { ok: false, error: "Free solo play could not be switched on. Tell the owner." };
    return { ok: true };
  });

/** Owner only: personally approves (or takes back) free solo play for one person. */
export const setSoloGrant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ userId: z.string().uuid(), allowed: z.boolean() }).parse(d))
  .handler(async ({ data, context }): Promise<{ ok: boolean; error?: string }> => {
    if (!(await hasRole(context.supabase, context.userId, "owner"))) return { ok: false, error: "Only the owner can approve free solo play." };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = data.allowed
      ? await supabaseAdmin.from("solo_grants").upsert({ user_id: data.userId, source: "owner" }, { onConflict: "user_id" })
      : await supabaseAdmin.from("solo_grants").delete().eq("user_id", data.userId);
    return result.error ? { ok: false, error: "That could not be saved. Try again." } : { ok: true };
  });
