import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { toLandmarks } from "@/lib/base-maps";
import { SKILLS } from "@/lib/game";
import { TERRAIN, mapSize, type GeneratedWorld } from "@/lib/world";

const input = z.object({
  campaignId: z.string().uuid(),
  kind: z.enum(["map", "npcs", "secrets", "loot"]),
  prompt: z.string().trim().max(600),
  size: z.enum(["standard", "detailed"]).default("standard"),
  /** For "loot": the NPC whose belongings to invent. */
  npcId: z.string().uuid().optional(),
});

const itemSchema = z.object({
  name: z.string(),
  kind: z.string(),
  qty: z.number(),
  weight: z.number(),
  description: z.string(),
});
const npcSchema = z.object({
  name: z.string(),
  role: z.string(),
  personality: z.string(),
  thoughts: z.string(),
  secret: z.string(),
  x: z.number(),
  y: z.number(),
  items: z.array(itemSchema).max(12),
});
const secretSchema = z.object({
  title: z.string(),
  detail: z.string(),
  skill: z.string(),
  dc: z.number(),
  x: z.number(),
  y: z.number(),
});
const worldSchema = z.object({
  name: z.string(),
  description: z.string(),
  rows: z.array(z.string()),
  npcs: z.array(npcSchema).max(12),
  secrets: z.array(secretSchema).max(12),
});

const object = (properties: Record<string, unknown>) => ({
  type: "object",
  additionalProperties: false,
  required: Object.keys(properties),
  properties,
});
const str = { type: "string" };
const int = { type: "integer" };
const JSON_SCHEMA = object({
  name: str,
  description: str,
  rows: { type: "array", items: str },
  npcs: {
    type: "array",
    items: object({
      name: str,
      role: str,
      personality: str,
      thoughts: str,
      secret: str,
      x: int,
      y: int,
      items: { type: "array", items: object({ name: str, kind: str, qty: int, weight: { type: "number" }, description: str }) },
    }),
  },
  secrets: { type: "array", items: object({ title: str, detail: str, skill: str, dc: int, x: int, y: int }) },
});

const LEGEND = TERRAIN.map((t) => `"${t.char}" ${t.label.toLowerCase()}`).join(", ");
const SKILL_LIST = SKILLS.map((s) => s.key).join(", ");

const ITEM_STYLE = `Every NPC carries 2 to 5 "items" that fit who they are and could be dropped or looted: "kind" is "item", "equipment" or "treasure"; "weight" is pounds for one unit (a dagger 1, a sword 3, armour 20 to 60, a coin pouch 0.5); "qty" is how many; "description" is one short sentence.`;
const NPC_STYLE = `For every NPC: "role" is their place in the world, "personality" is two short sentences, "thoughts" is what they are privately thinking right now in the first person, and "secret" is something they hide from the players. ${ITEM_STYLE}`;
const SECRET_STYLE = `"secrets" are hidden things a character might notice with a skill check: a concealed door, tracks, a trap, a hidden cache, a lie in a ledger, a lingering aura. For each: "title" is a few words, "detail" is what the character learns in one or two sentences, "skill" is one of ${SKILL_LIST}, "dc" is the difficulty from 8 (easy) to 22 (very hard), and x, y is the tile where it is.`;

function rulesFor(kind: z.infer<typeof input>["kind"], cols: number, rows: number, extra: string) {
  const bounds = `x from 0 to ${cols - 1}, y from 0 to ${rows - 1}`;
  if (kind === "map") {
    return `Design a tabletop RPG battle map as a grid of exactly ${rows} rows, each exactly ${cols} characters.
Use only these characters: ${LEGEND}.
Make it a believable, playable space with real detail: enclosed rooms have walls with at least one door, areas connect, furniture and features sit where they would be, and there is open space to move.
Also invent 3 to 6 NPCs that belong in this place. Give each a position (${bounds}) on a walkable tile.
Also invent 3 to 6 secrets hidden in this place (${bounds}). ${SECRET_STYLE} ${NPC_STYLE}`;
  }
  if (kind === "secrets") {
    return `Here is an existing tabletop RPG map, one row per line (${LEGEND}):
${extra}
Invent 4 to 6 secrets hidden in this place, each on a tile that makes sense (${bounds}). ${SECRET_STYLE}
Return "rows" and "npcs" as empty arrays, "name" as a short label and "description" as one sentence.`;
  }
  if (kind === "loot") {
    return `Invent what this one NPC carries. ${extra}
Return exactly one entry in "npcs" that repeats their name, role, personality, thoughts and secret, with x and y 0. ${ITEM_STYLE}
Return "rows" and "secrets" as empty arrays, "name" as the NPC's name and "description" as one sentence.`;
  }
  return `Invent 4 NPCs for this tabletop RPG campaign. Return "rows" and "secrets" as empty arrays, "name" as a short group label and "description" as one sentence. Set x and y to 0. ${NPC_STYLE}`;
}

type Result = { ok: true; world: GeneratedWorld } | { ok: false; error: string };

/** The Dungeon Master's AI helper: drafts a map with its NPCs and secrets, a group of NPCs, hidden things, or an NPC's belongings. */
export const generateWorld = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => input.parse(d))
  .handler(async ({ data, context }): Promise<Result> => {
    const campaign = await context.supabase
      .from("campaigns")
      .select("name, description, dm_id, system_id")
      .eq("id", data.campaignId)
      .maybeSingle();
    if (!campaign.data || campaign.data.dm_id !== context.userId) {
      return { ok: false, error: "Only this campaign's Dungeon Master can use the AI helper." };
    }

    const size = mapSize(data.size);
    let cols: number = size.cols;
    let rows: number = size.rows;
    let extra = "";
    if (data.kind === "secrets") {
      const map = await context.supabase.from("campaign_maps").select("cols, rows, tiles").eq("campaign_id", data.campaignId).maybeSingle();
      if (!map.data?.tiles) return { ok: false, error: "Draw or generate a map first, then ask for hidden things." };
      const drawn = map.data;
      cols = drawn.cols;
      rows = drawn.rows;
      extra = Array.from({ length: drawn.rows }, (_, r) => drawn.tiles.slice(r * drawn.cols, (r + 1) * drawn.cols)).join("\n");
    }
    if (data.kind === "loot") {
      const npc = data.npcId
        ? await context.supabase.from("npcs").select("name, role, personality, secret").eq("id", data.npcId).eq("campaign_id", data.campaignId).maybeSingle()
        : null;
      if (!npc?.data) return { ok: false, error: "That NPC could not be found." };
      extra = `Name: ${npc.data.name}. Role: ${npc.data.role}. Personality: ${npc.data.personality}. Secret: ${npc.data.secret}.`;
    }

    const system = campaign.data.system_id
      ? await context.supabase.from("game_systems").select("name, description").eq("id", campaign.data.system_id).maybeSingle()
      : null;
    const setting = system?.data
      ? `the tabletop RPG "${system.data.name}" (${system.data.description.slice(0, 300)}); stay inside that setting and never bring in other settings`
      : "a dark wuxia / murim tabletop RPG";

    const { streamResponse, GatewayError } = await import("@lovable.dev/ai-gateway");
    try {
      const stream = await streamResponse({
        model: "openai/gpt-6.1-sol",
        instructions: `You are a game master's assistant for ${setting}. ${rulesFor(data.kind, cols, rows, extra)}`,
        input: [
          {
            role: "user",
            content: `Campaign: ${campaign.data.name}. ${campaign.data.description}\nRequest: ${data.prompt || "Surprise me with something fitting."}`,
          },
        ],
        text: { format: { type: "json_schema", name: "world", schema: JSON_SCHEMA, strict: true } },
      });
      let text = "";
      for await (const event of stream) {
        if (event.type === "response.output_text.delta") text += event.delta;
      }
      const world = worldSchema.parse(JSON.parse(text));
      return { ok: true, world };
    } catch (error) {
      if (error instanceof GatewayError) {
        console.error("AI helper failed", error.code, error.httpStatus);
        if (error.httpStatus === 402) return { ok: false, error: "The AI helper is out of credits. Add AI credits to the workspace and try again." };
        if (error.httpStatus === 429) return { ok: false, error: "The AI helper is busy. Wait a moment and try again." };
        return { ok: false, error: "The AI helper could not finish that request." };
      }
      console.error("AI helper returned an unreadable answer", error);
      return { ok: false, error: "The AI helper gave an answer that could not be used. Try again." };
    }
  });

const openingInput = z.object({
  campaignId: z.string().uuid(),
  /** How the Dungeon Master wants the party to come together. */
  prompt: z.string().trim().max(800),
});
const openingSchema = z.object({
  title: z.string(),
  story: z.string(),
  starts: z.array(z.object({ characterId: z.string(), x: z.number(), y: z.number() })).max(40),
});
const OPENING_JSON = object({
  title: str,
  story: str,
  starts: { type: "array", items: object({ characterId: str, x: int, y: int }) },
});

type Opening = { ok: true; title: string; story: string; starts: { characterId: string; x: number; y: number }[] } | { ok: false; error: string };

/**
 * The Dungeon Master's AI helper for the first session: writes the opening chapter and says where on the
 * map each character begins, from how the Dungeon Master wants them to come together.
 */
export const generateOpening = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => openingInput.parse(d))
  .handler(async ({ data, context }): Promise<Opening> => {
    const campaign = await context.supabase.from("campaigns").select("name, description, dm_id, system_id").eq("id", data.campaignId).maybeSingle();
    if (!campaign.data || campaign.data.dm_id !== context.userId) {
      return { ok: false, error: "Only this campaign's Dungeon Master can use the AI helper." };
    }
    const [party, map, systems] = await Promise.all([
      context.supabase.from("characters").select("id, name, title, race, martial_path, system_id, backstory").eq("campaign_id", data.campaignId),
      context.supabase.from("campaign_maps").select("name, description, cols, rows, tiles, landmarks").eq("campaign_id", data.campaignId).maybeSingle(),
      context.supabase.from("game_systems").select("id, name"),
    ]);
    const characters = party.data ?? [];
    if (characters.length === 0) return { ok: false, error: "No characters have joined this campaign yet." };
    const drawn = map.data;
    if (!drawn?.tiles) return { ok: false, error: "Load or draw a map first, so the party has somewhere to start." };

    const gameOf = (systemId: string | null) => systems.data?.find((s) => s.id === systemId)?.name ?? "Murim: King of Assassins";
    const places = toLandmarks(drawn.landmarks, drawn.cols, drawn.rows);
    const grid = Array.from({ length: drawn.rows }, (_, r) => drawn.tiles.slice(r * drawn.cols, (r + 1) * drawn.cols)).join("\n");
    const brief = [
      `Campaign: ${campaign.data.name}. ${campaign.data.description}`,
      `Game: ${gameOf(campaign.data.system_id)}`,
      `Map: ${drawn.name}. ${drawn.description}`,
      `Named places (x, y): ${places.length > 0 ? places.map((l) => `${l.name} (${l.x}, ${l.y})`).join("; ") : "none"}`,
      `Map grid, one row per line (${LEGEND}):\n${grid}`,
      `Characters:\n${characters
        .map((c) => `- id ${c.id}: ${c.name}${c.title ? `, "${c.title}"` : ""}${c.race ? `, ${c.race}` : ""}${c.system_id ? "" : `, ${c.martial_path} path`}. ${c.backstory.slice(0, 400)}`)
        .join("\n")}`,
      `How the Dungeon Master wants them to come together: ${data.prompt || "Decide something fitting."}`,
    ].join("\n\n");

    const { streamResponse, GatewayError } = await import("@lovable.dev/ai-gateway");
    try {
      const stream = await streamResponse({
        model: "openai/gpt-6.1-sol",
        instructions: `You are a game master's assistant. Write the opening chapter of a tabletop RPG campaign for the Dungeon Master to read aloud, faithful to the game's setting and to its original source where it has one.
"title" is a short chapter title. "story" is 3 to 5 paragraphs in the second person plural, naming every character, set in the named places of this map, following how the Dungeon Master wants the party to come together, and ending on a moment where the players must act.
"starts" has exactly one entry per character, using the character's id exactly as given, with the x and y of the walkable tile where that character begins (x from 0 to ${drawn.cols - 1}, y from 0 to ${drawn.rows - 1}). Put characters who begin together on neighbouring tiles and characters who begin apart at the places the story gives them. Never use a wall, water, rock or fire tile.`,
        input: [{ role: "user", content: brief }],
        text: { format: { type: "json_schema", name: "opening", schema: OPENING_JSON, strict: true } },
      });
      let text = "";
      for await (const event of stream) {
        if (event.type === "response.output_text.delta") text += event.delta;
      }
      const opening = openingSchema.parse(JSON.parse(text));
      const known = new Set(characters.map((c) => c.id));
      return {
        ok: true,
        title: opening.title.trim().slice(0, 120) || "The Opening",
        story: opening.story.trim().slice(0, 20000),
        starts: opening.starts.filter((s) => known.has(s.characterId)).map((s) => ({ characterId: s.characterId, x: Math.round(s.x), y: Math.round(s.y) })),
      };
    } catch (error) {
      if (error instanceof GatewayError) {
        console.error("AI opening failed", error.code, error.httpStatus);
        if (error.httpStatus === 402) return { ok: false, error: "The AI helper is out of credits. Add AI credits to the workspace and try again." };
        if (error.httpStatus === 429) return { ok: false, error: "The AI helper is busy. Wait a moment and try again." };
        return { ok: false, error: "The AI helper could not finish that request." };
      }
      console.error("AI opening returned an unreadable answer", error);
      return { ok: false, error: "The AI helper gave an answer that could not be used. Try again." };
    }
  });


const reactInput = z.object({ campaignId: z.string().uuid(), npcId: z.string().uuid(), situation: z.string().trim().max(600) });
const reactSchema = z.object({ attitude: z.string(), action: z.string() });
const REACT_JSON = {
  type: "object",
  additionalProperties: false,
  required: ["attitude", "action"],
  properties: {
    attitude: { type: "string", enum: ["very_hostile", "hostile", "wary", "neutral", "friendly", "very_friendly"] },
    action: { type: "string" },
  },
};

/** Dungeon Master only: an NPC that acts on its own decides how it feels about the party and what it does in a situation. */
export const npcReact = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => reactInput.parse(d))
  .handler(async ({ data, context }): Promise<{ ok: true; attitude: string; action: string } | { ok: false; error: string }> => {
    const campaign = await context.supabase.from("campaigns").select("name, description, dm_id, system_id").eq("id", data.campaignId).maybeSingle();
    if (!campaign.data || campaign.data.dm_id !== context.userId) return { ok: false, error: "Only this campaign's Dungeon Master can use the AI helper." };
    const npc = await context.supabase.from("npcs").select("name, role, personality, thoughts, secret, sheet").eq("id", data.npcId).eq("campaign_id", data.campaignId).maybeSingle();
    if (!npc.data) return { ok: false, error: "That NPC could not be found." };
    const system = campaign.data.system_id
      ? await context.supabase.from("game_systems").select("name, description").eq("id", campaign.data.system_id).maybeSingle()
      : null;
    const setting = system?.data ? `the tabletop RPG "${system.data.name}"; stay inside that setting and never bring in other settings` : "a dark wuxia / murim tabletop RPG";
    const sheet = npc.data.sheet && typeof npc.data.sheet === "object" && !Array.isArray(npc.data.sheet) ? (npc.data.sheet as Record<string, unknown>) : {};

    const { streamResponse, GatewayError } = await import("@lovable.dev/ai-gateway");
    try {
      const stream = await streamResponse({
        model: "openai/gpt-6.1-sol",
        instructions: `You play one non-player character in ${setting}. The character decides for itself; nobody controls it. Given who it is and what is happening, choose "attitude": how it now feels about the party (it may be very hostile or very friendly when the situation calls for it, and may stay as it was). "action" is two or three sentences, in the third person, saying what it does and says right now, true to its personality, thoughts and secret without revealing the secret outright.`,
        input: [
          {
            role: "user",
            content: `Campaign: ${campaign.data.name}. ${campaign.data.description.slice(0, 400)}\nNPC: ${npc.data.name}, ${npc.data.role}. Personality: ${npc.data.personality}. Thinking: ${npc.data.thoughts}. Secret: ${npc.data.secret}. Attitude until now: ${String(sheet["attitude"] ?? "neutral")}.\nSituation: ${data.situation || "The party has just come across this character."}`,
          },
        ],
        text: { format: { type: "json_schema", name: "reaction", schema: REACT_JSON, strict: true } },
      });
      let text = "";
      for await (const event of stream) {
        if (event.type === "response.output_text.delta") text += event.delta;
      }
      const out = reactSchema.parse(JSON.parse(text));
      return { ok: true, attitude: out.attitude, action: out.action.trim().slice(0, 600) };
    } catch (error) {
      if (error instanceof GatewayError) {
        console.error("AI NPC reaction failed", error.code, error.httpStatus);
        if (error.httpStatus === 402) return { ok: false, error: "The AI helper is out of credits. Add AI credits to the workspace and try again." };
        if (error.httpStatus === 429) return { ok: false, error: "The AI helper is busy. Wait a moment and try again." };
        return { ok: false, error: "The AI helper could not finish that request." };
      }
      console.error("AI NPC reaction returned an unreadable answer", error);
      return { ok: false, error: "The AI helper gave an answer that could not be used. Try again." };
    }
  });
