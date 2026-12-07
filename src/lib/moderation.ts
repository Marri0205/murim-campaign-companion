// What a flagged picture costs its uploader. Pure functions only; the strikes themselves are written
// server-side (src/lib/portrait.functions.ts), never from the browser.

export type StrikeKind = "inappropriate" | "pornography";
/** `days` null with `permanent` false means: flagged and taken down, no ban this time. */
export type Ban = { days: number | null; permanent: boolean };

/** Any flagged picture, by how many times this player has been flagged: warning, a day, a week, a month, a year, then for life. */
const LADDER: readonly (number | null)[] = [null, 1, 7, 30, 365];
/** Pornography, by how many times: a week, a year, then for life. */
const PORN_LADDER: readonly number[] = [7, 365];

const step = (ladder: readonly (number | null)[], offence: number): Ban =>
  offence > ladder.length ? { days: null, permanent: true } : { days: ladder[offence - 1] ?? null, permanent: false };
const weight = (b: Ban) => (b.permanent ? Infinity : (b.days ?? 0));

/**
 * The ban for a new strike, given how many strikes of any kind and how many pornography strikes the player
 * already has. Pornography follows its own harsher steps and never earns less than the ordinary ones.
 */
export function banFor(kind: StrikeKind, priorStrikes: number, priorPornography: number): Ban {
  const usual = step(LADDER, Math.max(0, priorStrikes) + 1);
  if (kind !== "pornography") return usual;
  const porn = step(PORN_LADDER, Math.max(0, priorPornography) + 1);
  return weight(porn) >= weight(usual) ? porn : usual;
}

export function banLabel(b: Ban) {
  if (b.permanent) return "banned for life";
  if (b.days === null) return "not banned this time";
  return b.days === 1 ? "banned for a day" : b.days === 7 ? "banned for a week" : b.days === 30 ? "banned for a month" : b.days === 365 ? "banned for a year" : `banned for ${b.days} days`;
}
