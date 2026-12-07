// Game rules for Murim: King of Assassins. Pure functions only, so they can be tested.

export const START_HP = 20;
export const START_KI = 10;
export const MAX_HP_CAP = 99_999;
export const MAX_KI_CAP = 50_000;
export const POINT_BUY_BUDGET = 27;

export const REALMS = [
  "Third-Rate Warrior",
  "Second-Rate Warrior",
  "First-Rate Warrior",
  "Peak Master",
  "Transcendent",
  "Harmonious Flower",
  "Profound Mystery",
  "Life and Death",
  "Heavenly Path",
  "Divine Demon",
  "Shadow Sovereign",
  "King of Assassins",
] as const;

export const STAGES = ["Early", "Middle", "Late", "Peak"] as const;

export const ATTRIBUTES = [
  { key: "strength", short: "STR", label: "Strength" },
  { key: "dexterity", short: "DEX", label: "Dexterity" },
  { key: "constitution", short: "CON", label: "Constitution" },
  { key: "intelligence", short: "INT", label: "Intelligence" },
  { key: "wisdom", short: "WIS", label: "Wisdom" },
  { key: "charisma", short: "CHA", label: "Charisma" },
] as const;
export type AttributeKey = (typeof ATTRIBUTES)[number]["key"];

export type Technique = { id: string; name: string; description: string; kiCost: number; damage: string; /** The Devil Fruit that granted this move, if any. */ fruit?: string };
export type Shadow = { id: string; name: string; rank: string; power: number; kiCost: number; summoned: boolean };
export const ITEM_KINDS = ["item", "equipment", "treasure", "weapon", "armor", "tool"] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];
/** The most one piece of armor can add to Armor Class. */
export const MAX_ITEM_AC = 30;
export const MAX_TEMP_AC = 99;
export type Item = { id: string; name: string; kind: ItemKind; qty: number; equipped: boolean; description: string; /** Pounds per unit. */ weight?: number; /** Damage dice of a weapon, e.g. "1d8+2". */ damage?: string; /** What a piece of armor adds to Armor Class while equipped. */ ac?: number };

/** What the armor being worn adds to Armor Class: every equipped piece counts. */
export function armorBonus(inventory: readonly Item[]) {
  return inventory.reduce((sum, i) => sum + (i.kind === "armor" && i.equipped ? clamp(Math.floor(Number(i.ac) || 0), 0, MAX_ITEM_AC) : 0), 0);
}
export type Bond = { id: string; name: string; role: string; affinity: number };
export type FactionRep = { id: string; name: string; reputation: number };

export const SHADOW_RANKS = ["Soldier", "Elite", "Knight", "General", "Marshal"] as const;

export const MARTIAL_PATHS = [
  {
    key: "shadow",
    name: "Shadow Assassin",
    orthodox: "Night Warden",
    demonic: "Blood Shade",
    hanzi: "影",
    description: "Strikes unseen from the dark and is gone before the body falls.",
    starter: { name: "Silent Step Strike", description: "Vanish and strike from the target's blind side.", kiCost: 3, damage: "2d6" },
  },
  {
    key: "sword",
    name: "Heavenly Sword",
    orthodox: "Righteous Sword Saint",
    demonic: "Demonic Sword",
    hanzi: "劍",
    description: "Sword-light that cuts ki itself.",
    starter: { name: "Plum Blossom Slash", description: "Five cuts in a single breath.", kiCost: 3, damage: "1d10+2" },
  },
  {
    key: "fist",
    name: "Iron Fist",
    orthodox: "Vajra Fist",
    demonic: "Asura Fist",
    hanzi: "拳",
    description: "A tempered body that breaks steel.",
    starter: { name: "Mountain-Breaking Fist", description: "A ki-laden straight punch.", kiCost: 2, damage: "2d4+2" },
  },
  {
    key: "spear",
    name: "Dragon Spear",
    orthodox: "Azure Dragon Spear",
    demonic: "Black Dragon Spear",
    hanzi: "槍",
    description: "Reach, momentum and a thunderous charge.",
    starter: { name: "Rising Dragon Thrust", description: "A spiralling thrust that pierces guard.", kiCost: 3, damage: "1d12" },
  },
  {
    key: "poison",
    name: "Venom Hand",
    orthodox: "Medicine Hand",
    demonic: "Plague Hand",
    hanzi: "毒",
    description: "Needles, mist and patient death.",
    starter: { name: "Seven-Step Needle", description: "A poisoned needle thrown from the sleeve.", kiCost: 2, damage: "1d6+3" },
  },
  {
    key: "spirit",
    name: "Spirit Sorcerer",
    orthodox: "Heavenly Talisman Master",
    demonic: "Soul Sorcerer",
    hanzi: "靈",
    description: "Talismans, formations and spirit flame.",
    starter: { name: "Ghost-Fire Talisman", description: "A burning talisman seeks its mark.", kiCost: 4, damage: "3d4" },
  },
] as const;

export function pathInfo(key: string) {
  return MARTIAL_PATHS.find((p) => p.key === key) ?? MARTIAL_PATHS[0];
}

/** Which side a cultivator has ended up on. Every path stays open on every side; only its name changes. */
export const ALIGNMENTS = [
  { key: "neutral", label: "Unaligned (in between)" },
  { key: "orthodox", label: "Righteous (orthodox)" },
  { key: "demonic", label: "Demonic (evil)" },
] as const;
export type Alignment = (typeof ALIGNMENTS)[number]["key"];
export const toAlignment = (v: unknown): Alignment => (v === "orthodox" || v === "demonic" ? v : "neutral");

/** What a path is called on each side. */
export function pathNameFor(key: string, alignment: unknown) {
  const p = pathInfo(key);
  const side = toAlignment(alignment);
  return side === "orthodox" ? p.orthodox : side === "demonic" ? p.demonic : p.name;
}

/** The classes a Murim character follows: the saved list, or the single path of older characters. */
export function classKeys(c: { martial_path: string; classes?: readonly string[] | null }): string[] {
  const known = (c.classes ?? []).filter((k, i, all) => MARTIAL_PATHS.some((p) => p.key === k) && all.indexOf(k) === i);
  return known.length > 0 ? known : [pathInfo(c.martial_path).key];
}

/** One line naming every class, as its side calls it. */
export function classTitle(c: { martial_path: string; classes?: readonly string[] | null; alignment?: unknown }) {
  return classKeys(c).map((k) => pathNameFor(k, c.alignment)).join(" / ");
}

/** A Murim character with no title belongs to no faction yet. */
export const NAMELESS_TITLE = "Nameless Warrior";

export function clamp(value: number, min: number, max: number) {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

export const clampMaxHp = (v: number) => clamp(v, 1, MAX_HP_CAP);
export const clampMaxKi = (v: number) => clamp(v, 0, MAX_KI_CAP);

/** Apply damage (negative) or healing (positive); never below 0 or above the maximum. */
export function applyDelta(current: number, delta: number, max: number) {
  return clamp(current + delta, 0, max);
}

export function realmLabel(realm: number, stage: number) {
  const r = REALMS[clamp(realm, 1, REALMS.length) - 1] ?? REALMS[0];
  const s = STAGES[clamp(stage, 1, STAGES.length) - 1] ?? STAGES[0];
  return `${r} · ${s} Stage`;
}

/** D&D 5e ability modifier. */
export function abilityMod(score: number) {
  return Math.floor((score - 10) / 2);
}

/** Proficiency bonus grows every three realms: +2 to +5. */
export function proficiencyBonus(realm: number) {
  return 2 + Math.floor((clamp(realm, 1, 12) - 1) / 3);
}

export function formatMod(mod: number) {
  return mod >= 0 ? `+${mod}` : `${mod}`;
}

/** 5e point-buy cost of one starting score (8 to 15). */
export function pointBuyCost(score: number) {
  const costs: Record<number, number> = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 };
  return costs[score] ?? Number.POSITIVE_INFINITY;
}

export function pointBuyTotal(scores: number[]) {
  return scores.reduce((sum, s) => sum + pointBuyCost(s), 0);
}

/** Spending Ki on a technique or a summon: refused when there is not enough. */
export function spendKi(ki: number, cost: number): { ok: boolean; ki: number } {
  const c = Math.max(0, Math.round(cost));
  if (c > ki) return { ok: false, ki };
  return { ok: true, ki: ki - c };
}

export type RollMode = "normal" | "advantage" | "disadvantage";
export type RollSpec = { count: number; sides: number; modifier: number; mode?: RollMode; /** Lowest natural d20 that counts as a critical; 20 unless the Dungeon Master changed it. */ critFrom?: number };
export type RollResult = {
  rolls: number[];
  /** What the dice showed before any modifier (the kept die with advantage or disadvantage). */
  natural: number;
  total: number;
  crit: boolean;
  fumble: boolean;
  expression: string;
  detail: string;
};

/** Roll dice with 5e rules: advantage/disadvantage on a single d20, natural 20 and natural 1. */
export function rollDice(spec: RollSpec, rng: () => number = Math.random): RollResult {
  const count = clamp(spec.count, 1, 100);
  const sides = clamp(spec.sides, 2, 1000);
  const modifier = Math.round(spec.modifier) || 0;
  const single20 = sides === 20 && count === 1;
  const mode: RollMode = single20 ? (spec.mode ?? "normal") : "normal";
  const die = () => Math.min(sides, Math.floor(rng() * sides) + 1);

  let rolls: number[];
  let sum: number;
  if (mode === "normal") {
    rolls = Array.from({ length: count }, die);
    sum = rolls.reduce((a, b) => a + b, 0);
  } else {
    const a = die();
    const b = die();
    rolls = [a, b];
    sum = mode === "advantage" ? Math.max(a, b) : Math.min(a, b);
  }
  const modText = modifier === 0 ? "" : formatMod(modifier);
  const modeText = mode === "normal" ? "" : mode === "advantage" ? " (advantage)" : " (disadvantage)";
  return {
    rolls,
    natural: sum,
    total: sum + modifier,
    crit: single20 && sum >= clamp(Math.floor(spec.critFrom ?? 20) || 20, 2, 20),
    fumble: single20 && sum === 1,
    expression: `${count}d${sides}${modText}${modeText}`,
    detail: `[${rolls.join(", ")}]${modText ? ` ${modText}` : ""}`,
  };
}

export type AttackResult = {
  hit: RollResult;
  /** The attack roll was a critical (a natural 20, or whatever the Dungeon Master set). */
  critical: boolean;
  /** The damage dice as rolled; null when the attack has no damage dice. */
  rolled: RollResult | null;
  /** Damage dealt: the roll, plus the most the dice could show on a critical, plus the mastered bonus. */
  damage: number | null;
  /** How the damage came about, in words. */
  detail: string;
};

/**
 * One attack: a d20 to hit, then damage. A critical deals the highest the damage dice could have shown at once,
 * plus the roll itself. `bonus` is the little extra a fully mastered weapon or ability deals.
 */
export function resolveAttack(opts: { toHit: RollSpec; damage: RollSpec | null; critFrom?: number; bonus?: number }, rng: () => number = Math.random): AttackResult {
  const hit = rollDice({ ...opts.toHit, count: 1, sides: 20, critFrom: opts.critFrom ?? 20 }, rng);
  const bonus = Math.max(0, Math.round(opts.bonus ?? 0));
  if (!opts.damage) return { hit, critical: hit.crit, rolled: null, damage: null, detail: "" };
  const rolled = rollDice({ ...opts.damage, mode: "normal" }, rng);
  const most = hit.crit ? clamp(opts.damage.count, 1, 100) * clamp(opts.damage.sides, 2, 1000) : 0;
  const parts = [hit.crit ? `critical: ${most} (the most the dice could show) +` : "", `${rolled.expression} ${rolled.detail}`, bonus ? `+${bonus} mastered` : ""];
  return { hit, critical: hit.crit, rolled, damage: Math.max(0, rolled.total + most + bonus), detail: parts.filter(Boolean).join(" ") };
}

/** Parse "2d6+3" style damage. Returns null when the text is not a dice expression. */
export function parseDice(text: string): RollSpec | null {
  const m = /^\s*(\d*)\s*d\s*(\d+)\s*(?:([+-])\s*(\d+))?\s*$/i.exec(text);
  if (!m) return null;
  const count = m[1] ? Number(m[1]) : 1;
  const sides = Number(m[2]);
  const modifier = m[4] ? Number(m[4]) * (m[3] === "-" ? -1 : 1) : 0;
  if (count < 1 || sides < 2) return null;
  return { count, sides, modifier };
}

export function affinityLabel(value: number) {
  if (value <= -60) return "Sworn enemy";
  if (value <= -20) return "Hostile";
  if (value < 20) return "Neutral";
  if (value < 60) return "Friendly";
  return "Sworn ally";
}

// ----- Skill checks -----

export const SKILLS = [
  { key: "acrobatics", label: "Acrobatics", ability: "dexterity" },
  { key: "animal_handling", label: "Animal Handling", ability: "wisdom" },
  { key: "arcana", label: "Arcana", ability: "intelligence" },
  { key: "athletics", label: "Athletics", ability: "strength" },
  { key: "deception", label: "Deception", ability: "charisma" },
  { key: "history", label: "History", ability: "intelligence" },
  { key: "insight", label: "Insight", ability: "wisdom" },
  { key: "intimidation", label: "Intimidation", ability: "charisma" },
  { key: "investigation", label: "Investigation", ability: "intelligence" },
  { key: "medicine", label: "Medicine", ability: "wisdom" },
  { key: "nature", label: "Nature", ability: "intelligence" },
  { key: "perception", label: "Perception", ability: "wisdom" },
  { key: "performance", label: "Performance", ability: "charisma" },
  { key: "persuasion", label: "Persuasion", ability: "charisma" },
  { key: "religion", label: "Religion", ability: "intelligence" },
  { key: "sleight_of_hand", label: "Sleight of Hand", ability: "dexterity" },
  { key: "stealth", label: "Stealth", ability: "dexterity" },
  { key: "survival", label: "Survival", ability: "wisdom" },
] as const satisfies readonly { key: string; label: string; ability: AttributeKey }[];
export type SkillKey = (typeof SKILLS)[number]["key"];
export const SKILL_KEYS = SKILLS.map((s) => s.key) as [SkillKey, ...SkillKey[]];

export function skillInfo(key: string) {
  return SKILLS.find((s) => s.key === key) ?? PERCEPTION;
}
const PERCEPTION = { key: "perception", label: "Perception", ability: "wisdom" } as const;

/** The stat a save or skill rolls with: found by key in Murim, by name in games that list their own stats. */
export function abilityStat<T extends { key?: string; label: string; value: number }>(stats: readonly T[], ability: AttributeKey): T | undefined {
  return stats.find((s) => s.key === ability) ?? stats.find((s) => s.label.trim().toLowerCase() === ability);
}

/** How trained a character is in one save or skill: not at all, half proficient, or proficient. */
export type ProfLevel = 0 | 0.5 | 1;
/** Levels by key: `save:<stat key>` for a saving throw, `skill:<skill key>` for a skill. */
export type Proficiencies = Record<string, ProfLevel>;
export const saveKey = (statKey: string) => `save:${statKey}`;
export const skillProfKey = (skill: string) => `skill:${skill}`;

/** Read saved levels, dropping anything that is not 0, 0.5 or 1. */
export function toProficiencies(raw: unknown): Proficiencies {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Proficiencies = {};
  for (const [k, v] of Object.entries(raw)) if (v === 0 || v === 0.5 || v === 1) out[k] = v;
  return out;
}

/**
 * The levels a character gets without anyone setting them, from their own stats: proficient in the saving throws of
 * their two highest stats and in the skills of the highest, half proficient in the skills of the second highest.
 * Ties go to the stat listed first.
 */
export function autoProficiencies(stats: readonly { key: string; label: string; value: number }[]): Proficiencies {
  const ranked = stats.map((s, i) => ({ s, i })).sort((a, b) => b.s.value - a.s.value || a.i - b.i);
  const first = ranked[0]?.s;
  const second = ranked[1]?.s;
  const out: Proficiencies = {};
  if (first) out[saveKey(first.key)] = 1;
  if (second) out[saveKey(second.key)] = 1;
  for (const k of SKILLS) {
    const stat = abilityStat(stats, k.ability);
    if (!stat) continue;
    if (stat === first) out[skillProfKey(k.key)] = 1;
    else if (stat === second) out[skillProfKey(k.key)] = 0.5;
  }
  return out;
}

/** The automatic levels with whatever was set by hand on top. */
export function proficiencyLevels(stats: readonly { key: string; label: string; value: number }[], saved: unknown): Proficiencies {
  return { ...autoProficiencies(stats), ...toProficiencies(saved) };
}

/** What a level adds to the roll: the whole proficiency bonus, or half of it rounded down as in 5e. */
export function trainedBonus(level: ProfLevel | undefined, proficiency: number) {
  return level === 1 ? proficiency : level === 0.5 ? Math.floor(proficiency / 2) : 0;
}

/** A passive score, as in 5e: 10 plus the check's modifier. */
export function passiveScore(modifier: number) {
  return 10 + modifier;
}

// ----- Carry weight -----

const PHYSICAL = new Set<string>(["strength", "dexterity", "constitution"]);

/** Total pounds carried: each item's weight times its quantity. */
export function carriedWeight(items: readonly Pick<Item, "qty" | "weight">[]) {
  const total = items.reduce((sum, i) => sum + Math.max(0, Number(i.weight) || 0) * Math.max(1, Number(i.qty) || 1), 0);
  return Math.round(total * 10) / 10;
}

/** A character carries Strength x 15 lb; past x 5 they are encumbered, past x 10 heavily. */
/** How much bigger than a 150 lb human the character's race usually is; 1 when the race is not listed. */
function sizeFactor(usual?: readonly [number, number]) {
  return usual ? clamp((usual[0] + usual[1]) / 2 / DEFAULT_BODY_WEIGHT, 0.1, 100_000) : 1;
}

export function carryCapacity(strength: number, usual?: readonly [number, number]) {
  return Math.round(Math.max(1, strength) * 15 * sizeFactor(usual));
}

export const DEFAULT_BODY_WEIGHT = 150;
export const MAX_BODY_WEIGHT = 100_000;

/**
 * Body weight plus carried weight changes Strength and Dexterity rolls: every full 100 lb
 * over 150 gives +1 Strength and -1 Dexterity (up to 3); under 100 lb gives +1 Dexterity and -1 Strength.
 * When the usual weight range of the character's race is known, weight is judged against that instead,
 * so a giant or a Transformer is not slowed for being as heavy as its kind normally is.
 */
export function weightShift(bodyWeight: number, carried: number, usual?: readonly [number, number]): { strength: number; dexterity: number } {
  const total = Math.max(0, Number(bodyWeight) || 0) + Math.max(0, Number(carried) || 0);
  if (usual && usual[1] > 0) {
    if (total < usual[0]) return { strength: -1, dexterity: 1 };
    const over = Math.min(3, Math.max(0, Math.floor((total - usual[1]) / (usual[1] / 2))));
    return { strength: over, dexterity: over === 0 ? 0 : -over };
  }
  if (total < 100) return { strength: -1, dexterity: 1 };
  const steps = Math.min(3, Math.max(0, Math.floor((total - DEFAULT_BODY_WEIGHT) / 100)));
  return { strength: steps, dexterity: steps === 0 ? 0 : -steps };
}

export type Encumbrance = {
  level: "light" | "encumbered" | "heavy";
  label: string;
  penalty: number;
  physicalDisadvantage: boolean;
  /** Bonus or penalty to Strength and Dexterity rolls from body weight plus carried weight. */
  shift: { strength: number; dexterity: number };
};

/** How a character's load affects rolls. Without a body weight only the carrying rules apply. */
export function encumbrance(weight: number, strength: number, bodyWeight?: number, usual?: readonly [number, number]): Encumbrance {
  // Bigger peoples carry more: the carrying limits scale with how heavy the race usually is next to a 150 lb human.
  const s = Math.max(1, strength) * sizeFactor(usual);
  const shift = bodyWeight === undefined ? { strength: 0, dexterity: 0 } : weightShift(bodyWeight, weight, usual);
  if (weight > s * 10) return { level: "heavy", label: "Heavily encumbered", penalty: -5, physicalDisadvantage: true, shift };
  if (weight > s * 5) return { level: "encumbered", label: "Encumbered", penalty: -2, physicalDisadvantage: false, shift };
  return { level: "light", label: "Unburdened", penalty: 0, physicalDisadvantage: false, shift };
}

/** Advantage and disadvantage cancel each other, as in 5e. */
export function combineMode(mode: RollMode, forcedDisadvantage: boolean): RollMode {
  if (!forcedDisadvantage) return mode;
  return mode === "advantage" ? "normal" : "disadvantage";
}

/** The d20 check a character makes with one stat, with their load counted in. */
export function checkSpec(opts: {
  score: number;
  /** The stat's key; Strength, Dexterity and Constitution checks suffer most under a heavy load. */
  statKey: string;
  proficiency: number;
  mode: RollMode;
  load: Encumbrance;
}): RollSpec {
  return {
    count: 1,
    sides: 20,
    modifier:
      abilityMod(opts.score) +
      opts.proficiency +
      opts.load.penalty +
      (opts.statKey === "strength" ? opts.load.shift.strength : opts.statKey === "dexterity" ? opts.load.shift.dexterity : 0),
    mode: combineMode(opts.mode, opts.load.physicalDisadvantage && PHYSICAL.has(opts.statKey)),
  };
}

// ----- Paid unlocks -----

/** The $25-a-month plan that keeps one custom game public; one plan per game. */
export const PUBLIC_RULE_SET_PRICE = "public_rule_set_monthly";

/** A public game stays public only while its monthly plan is running. */
export function keepsGamePublic(status: string) {
  return status === "active" || status === "trialing" || status === "past_due";
}


/** Prestige: how widely strangers know, revere and admire a character. The same stat in every game. */
export const MAX_PRESTIGE = 1_000_000;
const PRESTIGE_TIERS = [
  [100_000, "Living legend: revered wherever people gather"],
  [10_000, "Famous: admired across the world"],
  [1_000, "Renowned: strangers know the name"],
  [100, "Known: talked about in the region"],
  [10, "Rumoured: a few have heard the name"],
  [0, "Unknown: nobody has heard of them"],
] as const;
export function prestigeLabel(prestige: number) {
  const p = clamp(Math.floor(Number(prestige) || 0), 0, MAX_PRESTIGE);
  return PRESTIGE_TIERS.find(([min]) => p >= min)?.[1] ?? "Unknown: nobody has heard of them";
}
