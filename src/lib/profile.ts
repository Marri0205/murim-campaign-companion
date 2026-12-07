// Who a character is (bio) and what state their body is in (condition). Pure functions only.
// Both are the player's to write, except death: inside a campaign only the Dungeon Master marks a character
// dead or alive (guard_character_update), and a dead character is frozen for its player there.

export type Bio = {
  age: string;
  birthday: string;
  gender: string;
  personality: string;
  flaws: string;
  motivations: string;
  /** Names earned in play, besides the one currently worn (`characters.title`). */
  titles: string[];
  achievements: string[];
};

export const EFFECT_KINDS = [
  { key: "buff", label: "Buff" },
  { key: "debuff", label: "Debuff" },
  { key: "status", label: "Status effect" },
] as const;
export type EffectKind = (typeof EFFECT_KINDS)[number]["key"];
export type Injury = { id: string; name: string; note: string };
export type Effect = { id: string; name: string; kind: EffectKind; note: string };
export type DeathSaves = { successes: number; failures: number };
export type Condition = { injuries: Injury[]; effects: Effect[]; dead: boolean; death_note: string; saves: DeathSaves; /** Armor Class added for a while by a technique. */ tempAc: number };

export const MAX_LIST = 40;
const rec = (raw: unknown): Record<string, unknown> => (raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {});
const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const tally = (v: unknown) => Math.min(3, Math.max(0, Math.floor(Number(v) || 0)));
const names = (v: unknown) => (Array.isArray(v) ? v.map((x) => str(x, 80).trim()).filter(Boolean).slice(0, MAX_LIST) : []);

/** Read the saved biography, dropping anything malformed. */
export function toBio(raw: unknown): Bio {
  const o = rec(raw);
  return {
    age: str(o["age"], 40),
    birthday: str(o["birthday"], 40),
    gender: str(o["gender"], 40),
    personality: str(o["personality"], 2000),
    flaws: str(o["flaws"], 2000),
    motivations: str(o["motivations"], 2000),
    titles: names(o["titles"]),
    achievements: names(o["achievements"]),
  };
}

/** Read the saved injuries, effects and death, dropping anything malformed. */
export function toCondition(raw: unknown): Condition {
  const o = rec(raw);
  const rows = (v: unknown) =>
    (Array.isArray(v) ? v : []).flatMap((x: unknown) => {
      const r = rec(x);
      const id = str(r["id"], 60);
      const name = str(r["name"], 80).trim();
      return id && name ? [{ id, name, note: str(r["note"], 300), kind: r["kind"] }] : [];
    }).slice(0, MAX_LIST);
  return {
    injuries: rows(o["injuries"]).map(({ id, name, note }) => ({ id, name, note })),
    effects: rows(o["effects"]).map(({ id, name, note, kind }) => ({ id, name, note, kind: EFFECT_KINDS.find((k) => k.key === kind)?.key ?? "status" })),
    tempAc: Math.min(99, Math.max(0, Math.floor(Number(o["tempAc"]) || 0))),
    dead: o["dead"] === true,
    death_note: str(o["death_note"], 300),
    saves: { successes: tally(rec(o["saves"])["successes"]), failures: tally(rec(o["saves"])["failures"]) },
  };
}

/**
 * A dead character can no longer be changed by its player; whoever may change its statistics (the Dungeon
 * Master, or the owner outside any campaign) still can, which is how it is brought back.
 */
export function frozenByDeath(condition: unknown, canEditCore: boolean) {
  return toCondition(condition).dead && !canEditCore;
}

export type DeathSaveOutcome = "success" | "failure" | "two-failures" | "back-up";
/**
 * One death saving throw as in fifth edition, rolled at 0 health: 10 or more is a success, less a failure,
 * a natural 1 counts as two failures and a natural 20 puts the character back on their feet with 1 health.
 * Three successes make them stable; three failures leave their fate to the Dungeon Master.
 */
export function deathSave(saves: DeathSaves, d20: number): { saves: DeathSaves; outcome: DeathSaveOutcome } {
  if (d20 >= 20) return { saves: { successes: 0, failures: 0 }, outcome: "back-up" };
  if (d20 >= 10) return { saves: { ...saves, successes: Math.min(3, saves.successes + 1) }, outcome: "success" };
  const lost = d20 <= 1 ? 2 : 1;
  return { saves: { ...saves, failures: Math.min(3, saves.failures + lost) }, outcome: lost === 2 ? "two-failures" : "failure" };
}
/** Where the death saves stand: still rolling, stable, or three failures (the Dungeon Master decides). */
export function deathSaveState(saves: DeathSaves): "rolling" | "stable" | "failed" {
  return saves.failures >= 3 ? "failed" : saves.successes >= 3 ? "stable" : "rolling";
}
