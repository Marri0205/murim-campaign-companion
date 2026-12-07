// How a character grows stronger, per game. Murim alone has realms with Early/Middle/Late/Peak stages;
// each other built-in game follows its original work, and a custom game uses its maker's ranks.
import { clamp, proficiencyBonus, realmLabel } from "@/lib/game";
import { toGrowth } from "@/lib/growth";

export type PowerKind = "realm" | "bounty" | "power-level" | "upgrades" | "level" | "tiers";
type Sheet = { realm: number; stage: number; power: number; max_ki: number; level?: number; growth?: unknown };
/** The one level of a game that levels by number, and the proficiency bonus it gives (it rises every four levels, up to +6). */
const plainLevel = (c: Sheet) => clamp(Math.floor(Number(c.level) || 1), 1, 100);
const levelProficiency = (level: number) => 2 + Math.min(4, Math.floor((level - 1) / 4));
export type Standing = {
  kind: PowerKind;
  /** Heading of the panel on the sheet. */
  title: string;
  /** One line for lists and the sheet header. */
  rank: string;
  /** Level-like step from 1 up: the number of hit dice. */
  level: number;
  /** Bonus added to checks the character is proficient in. */
  proficiency: number;
  /** The number the Dungeon Master raises, when the game has one. */
  field: { label: string; min: number; max: number; help: string } | null;
};

export const POWER_MAX = 1_000_000_000_000_000;
const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
/** Index of the highest threshold reached. */
const step = (value: number, thresholds: readonly number[]) => thresholds.filter((t) => value >= t).length;

const BOUNTY_CLASSES = ["No bounty yet", "Rookie", "Super Rookie", "New World veteran", "Emperor's commander class", "Emperor class"] as const;
const DND_TIERS = ["Local Hero", "Hero of the Realm", "Master of the Realm", "Master of the World"] as const;

export function powerKind(theme: string | null | undefined): PowerKind {
  switch (theme ?? "murim") {
    case "murim":
      return "realm";
    case "onepiece":
      return "bounty";
    case "dragonball":
      return "power-level";
    case "transformers":
      return "upgrades";
    case "dnd5e":
      return "level";
    default:
      return "tiers";
  }
}

/** A Transformer's strength: its Energon reserve plus the parts built into its body. */
export function transformerPower(c: Pick<Sheet, "power" | "max_ki" | "growth">) {
  return Math.max(0, c.max_ki) + Math.max(0, c.power) + trainedPower(c);
}

/**
 * What training and exploring have added, in the two games that level by power instead of EXP: there the
 * experience earned is never spent, it counts toward the power itself.
 */
export function trainedPower(c: Pick<Sheet, "growth">) {
  return toGrowth(c.growth).exp;
}

/** Dragon Ball: the power level a scouter reads: what fights and the Dungeon Master gave plus what training and exploring added. */
export function powerLevel(c: Pick<Sheet, "power" | "growth">) {
  return Math.min(POWER_MAX, Math.max(0, Math.floor(Number(c.power) || 0)) + trainedPower(c));
}

export function standing(theme: string | null | undefined, c: Sheet, tiers: readonly string[] = []): Standing {
  const kind = powerKind(theme);
  const power = clamp(Number(c.power) || 0, 0, POWER_MAX);
  switch (kind) {
    case "realm":
      return { kind, title: "Cultivation", rank: realmLabel(c.realm, c.stage), level: clamp(c.realm, 1, 12), proficiency: proficiencyBonus(c.realm), field: null };
    case "bounty": {
      const i = step(power, [1, 100_000_000, 500_000_000, 1_000_000_000, 3_000_000_000]);
      return {
        kind,
        title: "Bounty",
        rank: `Level ${plainLevel(c)} · ${power > 0 ? `Bounty ฿${fmt(power)} · ${BOUNTY_CLASSES[i] ?? ""}` : "No bounty yet"}`,
        level: plainLevel(c),
        proficiency: levelProficiency(plainLevel(c)),
        field: { label: "Bounty (berries)", min: 0, max: POWER_MAX, help: "The bounty on a pirate's head is their fame, set as their name spreads; the level is earned with EXP. Haki and a Devil Fruit are not given at the start: they are gained in play." },
      };
    }
    case "power-level":
      return {
        kind,
        title: "Power Level",
        rank: `Power Level ${fmt(Math.max(1, powerLevel(c)))} · Level ${plainLevel(c)}`,
        level: plainLevel(c),
        proficiency: levelProficiency(plainLevel(c)),
        field: { label: "Power Level", min: 0, max: POWER_MAX, help: "Strength is read as a power level, as a scouter would, and it rises with every fight and with training and exploring. Levelling up never takes any of it away. This box is the part fights and the Dungeon Master gave. Transformations are techniques, not ranks." },
      };
    case "upgrades": {
      const total = transformerPower(c);
      return {
        kind,
        title: "Power",
        rank: `Power ${fmt(total)} · Level ${plainLevel(c)}`,
        level: plainLevel(c),
        proficiency: levelProficiency(plainLevel(c)),
        field: { label: "Upgrades (installed parts)", min: 0, max: POWER_MAX, help: "A Transformer grows stronger by holding more Energon and by having equipment or salvaged and newly made parts built into its body by an engineer or mechanic. There are no realms or stages." },
      };
    }
    case "level": {
      const level = clamp(power, 1, 20);
      return {
        kind,
        title: "Level",
        rank: `Level ${level} · ${DND_TIERS[step(level, [5, 11, 17])] ?? ""}`,
        level,
        proficiency: 2 + Math.floor((level - 1) / 4),
        field: { label: "Level", min: 1, max: 20, help: "Fifth-edition levels 1 to 20; the proficiency bonus rises every four levels." },
      };
    }
    case "tiers": {
      const tier = tiers[clamp(c.realm, 1, Math.max(1, tiers.length)) - 1];
      return { kind, title: "Rank", rank: tier ?? `Rank ${c.realm}`, level: clamp(c.realm, 1, 12), proficiency: proficiencyBonus(c.realm), field: null };
    }
  }
}

/** The three kinds of Haki, each awakened separately in play. */
export const HAKI_TYPES = [
  { key: "observation", label: "Observation Haki" },
  { key: "armament", label: "Armament Haki" },
  { key: "conquerors", label: "Conqueror's Haki" },
] as const;

export type PirateTraits = { devilFruit: string; haki: string[] };

/** Reads the powers a One Piece character has earned; a new character has neither a Devil Fruit nor Haki. */
export function toPirateTraits(raw: unknown): PirateTraits {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const fruit = o["devil_fruit"];
  const haki = o["haki"];
  const known: readonly string[] = HAKI_TYPES.map((h) => h.key);
  return {
    devilFruit: typeof fruit === "string" ? fruit.trim().slice(0, 80) : "",
    haki: Array.isArray(haki) ? known.filter((k) => haki.includes(k)) : [],
  };
}

/** One line describing those powers, for the sheet and the AI Dungeon Master. */
export function pirateTraitsLine(t: PirateTraits) {
  const haki = HAKI_TYPES.filter((h) => t.haki.includes(h.key)).map((h) => h.label);
  return `Devil Fruit: ${t.devilFruit || "none"}. Haki: ${haki.length > 0 ? haki.join(", ") : "not awakened"}.`;
}

const ROLES = {
  strength: ["strength", "power"],
  dexterity: ["dexterity", "speed", "agility"],
  constitution: ["constitution", "endurance", "durability"],
} as const;

/** The value of the stat that plays Strength, Dexterity or Constitution in a game, whatever that game calls it. */
export function roleScore(stats: readonly { label: string; value: number }[], role: keyof typeof ROLES) {
  const names: readonly string[] = ROLES[role];
  return stats.find((s) => names.includes(s.label.trim().toLowerCase()))?.value ?? 10;
}

const mod = (score: number) => Math.floor((score - 10) / 2);
/** How many times faster a Transformer moves in vehicle mode. */
export const VEHICLE_SPEED = 3;

/**
 * Numbers that rise from the stat modifiers in every game: Armor Class and initiative from the Dexterity-like stat,
 * hit dice and hit points from the Constitution-like stat and level, and movement, which a vehicle mode multiplies.
 */
export function combatNumbers(stats: readonly { label: string; value: number }[], level: number, altMode = false) {
  const dex = mod(roleScore(stats, "dexterity"));
  const con = mod(roleScore(stats, "constitution"));
  const lv = Math.max(1, Math.floor(level));
  const walk = Math.max(10, 30 + 5 * dex);
  return {
    armorClass: 10 + dex,
    initiative: dex,
    hitDice: `${lv}d8`,
    /** Added to every hit die rolled. */
    hitDieBonus: con,
    /** 20 at the start, plus an average hit die for each further level, plus the Constitution modifier per level. */
    maxHp: Math.max(1, 20 + 5 * (lv - 1) + con * lv),
    speed: altMode ? walk * VEHICLE_SPEED : walk,
  };
}

/** Only in these games can a technique raise Armor Class for a while. */
export const TEMP_AC_GAMES: readonly string[] = ["murim", "dragonball", "onepiece"];
export const allowsTempAc = (theme: string | null | undefined) => TEMP_AC_GAMES.includes(theme ?? "murim");

/** A Transformer's alternate mode, named by the Dungeon Master (for example "Sports car"). */
export function altModeName(raw: unknown) {
  const v = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>)["alt_mode_name"] : "";
  return typeof v === "string" ? v.trim().slice(0, 60) : "";
}

/**
 * Spell numbers as in 5e, for any game's special abilities: the attack bonus is proficiency plus the casting
 * stat's modifier and the save DC is 8 plus the same. The casting stat is the highest of Intelligence, Wisdom
 * and Charisma, or the character's highest stat in a game that has none of them.
 */
export function spellNumbers(stats: readonly { key?: string; label: string; value: number }[], proficiency: number) {
  const named = (n: string) => stats.find((s) => s.key === n) ?? stats.find((s) => s.label.trim().toLowerCase() === n);
  const mental = ["intelligence", "wisdom", "charisma"].flatMap((n) => named(n) ?? []);
  const pool = mental.length > 0 ? mental : [...stats];
  const cast = pool.reduce<{ label: string; value: number } | undefined>((best, s) => (!best || s.value > best.value ? s : best), undefined);
  const mod = Math.floor(((cast?.value ?? 10) - 10) / 2);
  return { stat: cast?.label ?? "", attack: proficiency + mod, dc: 8 + proficiency + mod };
}
