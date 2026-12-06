// How a character grows stronger, per game. Murim alone has realms with Early/Middle/Late/Peak stages;
// each other built-in game follows its original work, and a custom game uses its maker's ranks.
import { clamp, proficiencyBonus, realmLabel } from "@/lib/game";

export type PowerKind = "realm" | "bounty" | "power-level" | "upgrades" | "level" | "tiers";
type Sheet = { realm: number; stage: number; power: number; max_ki: number };
export type Standing = {
  kind: PowerKind;
  /** Heading of the panel on the sheet. */
  title: string;
  /** One line for lists and the sheet header. */
  rank: string;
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
export function transformerPower(c: Pick<Sheet, "power" | "max_ki">) {
  return Math.max(0, c.max_ki) + Math.max(0, c.power);
}

export function standing(theme: string | null | undefined, c: Sheet, tiers: readonly string[] = []): Standing {
  const kind = powerKind(theme);
  const power = clamp(Number(c.power) || 0, 0, POWER_MAX);
  switch (kind) {
    case "realm":
      return { kind, title: "Cultivation", rank: realmLabel(c.realm, c.stage), proficiency: proficiencyBonus(c.realm), field: null };
    case "bounty": {
      const i = step(power, [1, 100_000_000, 500_000_000, 1_000_000_000, 3_000_000_000]);
      return {
        kind,
        title: "Bounty",
        rank: power > 0 ? `Bounty ฿${fmt(power)} · ${BOUNTY_CLASSES[i] ?? ""}` : "No bounty yet",
        proficiency: 2 + Math.max(0, i - 1),
        field: { label: "Bounty (berries)", min: 0, max: POWER_MAX, help: "A pirate's standing is the bounty on their head. Haki and a Devil Fruit are not given at the start: they are gained in play." },
      };
    }
    case "power-level":
      return {
        kind,
        title: "Power Level",
        rank: `Power Level ${fmt(Math.max(1, power))}`,
        proficiency: 2 + step(power, [100, 10_000, 1_000_000, 100_000_000]),
        field: { label: "Power Level", min: 0, max: POWER_MAX, help: "Strength is read as a power level, as a scouter would. Transformations are techniques, not ranks." },
      };
    case "upgrades": {
      const total = transformerPower(c);
      return {
        kind,
        title: "Power",
        rank: `Power ${fmt(total)}`,
        proficiency: 2 + step(total, [500, 2_000, 10_000, 30_000]),
        field: { label: "Upgrades (installed parts)", min: 0, max: POWER_MAX, help: "A Transformer grows stronger by holding more Energon and by having equipment or salvaged and newly made parts built into its body by an engineer or mechanic. There are no realms or stages." },
      };
    }
    case "level": {
      const level = clamp(power, 1, 20);
      return {
        kind,
        title: "Level",
        rank: `Level ${level} · ${DND_TIERS[step(level, [5, 11, 17])] ?? ""}`,
        proficiency: 2 + Math.floor((level - 1) / 4),
        field: { label: "Level", min: 1, max: 20, help: "Fifth-edition levels 1 to 20; the proficiency bonus rises every four levels." },
      };
    }
    case "tiers": {
      const tier = tiers[clamp(c.realm, 1, Math.max(1, tiers.length)) - 1];
      return { kind, title: "Rank", rank: tier ?? `Rank ${c.realm}`, proficiency: proficiencyBonus(c.realm), field: null };
    }
  }
}

/** The three kinds of Haki, each awakened separately in play. */
export const HAKI_TYPES = [
  { key: "observation", label: "Observation Haki" },
  { key: "armament", label: "Armament Haki" },
  { key: "conquerors", label: "Conqueror's Haki" },
] as const;

/** Energy a new character starts with: Haki has to be earned, so a One Piece character starts with none. */
export function startingEnergy(theme: string | null | undefined) {
  return theme === "onepiece" ? 0 : 10;
}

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
