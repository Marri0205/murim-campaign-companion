import { useQuery } from "@tanstack/react-query";

import { systemsQuery, type Character, type GameSystem } from "@/lib/data";
import { abilityWords, type AbilityWords } from "@/lib/games";
import { ATTRIBUTES, classTitle, pathInfo } from "@/lib/game";
import { standing, type Standing } from "@/lib/power";
import { findRace } from "@/lib/races";

export type SheetRules = {
  system: GameSystem | null;
  hpLabel: string;
  energyLabel: string;
  /** What this game calls its special abilities (only D&D 5e says "spells"). */
  words: AbilityWords;
  /** Short badge for lists. */
  badge: string;
  pathName: string;
  rank: string;
  /** How this character grows stronger in its game. */
  power: Standing;
  /** Usual weight range of the character's race, when the game lists it: weight is judged against it. */
  usualWeight: readonly [number, number] | undefined;
  stats: { key: string; label: string; short: string; value: number }[];
};

/** How one character reads under its rule set: Murim by default, or a custom one. */
export function rulesFor(c: Character, systems: GameSystem[] | undefined): SheetRules {
  const system = systems?.find((s) => s.id === c.system_id) ?? null;
  if (!system) {
    const path = pathInfo(c.martial_path);
    return {
      system: null,
      hpLabel: "HP",
      energyLabel: "Ki",
      words: abilityWords("murim", "Ki"),
      badge: path.hanzi,
      pathName: classTitle(c),
      rank: standing("murim", c).rank,
      power: standing("murim", c),
      usualWeight: findRace("murim", c.race)?.weight,
      stats: ATTRIBUTES.map((a) => ({ key: a.key, label: a.label, short: a.short, value: c[a.key] })),
    };
  }
  const power = standing(system.is_builtin ? system.theme : "custom", c, system.tiers);
  return {
    system,
    hpLabel: system.hp_label,
    energyLabel: system.energy_label,
    words: abilityWords(system.is_builtin ? system.theme : "custom", system.energy_label),
    badge: system.name.slice(0, 1).toUpperCase(),
    pathName: system.name,
    rank: power.rank,
    power,
    usualWeight: findRace(system.theme, c.race)?.weight,
    stats: system.stats.map((s) => ({
      key: s.key,
      label: s.label,
      short: s.label.slice(0, 3).toUpperCase(),
      value: c.custom_stats[s.key] ?? 10,
    })),
  };
}

/** What a campaign's game calls its stats and bars, for things that are not characters (NPCs). */
export function gameSheet(system: GameSystem | null) {
  return {
    theme: system ? (system.is_builtin ? system.theme : "custom") : "murim",
    hpLabel: system?.hp_label ?? "HP",
    energyLabel: system?.energy_label ?? "Ki",
    stats: system ? system.stats.map((s) => ({ key: s.key, label: s.label })) : ATTRIBUTES.map((a) => ({ key: a.key, label: a.label })),
  };
}

/** The game a sheet belongs to, as the key the rules use: a built-in game's theme, "custom" or "murim". */
export function themeOf(rules: SheetRules) {
  return rules.system ? (rules.system.is_builtin ? rules.system.theme : "custom") : "murim";
}

export function useSystems() {
  return useQuery(systemsQuery()).data;
}
