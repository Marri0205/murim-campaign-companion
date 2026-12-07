// Progress a player adds to their own character inside a campaign waits for the Dungeon Master: it shows on the
// sheet at once, and goes back if it is not approved in time. Pure functions only.

/** How long the Dungeon Master has to approve before the amount goes back. */
export const CLAIM_MINUTES = 60;
/** How often the Dungeon Master is reminded while something waits. */
export const ALERT_MINUTES = 5;
/** How many requests one character may have waiting at once. */
export const MAX_OPEN_CLAIMS = 5;

export type ClaimLike = { status: string; expires_at: string; amount: number };
export type ClaimState = "waiting" | "approved" | "refused" | "expired";

/** Where a request stands: one nobody answered in time has gone back, whatever its saved status says. */
export function claimState(c: Pick<ClaimLike, "status" | "expires_at">, now: number): ClaimState {
  if (c.status === "approved") return "approved";
  if (c.status === "refused") return "refused";
  return new Date(c.expires_at).getTime() > now ? "waiting" : "expired";
}

/** Whole minutes left before a waiting request goes back (never below 0). */
export function minutesLeft(c: Pick<ClaimLike, "expires_at">, now: number) {
  return Math.max(0, Math.ceil((new Date(c.expires_at).getTime() - now) / 60_000));
}

/** What is shown on the sheet on top of the approved amount: everything still waiting. */
export function waitingTotal(claims: readonly ClaimLike[], now: number) {
  return claims.reduce((sum, c) => sum + (claimState(c, now) === "waiting" ? c.amount : 0), 0);
}

/** The Dungeon Master is alerted when a new request arrives, and again every five minutes while any still waits. */
export function alertDue(lastAlertAt: number | null, now: number, hasUnseen: boolean, waiting: number) {
  if (waiting === 0) return false;
  return hasUnseen || lastAlertAt === null || now - lastAlertAt >= ALERT_MINUTES * 60_000;
}
