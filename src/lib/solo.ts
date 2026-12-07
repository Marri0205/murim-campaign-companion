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

/** Solo play is paid for with a monthly pass, so the AI's cost is covered by the people who use it. */
export const SOLO_PASS_PRICE = "solo_pass_monthly";
/** Shown beside every button that opens checkout; keep equal to the price in the payment provider. */
export const SOLO_PASS_PRICE_LABEL = "$19.99";

export type SoloPass = { status: string; current_period_end: string | null };

/**
 * Whether a monthly pass lets its holder play right now. A cancelled pass keeps working
 * until the month already paid for runs out; a failed renewal keeps working while it is retried.
 */
export function soloPassActive(pass: SoloPass | null | undefined, now: Date = new Date()) {
  if (!pass) return false;
  const paidUntil = pass.current_period_end ? new Date(pass.current_period_end).getTime() : null;
  if (pass.status === "canceled") return paidUntil !== null && paidUntil > now.getTime();
  return pass.status === "active" || pass.status === "trialing" || pass.status === "past_due";
}

/**
 * Who may use the AI Dungeon Master. Being an admin is NOT enough: the only free ways in are
 * a solo code from the owner or the owner's personal approval (both recorded as a grant).
 */
export function soloAllowed(who: { owner: boolean; granted: boolean; pass: SoloPass | null | undefined }, now: Date = new Date()) {
  return who.owner || who.granted || soloPassActive(who.pass, now);
}

/**
 * Takes the gain the AI Dungeon Master decided out of its reply: a last line `[[GAIN: <number> | <reason>]]`.
 * The line never reaches the player, and the amount is capped at the largest amount of the standards.
 */
export function takeGain(reply: string, cap: number): { text: string; gain: { amount: number; what: string } | null } {
  const found = /\[\[GAIN:\s*(\d{1,9})\s*\|\s*([^\]]{1,80})\]\]/.exec(reply);
  const text = reply.replace(/\[\[GAIN:[^\]]*\]\]/g, "").trim();
  const amount = found ? Math.min(Math.max(1, Math.floor(cap)), Number(found[1])) : 0;
  const what = (found?.[2] ?? "").trim();
  return { text, gain: amount >= 1 && what ? { amount, what } : null };
}
