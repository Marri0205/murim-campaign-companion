// Solo play with the AI Dungeon Master: shared shapes and limits (safe to import in the browser).
export type SoloMessage = { role: "player" | "dm"; text: string };

/** Turns a player may take with the AI Dungeon Master each day, across all their characters. */
export const SOLO_DAILY_TURNS = 60;
/** How much of the conversation the AI rereads each turn. */
export const SOLO_MEMORY = 24;
export const SOLO_MAX_STORED = 400;

export function toSoloMessages(value: unknown): SoloMessage[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((v) => {
    if (typeof v !== "object" || v === null) return [];
    const o = v as Record<string, unknown>;
    const text = typeof o["text"] === "string" ? o["text"] : "";
    if (!text) return [];
    return [{ role: o["role"] === "player" ? ("player" as const) : ("dm" as const), text }];
  });
}

/** Whether a player may take another turn today. */
export function soloTurnsLeft(usedToday: number) {
  return Math.max(0, SOLO_DAILY_TURNS - Math.max(0, usedToday));
}
