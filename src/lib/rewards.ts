// The basic amounts fights, actions and other deeds give. Nothing here is fixed: the Dungeon Master sets them for
// a campaign, a player for a character that is in no campaign. Pure functions only.

export const DIFFICULTY_KEYS = ["easy", "even", "hard", "deadly", "legendary"] as const;
export type FightDifficulty = (typeof DIFFICULTY_KEYS)[number];
export const ACTION_KEYS = ["practice", "explore", "technique", "equip"] as const;
export type ActionKey = (typeof ACTION_KEYS)[number];
export type Deed = { label: string; amount: number };

/** The most one reward can give. */
export const MAX_AWARD = 1_000_000;
export const MAX_DEEDS = 12;

/** What things give until someone sets their own amounts. */
export const USUAL_ACTIONS: Record<ActionKey, number> = { practice: 1, explore: 1, technique: 1, equip: 1 };
export const USUAL_DEEDS: readonly Deed[] = [
  { label: "Finished a quest", amount: 10 },
  { label: "Made a discovery", amount: 5 },
  { label: "Solved a problem", amount: 3 },
  { label: "Reached a milestone", amount: 25 },
];

/** How critical hits and mastery change an attack. Like every other amount, the Dungeon Master may change it. */
export type CombatRules = {
  /** The lowest natural d20 that is a critical: 20 as standard, 19 for "19 or 20", and so on. */
  critFrom: number;
  /** Mastery (in percent, before the usual slowing) gained by whatever was used when the critical was rolled. */
  critMastery: number;
  /** Extra damage dealt with anything that is fully mastered. */
  masteredDamage: number;
};
export const USUAL_COMBAT: CombatRules = { critFrom: 20, critMastery: 5, masteredDamage: 2 };

export type Rewards = {
  /** Amount for each kind of fight; null means the game's usual amount. */
  fights: Record<FightDifficulty, number | null>;
  /** Small things a character does by themselves: a training session (`practice`, more for more repetitions), exploring, using an ability, equipping gear. */
  actions: Record<ActionKey, number>;
  /** Ready-made rewards for anything else. */
  deeds: Deed[];
  /** Critical hits and what mastery adds to damage. */
  combat: CombatRules;
};

const amount = (v: unknown, min: number) => {
  // Nothing typed means "not set", never zero.
  if (v === null || v === undefined || v === "") return null;
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n >= min ? Math.min(n, MAX_AWARD) : null;
};

/** Read saved amounts, dropping anything malformed; whatever is missing falls back to the usual amount. */
export function toRewards(raw: unknown): Rewards {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const part = (key: string) => (o[key] && typeof o[key] === "object" ? (o[key] as Record<string, unknown>) : {});
  const f = part("fights");
  const a = part("actions");
  const k = part("combat");
  const within = (v: unknown, min: number, max: number, usual: number) => {
    const n = Number(v);
    return v === null || v === undefined || v === "" || !Number.isFinite(n) ? usual : Math.min(max, Math.max(min, Math.round(n * 10) / 10));
  };
  const deeds = Array.isArray(o["deeds"])
    ? o["deeds"].flatMap((d: unknown) => {
        if (!d || typeof d !== "object") return [];
        const x = d as Record<string, unknown>;
        const label = typeof x["label"] === "string" ? x["label"].trim().slice(0, 60) : "";
        const n = amount(x["amount"], 1);
        return label && n !== null ? [{ label, amount: n }] : [];
      }).slice(0, MAX_DEEDS)
    : null;
  return {
    fights: { easy: amount(f["easy"], 0), even: amount(f["even"], 0), hard: amount(f["hard"], 0), deadly: amount(f["deadly"], 0), legendary: amount(f["legendary"], 0) },
    actions: {
      practice: amount(a["practice"], 0) ?? USUAL_ACTIONS.practice,
      explore: amount(a["explore"], 0) ?? USUAL_ACTIONS.explore,
      technique: amount(a["technique"], 0) ?? USUAL_ACTIONS.technique,
      equip: amount(a["equip"], 0) ?? USUAL_ACTIONS.equip,
    },
    deeds: deeds ?? USUAL_DEEDS.map((d) => ({ ...d })),
    combat: {
      critFrom: Math.round(within(k["critFrom"], 2, 20, USUAL_COMBAT.critFrom)),
      critMastery: within(k["critMastery"], 0, 100, USUAL_COMBAT.critMastery),
      masteredDamage: Math.round(within(k["masteredDamage"], 0, 1000, USUAL_COMBAT.masteredDamage)),
    },
  };
}
