import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { banFor, banLabel, type StrikeKind } from "@/lib/moderation";

const BUCKET = "portraits";
const MAX_BYTES = 400_000;

type SaveResult = { ok: true; path: string } | { ok: false; error: string; flagged: boolean };

const VERDICT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["verdict", "reason"],
  properties: { verdict: { type: "string", enum: ["ok", "inappropriate", "pornography"] }, reason: { type: "string" } },
};
const verdictSchema = z.object({ verdict: z.enum(["ok", "inappropriate", "pornography"]), reason: z.string().max(400) });

/** Asks the AI whether a picture may be shown as a character portrait. Throws when it cannot be checked. */
async function judge(base64: string) {
  const { streamResponse } = await import("@lovable.dev/ai-gateway");
  const stream = await streamResponse({
    model: "openai/gpt-6.1-sol",
    instructions: `You moderate character portraits for a tabletop role-playing site used by a general audience.
Answer "pornography" for explicit sexual acts, exposed genitals, or nudity plainly meant to arouse.
Answer "inappropriate" for other nudity or sexualised images, sexualised minors of any kind, real gore or real violence, hate symbols, harassment of a real person, or drugs and other illegal acts shown approvingly.
Answer "ok" for everything else, including fantasy or anime characters, armour, weapons, monsters, robots, cartoon violence and battle scenes.
"reason" is one short sentence a player can read.`,
    input: [
      {
        role: "user",
        content: [
          { type: "input_text", text: "Judge this portrait." },
          { type: "input_image", image_url: `data:image/jpeg;base64,${base64}`, detail: "low" },
        ],
      },
    ],
    text: { format: { type: "json_schema", name: "verdict", schema: VERDICT_SCHEMA, strict: true } },
  });
  let text = "";
  for await (const event of stream) {
    if (event.type === "response.output_text.delta") text += event.delta;
  }
  return verdictSchema.parse(JSON.parse(text));
}

function decodeJpeg(base64: string) {
  const raw = atob(base64);
  if (raw.length > MAX_BYTES) return null;
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes[0] === 0xff && bytes[1] === 0xd8 ? bytes : null;
}

/**
 * Saves a character's portrait. The picture is checked first: a flagged one is never stored, the uploader gets
 * a strike (and the ban that goes with it) and the site owner is told at once.
 */
export const savePortrait = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ characterId: z.string().uuid(), image: z.string().min(100).max(600_000).regex(/^[A-Za-z0-9+/=]+$/) }).parse(d))
  .handler(async ({ data, context }): Promise<SaveResult> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const userId = context.userId;
    const fail = (error: string, flagged = false): SaveResult => ({ ok: false, error, flagged });

    const found = await context.supabase.from("characters").select("id, name, owner_id, portrait_path").eq("id", data.characterId).maybeSingle();
    if (!found.data || found.data.owner_id !== userId) return fail("Only the character's player can change its portrait.");
    const sheet = found.data;
    const bytes = decodeJpeg(data.image);
    if (!bytes) return fail("That picture could not be read. Try a smaller JPEG or PNG.");

    let verdict: z.infer<typeof verdictSchema>;
    try {
      verdict = await judge(data.image);
    } catch (error) {
      console.error("Portrait check failed", error instanceof Error ? error.message : error);
      return fail("The picture could not be checked just now, so it was not saved. Try again in a moment.");
    }

    if (verdict.verdict !== "ok") {
      const kind: StrikeKind = verdict.verdict;
      const [prior, owners, isOwner] = await Promise.all([
        supabaseAdmin.from("moderation_strikes").select("kind").eq("user_id", userId),
        supabaseAdmin.from("user_roles").select("user_id").eq("role", "owner"),
        supabaseAdmin.from("user_roles").select("user_id").eq("role", "owner").eq("user_id", userId).maybeSingle(),
      ]);
      if (prior.error) return fail("The picture was flagged and was not saved.", true);
      const strikes = prior.data ?? [];
      // The site owner's own uploads are still refused, but the owner is never locked out of the site.
      const ban = isOwner.data ? { days: null, permanent: false } : banFor(kind, strikes.length, strikes.filter((s) => s.kind === "pornography").length);
      const until = ban.days === null ? null : new Date(Date.now() + ban.days * 86_400_000).toISOString();
      const reason = verdict.reason.slice(0, 300);
      await supabaseAdmin.from("moderation_strikes").insert({ user_id: userId, kind, reason, banned_until: until, permanent: ban.permanent });
      const what = kind === "pornography" ? "pornography" : "inappropriate";
      const name = await supabaseAdmin.from("profiles").select("display_name").eq("id", userId).maybeSingle();
      const notices = [
        { user_id: userId, body: `A picture you uploaded was flagged as ${what} and was not saved: ${reason} You are ${banLabel(ban)}. Another flagged picture brings a longer ban.` },
        ...(owners.data ?? [])
          .filter((o) => o.user_id !== userId)
          .map((o) => ({ user_id: o.user_id, body: `Moderation: ${name.data?.display_name ?? "A player"} uploaded a picture flagged as ${what} (strike ${strikes.length + 1}) for "${sheet.name}". It was taken down; they are ${banLabel(ban)}. ${reason}` })),
      ];
      await supabaseAdmin.from("notifications").insert(notices);
      return fail(`That picture was flagged as ${what} and was not saved. You are ${banLabel(ban)}.`, true);
    }

    const path = `${userId}/${data.characterId}-${Date.now()}.jpg`;
    const stored = await supabaseAdmin.storage.from(BUCKET).upload(path, bytes, { contentType: "image/jpeg" });
    if (stored.error) return fail("The picture could not be stored. Try again.");
    // Saved as the player, so the usual rules (a banned or frozen player cannot change the sheet) still apply.
    const saved = await context.supabase.from("characters").update({ portrait_path: path }).eq("id", data.characterId).select("id");
    if (saved.error || saved.data.length === 0) {
      await supabaseAdmin.storage.from(BUCKET).remove([path]);
      return fail(saved.error?.message ?? "The portrait could not be saved.");
    }
    if (sheet.portrait_path) await supabaseAdmin.storage.from(BUCKET).remove([sheet.portrait_path]);
    return { ok: true, path };
  });

/** Removes a character's portrait and its file. */
export const removePortrait = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ characterId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }): Promise<{ ok: boolean }> => {
    const found = await context.supabase.from("characters").select("owner_id, portrait_path").eq("id", data.characterId).maybeSingle();
    if (!found.data || found.data.owner_id !== context.userId || !found.data.portrait_path) return { ok: false };
    const saved = await context.supabase.from("characters").update({ portrait_path: "" }).eq("id", data.characterId).select("id");
    if (saved.error || saved.data.length === 0) return { ok: false };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.storage.from(BUCKET).remove([found.data.portrait_path]);
    return { ok: true };
  });

/**
 * A one-hour link to a character's portrait, only for someone who may see that character: the row is read
 * as the caller, so the database's own rules decide.
 */
export const portraitUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ characterId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }): Promise<{ url: string | null }> => {
    const found = await context.supabase.from("characters").select("portrait_path").eq("id", data.characterId).maybeSingle();
    const path = found.data?.portrait_path;
    if (!path) return { url: null };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const signed = await supabaseAdmin.storage.from(BUCKET).createSignedUrl(path, 60 * 60);
    return { url: signed.data?.signedUrl ?? null };
  });
