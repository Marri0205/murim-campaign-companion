import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function digest(value: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return new Uint8Array(bytes);
}

/** Grants the admin role to a signed-in user who enters the admin code. Five tries an hour. */
export const redeemAdminCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ code: z.string().min(1).max(200) }).parse(d))
  .handler(async ({ data, context }): Promise<{ ok: boolean; error?: string }> => {
    const expected = process.env["ADMIN_ACCESS_CODE"];
    if (!expected) return { ok: false, error: "Admin codes are not set up." };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const attempts = await supabaseAdmin
      .from("admin_code_attempts")
      .select("id", { count: "exact", head: true })
      .eq("user_id", context.userId)
      .gte("created_at", since);
    if (attempts.error) return { ok: false, error: "The code could not be checked. Try again." };
    if ((attempts.count ?? 0) >= 5) return { ok: false, error: "Too many attempts. Try again in an hour." };
    await supabaseAdmin.from("admin_code_attempts").insert({ user_id: context.userId });

    const [a, b] = await Promise.all([digest(data.code), digest(expected)]);
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 1);
    if (diff !== 0) return { ok: false, error: "That code is not right." };

    const granted = await supabaseAdmin
      .from("user_roles")
      .upsert({ user_id: context.userId, role: "admin" }, { onConflict: "user_id,role", ignoreDuplicates: true });
    if (granted.error) return { ok: false, error: "The role could not be granted. Try again." };
    return { ok: true };
  });
