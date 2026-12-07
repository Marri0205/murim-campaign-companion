// The games built into DND Plus. Each has a look (tokens under [data-game] in src/styles.css)
// and, except Murim, a built-in row in game_systems carrying its stats, bars and ranks.
export const GAMES = [
  { theme: "murim", label: "Murim", glyph: "影", tagline: "Assassins, sects and twelve cultivation realms." },
  { theme: "onepiece", label: "One Piece", glyph: "☠", tagline: "Pirate crews, Devil Fruits and Haki on the Grand Line." },
  { theme: "dragonball", label: "Dragon Ball", glyph: "★", tagline: "Power levels, transformations and Ki blasts." },
  { theme: "transformers", label: "Transformers", glyph: "⬢", tagline: "Robots in disguise fighting for Energon." },
  { theme: "dnd5e", label: "D&D 5e", glyph: "⚔", tagline: "Classic fifth-edition fantasy with the six abilities." },
] as const;

type GameRow = { id: string; name: string; theme: string; is_builtin: boolean; is_public: boolean; owner_id: string };
export type GameChoice = { value: string; label: string; theme: string };

/** A campaign or character with no system is Murim; this is its picker value. */
export const MURIM_VALUE = "";

/** A character belongs only in campaigns of the game it was made for (the database enforces the same). */
export function fitsCampaign(character: { system_id: string | null }, campaign: { system_id: string | null }) {
  return (character.system_id ?? null) === (campaign.system_id ?? null);
}

/** Name and look of the game a campaign or character uses. */
export function gameOf(systemId: string | null, systems: readonly GameRow[] | undefined): GameChoice {
  if (!systemId) return { value: MURIM_VALUE, label: GAMES[0].label, theme: GAMES[0].theme };
  const s = systems?.find((x) => x.id === systemId);
  return { value: systemId, label: s?.name ?? "Custom game", theme: s?.is_builtin ? s.theme : "custom" };
}

/** Games a Dungeon Master may run a campaign in: the built-in ones, their own, and public ones. */
export function campaignGameChoices(systems: readonly GameRow[] | undefined, userId: string): GameChoice[] {
  const all = systems ?? [];
  const builtin = GAMES.slice(1).flatMap((g) => {
    const s = all.find((x) => x.is_builtin && x.theme === g.theme);
    return s ? [{ value: s.id, label: g.label as string, theme: g.theme as string }] : [];
  });
  const custom = all
    .filter((s) => !s.is_builtin && (s.owner_id === userId || s.is_public))
    .map((s) => ({ value: s.id, label: s.owner_id === userId ? `${s.name} (your game)` : `${s.name} (public game)`, theme: "custom" }));
  return [{ value: MURIM_VALUE, label: GAMES[0].label, theme: GAMES[0].theme }, ...builtin, ...custom];
}

export type CurrencyKey = "gold" | "silver" | "copper" | "spirit_stones";
const MONEY: Record<string, [CurrencyKey, string][]> = {
  murim: [["gold", "Gold taels"], ["silver", "Silver taels"], ["copper", "Copper coins"], ["spirit_stones", "Spirit stones"]],
  onepiece: [["gold", "Berries"]],
  dragonball: [["gold", "Zeni"]],
  transformers: [["gold", "Shanix"]],
  dnd5e: [["spirit_stones", "Platinum pieces"], ["gold", "Gold pieces"], ["silver", "Silver pieces"], ["copper", "Copper pieces"]],
};
/** The money a game uses, so one world's coins never show in another. A custom game gets plain coins. */
export function currenciesFor(theme: string | null | undefined): [CurrencyKey, string][] {
  return MONEY[theme ?? "murim"] ?? [["gold", "Gold"], ["silver", "Silver"], ["copper", "Copper"]];
}
/** Only Murim speaks of spiritual treasures. */
export const treasureLabel = (theme: string | null | undefined) => ((theme ?? "murim") === "murim" ? "Spiritual treasure" : "Treasure");

export type AbilityWords = { tab: string; title: string; attack: string; dc: string; one: string; many: string };
const ABILITY_WORDS: Record<string, AbilityWords> = {
  murim: { tab: "Ki arts", title: "Ki arts and techniques", attack: "Technique attack", dc: "Technique DC", one: "technique", many: "techniques" },
  onepiece: { tab: "Haki & Stamina", title: "Haki, Devil Fruit and Stamina moves", attack: "Move attack", dc: "Move DC", one: "move", many: "moves" },
  dragonball: { tab: "Ki", title: "Ki techniques", attack: "Ki attack", dc: "Ki DC", one: "Ki technique", many: "Ki techniques" },
  transformers: { tab: "Energon", title: "Energon systems and weapons", attack: "System attack", dc: "System DC", one: "system", many: "systems" },
  dnd5e: { tab: "Spells", title: "Spells and cantrips", attack: "Spell attack", dc: "Spell DC", one: "spell", many: "spells" },
};
/**
 * What a game calls its special abilities: only D&D 5e has spells; the others name them after their own energy.
 * A custom game is named after the energy its creator chose.
 */
export function abilityWords(theme: string | null | undefined, energyLabel: string): AbilityWords {
  return (
    ABILITY_WORDS[theme ?? "murim"] ?? {
      tab: energyLabel,
      title: `${energyLabel} abilities`,
      attack: "Ability attack",
      dc: "Ability DC",
      one: "ability",
      many: "abilities",
    }
  );
}

const OWN_PLACES: Record<string, readonly string[]> = {
  murim: ["Sect"],
  onepiece: ["Island", "Ship"],
  dragonball: ["Planet"],
  transformers: ["Base"],
  dnd5e: ["Temple"],
};
/** Kinds of place a campaign can list: the shared ones plus the game's own (only Murim has sects). */
export function locationKinds(theme: string | null | undefined): string[] {
  return ["City", ...(OWN_PLACES[theme ?? "murim"] ?? []), "Wilderness", "Dungeon", "Ruin", "Stronghold"];
}
