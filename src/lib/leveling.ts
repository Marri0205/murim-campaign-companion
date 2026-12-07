// Levelling up: what it costs in EXP and what it gives, per game. Pure functions only.
// Murim alone cultivates (12 realms, each Early/Middle/Late/Peak); every other game keeps its own power system.
import { MAX_HP_CAP, MAX_KI_CAP, REALMS, STAGES, clamp, realmLabel } from "@/lib/game";
import { toGrowth, type Growth } from "@/lib/growth";

/** Highest plain level; the cost of the last ones already nears the EXP cap. */
export const MAX_LEVEL = 40;
export const MAX_DND_LEVEL = 20;
/** Each level asks for half as much EXP again as the one before. */
export const LEVEL_COST_GROWTH = 1.5;
/** Each realm asks three times the EXP of the realm before. */
export const REALM_COST_GROWTH = 3;
/** Within a realm: Early to Middle, Middle to Late, Late to Peak, and Peak into the next realm. */
const STAGE_WEIGHT = [1, 1.5, 2, 2.75] as const;

/** EXP needed to leave this level for the next one: 100, 150, 225, 338... */
export function expToNextLevel(level: number) {
  return Math.round(100 * LEVEL_COST_GROWTH ** (Math.max(1, Math.floor(level)) - 1));
}

/** EXP needed to break through from this cultivation stage to the next: every stage and every realm is harder. */
export function cultivationCost(realm: number, stage: number) {
  const r = clamp(Math.floor(realm), 1, REALMS.length);
  const s = clamp(Math.floor(stage), 1, STAGES.length);
  return Math.round(100 * REALM_COST_GROWTH ** (r - 1) * (STAGE_WEIGHT[s - 1] ?? 1));
}

type Sheet = { realm: number; stage: number; power: number; hp: number; max_hp: number; ki: number; max_ki: number; growth: unknown };
export type LevelPatch = Partial<Pick<Sheet, "realm" | "stage" | "power" | "hp" | "max_hp" | "ki" | "max_ki">> & { growth: Growth };
export type LevelPlan = {
  /** "Cultivation" in Murim, "Level" elsewhere. */
  title: string;
  /** Where the character stands now, e.g. "Level 3" or "Third-Rate Warrior · Early". */
  now: string;
  /** What the next step is, or null at the very top. */
  next: string | null;
  /** EXP the next step costs. */
  cost: number;
  exp: number;
  ready: boolean;
  /** What changes when the step is taken; null when it cannot be taken yet. */
  patch: LevelPatch | null;
  /** What the step gives, in words. */
  gives: string;
};

/**
 * The next step up for a character of the given game. `conMod` is the modifier of the stat that plays
 * Constitution, used where a level gives hit points.
 */
export function levelPlan(theme: string | null | undefined, c: Sheet, conMod = 0): LevelPlan {
  const g = toGrowth(c.growth);
  const done = (cost: number, change: Omit<LevelPatch, "growth">, level = g.level): LevelPatch | null =>
    g.exp >= cost ? { ...change, growth: { ...g, exp: g.exp - cost, level } } : null;

  if ((theme ?? "murim") === "murim") {
    const realm = clamp(c.realm, 1, REALMS.length);
    const stage = clamp(c.stage, 1, STAGES.length);
    const top = realm === REALMS.length && stage === STAGES.length;
    const cost = cultivationCost(realm, stage);
    const to = stage === STAGES.length ? { realm: realm + 1, stage: 1 } : { realm, stage: stage + 1 };
    const patch = top ? null : done(cost, to);
    return {
      title: "Cultivation",
      now: realmLabel(realm, stage),
      next: top ? null : realmLabel(to.realm, to.stage),
      cost,
      exp: g.exp,
      ready: patch !== null,
      patch,
      gives: stage === STAGES.length ? "A breakthrough into the next realm." : "The next stage of this realm.",
    };
  }

  if (theme === "dnd5e") {
    const level = clamp(Math.floor(Number(c.power)) || 1, 1, MAX_DND_LEVEL);
    const top = level >= MAX_DND_LEVEL;
    const cost = expToNextLevel(level);
    const patch = top ? null : done(cost, { power: level + 1 });
    return { title: "Level", now: `Level ${level}`, next: top ? null : `Level ${level + 1}`, cost, exp: g.exp, ready: patch !== null, patch, gives: "One more hit die; the proficiency bonus rises every four levels." };
  }

  const top = g.level >= MAX_LEVEL;
  const cost = expToNextLevel(g.level);
  const hpGain = Math.max(1, 5 + conMod);
  const kiGain = 2;
  const max_hp = Math.min(MAX_HP_CAP, c.max_hp + hpGain);
  const max_ki = Math.min(MAX_KI_CAP, c.max_ki + kiGain);
  const patch = top
    ? null
    : done(cost, { max_hp, hp: Math.min(max_hp, c.hp + hpGain), max_ki, ki: Math.min(max_ki, c.ki + kiGain) }, g.level + 1);
  return {
    title: "Level",
    now: `Level ${g.level}`,
    next: top ? null : `Level ${g.level + 1}`,
    cost,
    exp: g.exp,
    ready: patch !== null,
    patch,
    gives: `+${hpGain} maximum health and +${kiGain} maximum energy.`,
  };
}
