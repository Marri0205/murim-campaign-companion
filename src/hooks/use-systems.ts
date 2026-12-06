import { useQuery } from "@tanstack/react-query";

import { systemsQuery, type Character, type GameSystem } from "@/lib/data";
import { ATTRIBUTES, STAGES, clamp, pathInfo, realmLabel } from "@/lib/game";

export type SheetRules = {
  system: GameSystem | null;
  hpLabel: string;
  energyLabel: string;
  /** Short badge for lists. */
  badge: string;
  pathName: string;
  rank: string;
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
      badge: path.hanzi,
      pathName: path.name,
      rank: realmLabel(c.realm, c.stage),
      stats: ATTRIBUTES.map((a) => ({ key: a.key, label: a.label, short: a.short, value: c[a.key] })),
    };
  }
  const tier = system.tiers[clamp(c.realm, 1, Math.max(1, system.tiers.length)) - 1];
  return {
    system,
    hpLabel: system.hp_label,
    energyLabel: system.energy_label,
    badge: system.name.slice(0, 1).toUpperCase(),
    pathName: system.name,
    rank: tier ? `${tier} · ${STAGES[clamp(c.stage, 1, 4) - 1] ?? ""} Stage` : `Rank ${c.realm}`,
    stats: system.stats.map((s) => ({
      key: s.key,
      label: s.label,
      short: s.label.slice(0, 3).toUpperCase(),
      value: c.custom_stats[s.key] ?? 10,
    })),
  };
}

export function useSystems() {
  return useQuery(systemsQuery()).data;
}
