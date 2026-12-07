// Levelling up: what the next step needs and what it gives, per game. Pure functions only.
// Each game advances through its own measure and has one level: Murim cultivates with EXP (12 realms, each
// Early/Middle/Late/Peak), Dragon Ball levels when its power level (raised by every fight) is high enough,
// a Transformer when its power (Energon plus installed parts) is, and One Piece, D&D and custom games with EXP.
// The Dungeon Master may replace the amount the next step needs (`next_cost`); it applies to that one step.
import { MAX_HP_CAP, MAX_KI_CAP, REALMS, STAGES, clamp, realmLabel } from "@/lib/game";
import { EXP_FOR, addExp, toGrowth, type Growth } from "@/lib/growth";
import { POWER_MAX, transformerPower } from "@/lib/power";

/** Highest plain level; the cost of the last ones already nears the EXP cap. */
export const MAX_LEVEL = 40;
export const MAX_DND_LEVEL = 20;
/** Each level asks for half as much EXP again as the one before. */
export const LEVEL_COST_GROWTH = 1.5;
/** Each realm asks three times the EXP of the realm before. */
export const REALM_COST_GROWTH = 3;
/** Within a realm: Early to Middle, Middle to Late, Late to Peak, and Peak into the next realm. */
const STAGE_WEIGHT = [1, 1.5, 2, 2.75] as const;
/** A fight raises a Dragon Ball power level by a tenth, and by at least this much. */
export const FIGHT_POWER_RATE = 0.1;
export const FIGHT_POWER_MIN = 10;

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

/** Dragon Ball: the power level that lifts a fighter out of this level: 100, 1,000, 10,000... */
export function powerLevelNeeded(level: number) {
  return 100 * 10 ** (Math.max(1, Math.floor(level)) - 1);
}

/** Transformers: the power (Energon plus installed parts) that lifts a bot out of this level: 500, 1,500, 4,500... */
export function transformerPowerNeeded(level: number) {
  return 500 * 3 ** (Math.max(1, Math.floor(level)) - 1);
}

/** What one fight adds to a Dragon Ball power level. */
export function fightPowerGain(power: number) {
  return Math.max(FIGHT_POWER_MIN, Math.round(Math.max(0, power) * FIGHT_POWER_RATE));
}

type Sheet = {
  realm: number;
  stage: number;
  power: number;
  hp: number;
  max_hp: number;
  ki: number;
  max_ki: number;
  growth: unknown;
  /** The one level of every game but Murim (realm) and D&D (kept in `power`). */
  level?: number;
  /** Set by the Dungeon Master: what the next step needs instead of the usual amount. */
  next_cost?: number | null;
};
export type LevelPatch = Partial<Pick<Sheet, "realm" | "stage" | "power" | "hp" | "max_hp" | "ki" | "max_ki" | "level">> & { growth: Growth; next_cost: null };
export type LevelPlan = {
  /** "Cultivation" in Murim, "Level" elsewhere. */
  title: string;
  /** Where the character stands now, e.g. "Level 3" or "Third-Rate Warrior · Early". */
  now: string;
  /** What the next step is, or null at the very top. */
  next: string | null;
  /** What the step is measured in: "EXP", "Power Level" or "Power". */
  unit: string;
  /** EXP is spent by the step; a power is only reached. */
  spends: boolean;
  /** How much of the unit the next step needs. */
  cost: number;
  /** The Dungeon Master set that amount by hand. */
  custom: boolean;
  /** How much of the unit the character has. */
  have: number;
  ready: boolean;
  /** What changes when the step is taken; null when it cannot be taken yet. */
  patch: LevelPatch | null;
  /** What the step gives, in words. */
  gives: string;
  /** How this game's levelling works, in a sentence. */
  rule: string;
};

const needed = (c: Sheet, usual: number) => {
  const set = Math.floor(Number(c.next_cost) || 0);
  return set >= 1 ? { cost: Math.min(set, POWER_MAX), custom: true } : { cost: usual, custom: false };
};

/**
 * The next step up for a character of the given game. `conMod` is the modifier of the stat that plays
 * Constitution, used where a level gives hit points.
 */
export function levelPlan(theme: string | null | undefined, c: Sheet, conMod = 0): LevelPlan {
  const g = toGrowth(c.growth);
  const game = theme ?? "murim";
  const spend = (cost: number, change: Omit<LevelPatch, "growth" | "next_cost">): LevelPatch | null =>
    g.exp >= cost ? { ...change, growth: { ...g, exp: g.exp - cost }, next_cost: null } : null;

  if (game === "murim") {
    const realm = clamp(c.realm, 1, REALMS.length);
    const stage = clamp(c.stage, 1, STAGES.length);
    const top = realm === REALMS.length && stage === STAGES.length;
    const { cost, custom } = needed(c, cultivationCost(realm, stage));
    const to = stage === STAGES.length ? { realm: realm + 1, stage: 1 } : { realm, stage: stage + 1 };
    const patch = top ? null : spend(cost, to);
    return {
      title: "Cultivation",
      now: realmLabel(realm, stage),
      next: top ? null : realmLabel(to.realm, to.stage),
      unit: "EXP",
      spends: true,
      cost,
      custom,
      have: g.exp,
      ready: patch !== null,
      patch,
      gives: stage === STAGES.length ? "A breakthrough into the next realm." : "The next stage of this realm.",
      rule: "Twelve realms, each with Early, Middle, Late and Peak: every stage costs more EXP than the last and every realm three times the realm before.",
    };
  }

  if (game === "dnd5e") {
    const level = clamp(Math.floor(Number(c.power)) || 1, 1, MAX_DND_LEVEL);
    const top = level >= MAX_DND_LEVEL;
    const { cost, custom } = needed(c, expToNextLevel(level));
    const patch = top ? null : spend(cost, { power: level + 1 });
    return {
      title: "Level",
      now: `Level ${level}`,
      next: top ? null : `Level ${level + 1}`,
      unit: "EXP",
      spends: true,
      cost,
      custom,
      have: g.exp,
      ready: patch !== null,
      patch,
      gives: "One more hit die; the proficiency bonus rises every four levels.",
      rule: "Levels 1 to 20. Each level costs half as much EXP again as the one before.",
    };
  }

  const level = clamp(Math.floor(Number(c.level) || 1), 1, MAX_LEVEL);
  const hpGain = Math.max(1, 5 + conMod);
  const max_hp = Math.min(MAX_HP_CAP, c.max_hp + hpGain);
  const health = { max_hp, hp: Math.min(max_hp, c.hp + hpGain) };
  const now = `Level ${level}`;
  const next = `Level ${level + 1}`;

  if (game === "dragonball" || game === "transformers") {
    const saiyan = game === "dragonball";
    const have = saiyan ? Math.max(0, Math.floor(Number(c.power) || 0)) : transformerPower(c);
    const usual = saiyan ? powerLevelNeeded(level) : transformerPowerNeeded(level);
    const top = level >= MAX_LEVEL || usual > POWER_MAX;
    const { cost, custom } = needed(c, usual);
    const patch: LevelPatch | null = !top && have >= cost ? { ...health, level: level + 1, growth: g, next_cost: null } : null;
    return {
      title: "Level",
      now,
      next: top ? null : next,
      unit: saiyan ? "Power Level" : "Power",
      spends: false,
      cost,
      custom,
      have,
      ready: patch !== null,
      patch,
      gives: `+${hpGain} maximum health; the proficiency bonus rises every four levels.`,
      rule: saiyan
        ? "The power level is the level: every fight raises it by a tenth (at least 10), and each level needs ten times the power level of the one before."
        : "A Transformer levels by its power: the Energon it holds plus the parts built into its body. Each level needs three times the power of the one before.",
    };
  }

  const top = level >= MAX_LEVEL;
  const { cost, custom } = needed(c, expToNextLevel(level));
  const kiGain = 2;
  const max_ki = Math.min(MAX_KI_CAP, c.max_ki + kiGain);
  const patch = top ? null : spend(cost, { ...health, max_ki, ki: Math.min(max_ki, c.ki + kiGain), level: level + 1 });
  return {
    title: "Level",
    now,
    next: top ? null : next,
    unit: "EXP",
    spends: true,
    cost,
    custom,
    have: g.exp,
    ready: patch !== null,
    patch,
    gives: `+${hpGain} maximum health and +${kiGain} maximum energy; the proficiency bonus rises every four levels.`,
    rule: "Each level costs half as much EXP again as the one before.",
  };
}

type FightPatch = Partial<Omit<LevelPatch, "growth" | "next_cost">> & { growth?: Growth; next_cost?: null };

/**
 * What one finished fight changes, in every game: the fight raises that game's own measure (a Dragon Ball
 * power level, EXP everywhere else) and the level, or Murim's cultivation stage, rises with it as soon as the
 * measure is enough. Nobody has to spend anything by hand after a fight.
 */
export function afterFight(theme: string | null | undefined, c: Sheet, conMod = 0): FightPatch {
  const saiyan = theme === "dragonball";
  let out: FightPatch;
  if (saiyan) {
    const before = Math.max(0, Math.floor(Number(c.power) || 0));
    out = { power: Math.min(POWER_MAX, before + fightPowerGain(before)) };
  } else {
    out = { growth: addExp(toGrowth(c.growth), EXP_FOR.fight) };
  }
  let sheet: Sheet = { ...c, ...out };
  for (let i = 0; i < MAX_LEVEL; i++) {
    const step = levelPlan(theme, sheet, conMod).patch;
    if (!step) break;
    const { growth, ...rest } = step;
    // A power level is only reached, never spent, so a Dragon Ball fight leaves EXP alone.
    out = saiyan ? { ...out, ...rest } : { ...out, ...rest, growth };
    sheet = { ...sheet, ...rest, growth };
  }
  return out;
}

/** How each built-in game levels, for the home page and the help page. Keyed by the game's theme. */
export const LEVELING_GUIDE: Record<string, { title: string; body: string }> = {
  murim: { title: "Cultivation", body: "Fights, training and exploring give EXP, and enough of it breaks through 12 realms, each with Early, Middle, Late and Peak. A fight carries you up on its own. Every stage costs more, and each realm three times the last." },
  onepiece: { title: "Level and bounty", body: "Fights, training and exploring give EXP, and every fight raises the level as soon as there is enough; each level costs half as much again as the last. The bounty is set by the Dungeon Master as your name spreads." },
  dragonball: { title: "Power level", body: "The power level is the level. Every fight raises it by a tenth, and each level needs ten times the power level of the one before." },
  transformers: { title: "Power", body: "A bot levels by its power: the Energon it holds plus parts built into its body. After every fight the level catches up with that power. Each level needs three times the power of the last." },
  dnd5e: { title: "Levels 1 to 20", body: "Fights and play give EXP, and a fight raises the level as soon as there is enough, with a hit die each time; the proficiency bonus rises every four levels." },
};
