// How a character grows by doing things: practice builds a mastery, play gives EXP, and in a cultivation
// world a mastery practised with an intent can be comprehended into a new technique. Pure functions only.
import type { Technique } from "@/lib/game";

export type Mastery = {
  id: string;
  /** What is being practised, e.g. "Lumberjacking" or "Iron sword". */
  name: string;
  /** What the character is trying to achieve with it, e.g. "Cut space". Empty when there is none. */
  intent: string;
  /** 0 to 100. */
  percent: number;
  /** Repetitions put in so far. */
  reps: number;
  /** A technique has already been comprehended from it. */
  learned: boolean;
};

export const TRAINING_KINDS = [
  { key: "armor", label: "Armor" },
  { key: "weapons", label: "Weapons" },
  { key: "tools", label: "Tools" },
  { key: "languages", label: "Languages" },
] as const;
export type TrainingKind = (typeof TRAINING_KINDS)[number]["key"];

export type Growth = {
  exp: number;
  ideals: string;
  masteries: Mastery[];
  /** Armor, weapons, tools and languages the character has become trained in through play. */
  training: Record<TrainingKind, string[]>;
};

export const MAX_EXP = 1_000_000_000;
export const MAX_REPS = 10_000_000;
/** EXP comes slowly, whatever the character does. */
export const EXP_FOR = { fight: 2, explore: 1, technique: 1, equip: 1 } as const;
/** The Insight bonus needed to comprehend a technique from a mastered practice. */
export const INSIGHT_NEEDED = 5;

const round1 = (n: number) => Math.round(n * 10) / 10;
const num = (v: unknown, max: number) => Math.min(max, Math.max(0, Number(v) || 0));
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Read the saved growth record, dropping anything malformed. */
export function toGrowth(raw: unknown): Growth {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const t = o["training"] && typeof o["training"] === "object" ? (o["training"] as Record<string, unknown>) : {};
  const list = (v: unknown) => (Array.isArray(v) ? v.map((x) => str(x, 60)).filter(Boolean).slice(0, 60) : []);
  const masteries = Array.isArray(o["masteries"]) ? o["masteries"] : [];
  return {
    exp: Math.round(num(o["exp"], MAX_EXP)),
    ideals: typeof o["ideals"] === "string" ? o["ideals"].slice(0, 2000) : "",
    masteries: masteries.flatMap((m: unknown) => {
      if (!m || typeof m !== "object") return [];
      const x = m as Record<string, unknown>;
      const name = str(x["name"], 60);
      const id = str(x["id"], 60);
      if (!name || !id) return [];
      return [{ id, name, intent: str(x["intent"], 120), percent: round1(num(x["percent"], 100)), reps: Math.round(num(x["reps"], 1e12)), learned: x["learned"] === true }];
    }).slice(0, 200),
    training: { armor: list(t["armor"]), weapons: list(t["weapons"]), tools: list(t["tools"]), languages: list(t["languages"]) },
  };
}

/**
 * Mastery gained from one session of practice. It grows with the number of repetitions but ever more slowly
 * (100 repetitions give 8%, 100,000 give 20%), and half as much again when the practice has a stated intent.
 */
export function practiceGain(reps: number, hasIntent: boolean) {
  const r = Math.min(MAX_REPS, Math.max(0, Math.floor(reps) || 0));
  return round1(4 * Math.log10(1 + r) * (hasIntent ? 1.5 : 1));
}

/** EXP from one session of practice: 1, plus 1 for every tenfold of repetitions. */
export function practiceExp(reps: number) {
  const r = Math.min(MAX_REPS, Math.max(0, Math.floor(reps) || 0));
  return r === 0 ? 0 : 1 + Math.floor(Math.log10(1 + r));
}

export function addExp(g: Growth, amount: number): Growth {
  return { ...g, exp: Math.round(num(g.exp + amount, MAX_EXP)) };
}

/** Raise the mastery with this name (creating it when new) and add EXP. */
export function touchMastery(g: Growth, name: string, percent: number, exp: number, newId: () => string, intent = "", reps = 0): Growth {
  const clean = name.trim().slice(0, 60);
  if (!clean) return g;
  const found = g.masteries.find((m) => sameName(m.name, clean));
  const next: Mastery = found
    ? { ...found, percent: round1(Math.min(100, found.percent + percent)), reps: found.reps + reps, intent: intent.trim().slice(0, 120) || found.intent }
    : { id: newId(), name: clean, intent: intent.trim().slice(0, 120), percent: round1(Math.min(100, percent)), reps, learned: false };
  return addExp({ ...g, masteries: found ? g.masteries.map((m) => (m.id === found.id ? next : m)) : [...g.masteries, next] }, exp);
}

/** One session of practising an action, with or without an intent behind it. */
export function practise(g: Growth, session: { name: string; intent: string; reps: number }, newId: () => string): Growth {
  const reps = Math.min(MAX_REPS, Math.max(0, Math.floor(session.reps) || 0));
  if (reps === 0) return g;
  const existing = g.masteries.find((m) => sameName(m.name, session.name));
  const hasIntent = Boolean(session.intent.trim() || existing?.intent);
  return touchMastery(g, session.name, practiceGain(reps, hasIntent), practiceExp(reps), newId, session.intent, reps);
}

/**
 * Whether a mastery can be turned into a technique. Only in a cultivation world (Murim), only for practice
 * done with an intent, only once it is fully mastered, and only with enough Insight.
 */
export function comprehension(m: Mastery, insightBonus: number, cultivation: boolean): { ok: boolean; reason: string } {
  if (!cultivation) return { ok: false, reason: "Only cultivators can comprehend a technique from practice." };
  if (m.learned) return { ok: false, reason: "Already comprehended." };
  if (!m.intent) return { ok: false, reason: "Practise it with an intent to comprehend a technique from it." };
  if (m.percent < 100) return { ok: false, reason: `Reach 100% mastery first (${m.percent}% so far).` };
  if (insightBonus < INSIGHT_NEEDED) return { ok: false, reason: `Insight must be +${INSIGHT_NEEDED} or higher (now ${insightBonus >= 0 ? "+" : ""}${insightBonus}).` };
  return { ok: true, reason: "" };
}

/** The technique a comprehended mastery gives: named after the intent. */
export function comprehendedTechnique(m: Mastery, id: string): Technique {
  const name = m.intent.charAt(0).toUpperCase() + m.intent.slice(1);
  return { id, name: name.slice(0, 60), description: `Comprehended through ${m.name}.`, kiCost: 5, damage: "2d8" };
}
