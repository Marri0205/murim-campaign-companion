// How a character grows by doing things: practice builds a mastery, play gives EXP, and in a cultivation
// world a mastery practised with an intent can be comprehended into a new technique. Pure functions only.
import type { Technique } from "@/lib/game";
import { toRewards, type Rewards } from "@/lib/rewards";

export const MASTERY_KINDS = [
  { key: "skill", label: "Skill" },
  { key: "weapon", label: "Weapon" },
  { key: "armor", label: "Armor" },
  { key: "style", label: "Fighting style" },
] as const;
export type MasteryKind = (typeof MASTERY_KINDS)[number]["key"];
export const toMasteryKind = (v: unknown): MasteryKind => MASTERY_KINDS.find((k) => k.key === v)?.key ?? "skill";

export type Mastery = {
  id: string;
  /** What kind of thing is mastered: a specific weapon, a kind of armor, a fighting style, or anything else. */
  kind: MasteryKind;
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

/** One thing gained, kept so the sheet can show what was earned and why. */
export type Gain = {
  /** When, as an ISO date. */
  at: string;
  /** What it was for, e.g. "Hard fight" or "Finished a quest". */
  what: string;
  amount: number;
  /** What the amount is counted in: "EXP", "Power Level", "Power"; empty for a step with no amount. */
  unit: string;
};
/** How many recent gains are kept. */
export const LOG_KEEP = 30;

export type Growth = {
  exp: number;
  /** Fights fought so far. */
  fights: number;
  /** The most recent gains, newest first. */
  log: Gain[];
  /** The basic amounts its player set, used while the character is in no campaign (a campaign has its own). */
  rewards: Rewards;
  /** The player set those amounts at the start: from then on they cannot be changed (the database refuses it). */
  rewardsLocked: boolean;
  /** Plain level, for games that have no ranking of their own to level through. Starts at 1. */
  level: number;
  ideals: string;
  masteries: Mastery[];
  /** Armor, weapons, tools and languages the character has become trained in through play. */
  training: Record<TrainingKind, string[]>;
};

export const MAX_EXP = 1_000_000_000;
export const MAX_REPS = 10_000_000;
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
    fights: Math.round(num(o["fights"], 1e9)),
    rewards: toRewards(o["rewards"]),
    rewardsLocked: o["rewardsLocked"] === true,
    log: (Array.isArray(o["log"]) ? o["log"] : []).flatMap((e: unknown) => {
      if (!e || typeof e !== "object") return [];
      const x = e as Record<string, unknown>;
      const what = str(x["what"], 80);
      return what ? [{ at: str(x["at"], 40), what, amount: Math.round(num(x["amount"], 1e15)), unit: str(x["unit"], 20) }] : [];
    }).slice(0, LOG_KEEP),
    level: Math.max(1, Math.round(num(o["level"], 1000))),
    ideals: typeof o["ideals"] === "string" ? o["ideals"].slice(0, 2000) : "",
    masteries: masteries.flatMap((m: unknown) => {
      if (!m || typeof m !== "object") return [];
      const x = m as Record<string, unknown>;
      const name = str(x["name"], 60);
      const id = str(x["id"], 60);
      if (!name || !id) return [];
      return [{ id, kind: toMasteryKind(x["kind"]), name, intent: str(x["intent"], 120), percent: round1(num(x["percent"], 100)), reps: Math.round(num(x["reps"], 1e12)), learned: x["learned"] === true }];
    }).slice(0, 200),
    training: { armor: list(t["armor"]), weapons: list(t["weapons"]), tools: list(t["tools"]), languages: list(t["languages"]) },
  };
}

/**
 * Mastery gained from one session of practice. It grows with the number of repetitions but ever more slowly
 * (100 repetitions give 8%, 100,000 give 20%), and half as much again when the practice has a stated intent.
 * That is the raw gain: `masteryAfter` then slows it at every 25% already reached.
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

/** Mastery comes at full speed up to 25%, then half as fast for every further 25% reached. */
export const MASTERY_STEP = 25;

/** Where a mastery lands after a gain, slowed at 25%, 50% and 75%: the gain counts in full, then x1/2, x1/4, x1/8. */
export function masteryAfter(current: number, gain: number) {
  let p = Math.min(100, Math.max(0, current));
  let left = Math.max(0, gain);
  while (left > 1e-9 && p < 100) {
    const tier = Math.min(3, Math.floor(p / MASTERY_STEP + 1e-9));
    const rate = 1 / 2 ** tier;
    const room = (tier + 1) * MASTERY_STEP - p;
    const used = Math.min(left, room / rate);
    p += used * rate;
    left -= used;
  }
  return round1(Math.min(100, p));
}

/** Note a gain at the top of the recent list (the amount itself is added by the caller). */
export function logGain(g: Growth, what: string, amount: number, unit: string, at: string): Growth {
  const entry: Gain = { at, what: what.trim().slice(0, 80) || "Gain", amount: Math.max(0, Math.round(amount)), unit };
  return { ...g, log: [entry, ...g.log].slice(0, LOG_KEEP) };
}

export function addExp(g: Growth, amount: number): Growth {
  return { ...g, exp: Math.round(num(g.exp + amount, MAX_EXP)) };
}

/** Raise the mastery with this name (creating it when new) and add EXP. */
export function touchMastery(g: Growth, name: string, percent: number, exp: number, newId: () => string, intent = "", reps = 0, kind?: MasteryKind): Growth {
  const clean = name.trim().slice(0, 60);
  if (!clean) return g;
  const found = g.masteries.find((m) => sameName(m.name, clean));
  const next: Mastery = found
    ? { ...found, percent: masteryAfter(found.percent, percent), reps: found.reps + reps, intent: intent.trim().slice(0, 120) || found.intent, kind: kind ?? found.kind }
    : { id: newId(), kind: kind ?? "skill", name: clean, intent: intent.trim().slice(0, 120), percent: masteryAfter(0, percent), reps, learned: false };
  return addExp({ ...g, masteries: found ? g.masteries.map((m) => (m.id === found.id ? next : m)) : [...g.masteries, next] }, exp);
}

/**
 * One session of practising an action, with or without an intent behind it. `rate` is the amount set for a
 * training session: the session gives that much for every step `practiceExp` counts, so training always gives
 * a little, more for more repetitions, and the Dungeon Master decides how much.
 */
export function practise(g: Growth, session: { name: string; intent: string; reps: number; kind?: MasteryKind }, newId: () => string, rate = 1): Growth {
  const reps = Math.min(MAX_REPS, Math.max(0, Math.floor(session.reps) || 0));
  if (reps === 0) return g;
  const existing = g.masteries.find((m) => sameName(m.name, session.name));
  const hasIntent = Boolean(session.intent.trim() || existing?.intent);
  return touchMastery(g, session.name, practiceGain(reps, hasIntent), Math.round(practiceExp(reps) * Math.max(0, rate)), newId, session.intent, reps, session.kind);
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
