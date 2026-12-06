import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { MAP_COLS, MAP_ROWS, type GeneratedWorld } from "@/lib/world";

const input = z.object({
  campaignId: z.string().uuid(),
  kind: z.enum(["map", "npcs"]),
  prompt: z.string().trim().max(600),
});

const npcSchema = z.object({
  name: z.string(),
  role: z.string(),
  personality: z.string(),
  thoughts: z.string(),
  secret: z.string(),
  x: z.number(),
  y: z.number(),
});
const worldSchema = z.object({
  name: z.string(),
  description: z.string(),
  rows: z.array(z.string()),
  npcs: z.array(npcSchema).max(12),
});

const JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["name", "description", "rows", "npcs"],
  properties: {
    name: { type: "string" },
    description: { type: "string" },
    rows: { type: "array", items: { type: "string" } },
    npcs: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "role", "personality", "thoughts", "secret", "x", "y"],
        properties: {
          name: { type: "string" },
          role: { type: "string" },
          personality: { type: "string" },
          thoughts: { type: "string" },
          secret: { type: "string" },
          x: { type: "integer" },
          y: { type: "integer" },
        },
      },
    },
  },
};

const MAP_RULES = `Design a tabletop RPG battle map as a grid of exactly ${MAP_ROWS} rows, each exactly ${MAP_COLS} characters.
Use only these characters: "." open ground, "#" wall, "+" indoor floor, "D" door, "=" road or bridge, "~" water, "T" forest, "^" rock or cliff.
Make it a believable, playable space: enclosed rooms have walls with at least one door, areas connect, and there is open space to move.
Also invent 3 to 6 NPCs that belong in this place. Give each a position (x from 0 to ${MAP_COLS - 1}, y from 0 to ${MAP_ROWS - 1}) on a walkable tile.`;

const NPC_RULES = `Invent 4 NPCs for this tabletop RPG campaign. Return "rows" as an empty array, "name" as a short group label and "description" as one sentence. Set x and y to 0.`;

const NPC_STYLE = `For every NPC: "role" is their place in the world, "personality" is two short sentences, "thoughts" is what they are privately thinking right now in the first person, and "secret" is something they hide from the players.`;

type Result = { ok: true; world: GeneratedWorld } | { ok: false; error: string };

/** The Dungeon Master's AI helper: drafts a map with its NPCs, or a group of NPCs. */
export const generateWorld = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => input.parse(d))
  .handler(async ({ data, context }): Promise<Result> => {
    const campaign = await context.supabase
      .from("campaigns")
      .select("name, description, dm_id")
      .eq("id", data.campaignId)
      .maybeSingle();
    if (!campaign.data || campaign.data.dm_id !== context.userId) {
      return { ok: false, error: "Only this campaign's Dungeon Master can use the AI helper." };
    }

    const { streamResponse, GatewayError } = await import("@lovable.dev/ai-gateway");
    try {
      const stream = await streamResponse({
        model: "openai/gpt-6.1-sol",
        instructions: `You are a game master's assistant for a dark wuxia / murim tabletop RPG, unless the request names another setting. ${data.kind === "map" ? MAP_RULES : NPC_RULES} ${NPC_STYLE}`,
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
