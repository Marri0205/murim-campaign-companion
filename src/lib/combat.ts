// Turns and initiative: who acts in what order, whose turn it is and what ending a turn does. Pure functions.
// The database function `end_turn` applies the same order, so only the Dungeon Master or the acting player can end a turn.

export type Fighter = { id: string; initiative: number; created_at: string };

/** Highest initiative acts first; on a tie, whoever joined the battle first. */
export function turnOrder<T extends Fighter>(list: readonly T[]): T[] {
  return [...list].sort((a, b) => b.initiative - a.initiative || a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
}

/** Who is acting and who comes after; nobody is acting until the first turn begins. */
export function turnState<T extends Fighter>(list: readonly T[], turnId: string | null) {
  const order = turnOrder(list);
  const index = order.findIndex((f) => f.id === turnId);
  const current = index >= 0 ? order[index] : undefined;
  const next = order.length === 0 ? undefined : order[(index + 1) % order.length];
  return { order, current, next };
}

/** Ending a turn passes it down the order; after the last fighter a new round begins with the first. */
export function endTurn<T extends Fighter>(list: readonly T[], turnId: string | null, round: number) {
  const order = turnOrder(list);
  if (order.length === 0) return { turn: null, round };
  const index = order.findIndex((f) => f.id === turnId);
  if (index < 0) return { turn: order[0]?.id ?? null, round };
  const last = index + 1 >= order.length;
  return { turn: order[last ? 0 : index + 1]?.id ?? null, round: round + (last ? 1 : 0) };
}
