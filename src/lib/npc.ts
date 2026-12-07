// What the Dungeon Master sets for an NPC beyond its story: level, health, armor, stats and abilities.
// Stored as the `npcs.sheet` JSON (Dungeon-Master-only, like the rest of the NPC) and read only through `toNpcSheet()`.
import { masteryAfter, practiceGain } from "@/lib/growth";

export type NpcAbility = {
  id: string;
  name: string;
  description: string;
  /** What it costs in the game's energy. */
  cost: number;
  /** Damage dice, e.g. "2d6"; empty when it does no damage. */
  damage: string;
  /** How well the NPC has it mastered, 0 to 100; it rises when the NPC trains. */
  mastery: number;
};

/** How an NPC feels about the party, from worst to best. It can change with the situation. */
export const ATTITUDES = [
  { key: "very_hostile", label: "Very hostile" },
  { key: "hostile", label: "Hostile" },
  { key: "wary", label: "Wary" },
  { key: "neutral", label: "Neutral" },
  { key: "friendly", label: "Friendly" },
  { key: "very_friendly", label: "Very friendly" },
] as const;
export type Attitude = (typeof ATTITUDES)[number]["key"];
export const toAttitude = (v: unknown): Attitude => ATTITUDES.find((a) => a.key === v)?.key ?? "neutral";
export const attitudeLabel = (a: Attitude) => ATTITUDES.find((x) => x.key === a)?.label ?? "Neutral";

export const NPC_STATES = [
  { key: "alive", label: "Up" },
  { key: "knocked_out", label: "Knocked out" },
  { key: "dead", label: "Dead" },
] as const;
export type NpcState = (typeof NPC_STATES)[number]["key"];
export type FateOutcome = "killed" | "knocked_out";
export const fateLabel = (o: string) => (o === "killed" ? "Killed" : "Knocked out");

export type NpcSheet = {
  /** How it feels about the party right now. */
  attitude: Attitude;
  /** Acts on its own (its mood and actions are decided for it) instead of being run by the Dungeon Master. */
  independent: boolean;
  /** The last thing it did on its own, for the Dungeon Master to read out. */
  lastAction: string;
  state: NpcState;
  level: number;
  hp: number;
  maxHp: number;
  armor: number;
  energy: number;
  /** Scores by the stat keys of the campaign's game. */
  stats: Record<string, number>;
  abilities: NpcAbility[];
};

const num = (v: unknown, min: number, max: number, fallback: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
};
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const round1 = (n: number) => Math.round(n * 10) / 10;

/** Read a saved NPC sheet, dropping anything malformed; an untouched NPC is an ordinary level-1 person. */
export function toNpcSheet(raw: unknown): NpcSheet {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const s = o["stats"] && typeof o["stats"] === "object" && !Array.isArray(o["stats"]) ? (o["stats"] as Record<string, unknown>) : {};
  const maxHp = num(o["maxHp"], 1, 99_999, 20);
  return {
    attitude: toAttitude(o["attitude"]),
    independent: o["independent"] === true,
    lastAction: str(o["lastAction"], 600),
    state: NPC_STATES.find((x) => x.key === o["state"])?.key ?? "alive",
    level: num(o["level"], 1, 1000, 1),
    maxHp,
    hp: num(o["hp"], 0, maxHp, maxHp),
    armor: num(o["armor"], 0, 99, 10),
    energy: num(o["energy"], 0, 50_000, 10),
    stats: Object.fromEntries(Object.entries(s).slice(0, 20).map(([k, v]) => [k.slice(0, 40), num(v, 1, 999, 10)])),
    abilities: (Array.isArray(o["abilities"]) ? o["abilities"] : []).flatMap((a: unknown) => {
      if (!a || typeof a !== "object") return [];
      const x = a as Record<string, unknown>;
      const id = str(x["id"], 60);
      const name = str(x["name"], 60);
      if (!id || !name) return [];
      return [{ id, name, description: str(x["description"], 300), cost: num(x["cost"], 0, 50_000, 0), damage: str(x["damage"], 20), mastery: round1(Math.min(100, Math.max(0, Number(x["mastery"]) || 0))) }];
    }).slice(0, 40),
  };
}

/** The NPC's score in a stat of the campaign's game; 10 until the Dungeon Master sets it. */
export const npcStat = (sheet: NpcSheet, key: string) => sheet.stats[key] ?? 10;

/**
 * An NPC that trains with the group: the ability trained goes up exactly as a character's mastery would
 * (slower at every 25% reached), and it is added to the NPC when it is new.
 */
export function trainNpc(sheet: NpcSheet, name: string, reps: number, newId: () => string, hasIntent = false): NpcSheet {
  const clean = name.trim().slice(0, 60);
  const gain = practiceGain(reps, hasIntent);
  if (!clean || gain <= 0) return sheet;
  const found = sheet.abilities.find((a) => a.name.toLowerCase() === clean.toLowerCase());
  if (found) return { ...sheet, abilities: sheet.abilities.map((a) => (a.id === found.id ? { ...a, mastery: masteryAfter(a.mastery, gain) } : a)) };
  return { ...sheet, abilities: [...sheet.abilities, { id: newId(), name: clean, description: "Learned by training.", cost: 0, damage: "", mastery: masteryAfter(0, gain) }] };
}

/** What happens to an NPC that is killed or knocked out: it is down, at no health. */
export function felled(sheet: NpcSheet, outcome: FateOutcome): NpcSheet {
  return { ...sheet, hp: 0, state: outcome === "killed" ? "dead" : "knocked_out" };
}
