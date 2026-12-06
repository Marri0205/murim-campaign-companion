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

export type Technique = { id: string; name: string; description: string; kiCost: number; damage: string };
export type Shadow = { id: string; name: string; rank: string; power: number; kiCost: number; summoned: boolean };
export type ItemKind = "item" | "equipment" | "treasure";
export type Item = { id: string; name: string; kind: ItemKind; qty: number; equipped: boolean; description: string };
export type Bond = { id: string; name: string; role: string; affinity: number };
export type FactionRep = { id: string; name: string; reputation: number };

export const SHADOW_RANKS = ["Soldier", "Elite", "Knight", "General", "Marshal"] as const;

export const MARTIAL_PATHS = [
  {
    key: "shadow",
    name: "Shadow Assassin",
    hanzi: "影",
    description: "Strikes from darkness and binds the fallen as shadows.",
    starter: { name: "Silent Step Strike", description: "Vanish and strike from the target's shadow.", kiCost: 3, damage: "2d6" },
  },
  {
    key: "sword",
    name: "Heavenly Sword",
    hanzi: "劍",
    description: "Sword-light that cuts ki itself.",
    starter: { name: "Plum Blossom Slash", description: "Five cuts in a single breath.", kiCost: 3, damage: "1d10+2" },
  },
  {
    key: "fist",
    name: "Iron Fist",
    hanzi: "拳",
    description: "A tempered body that breaks steel.",
    starter: { name: "Mountain-Breaking Fist", description: "A ki-laden straight punch.", kiCost: 2, damage: "2d4+2" },
  },
  {
    key: "spear",
    name: "Dragon Spear",
    hanzi: "槍",
    description: "Reach, momentum and a thunderous charge.",
    starter: { name: "Rising Dragon Thrust", description: "A spiralling thrust that pierces guard.", kiCost: 3, damage: "1d12" },
  },
  {
    key: "poison",
    name: "Venom Hand",
    hanzi: "毒",
    description: "Needles, mist and patient death.",
    starter: { name: "Seven-Step Needle", description: "A poisoned needle thrown from the sleeve.", kiCost: 2, damage: "1d6+3" },
  },
  {
    key: "spirit",
    name: "Spirit Sorcerer",
    hanzi: "靈",
    description: "Talismans, formations and spirit flame.",
    starter: { name: "Ghost-Fire Talisman", description: "A burning talisman seeks its mark.", kiCost: 4, damage: "3d4" },
  },
] as const;

export function pathInfo(key: string) {
  return MARTIAL_PATHS.find((p) => p.key === key) ?? MARTIAL_PATHS[0];
}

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
export type RollSpec = { count: number; sides: number; modifier: number; mode?: RollMode };
export type RollResult = {
  rolls: number[];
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
    total: sum + modifier,
    crit: single20 && sum === 20,
    fumble: single20 && sum === 1,
    expression: `${count}d${sides}${modText}${modeText}`,
    detail: `[${rolls.join(", ")}]${modText ? ` ${modText}` : ""}`,
  };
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
