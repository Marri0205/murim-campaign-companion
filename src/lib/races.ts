// Races offered for each built-in game. Except Murim (the owner's own world) every list holds only races
// that exist in the original work: do not add invented ones. Each has its usual height (inches) and weight (pounds).
// A player may also type a race of their own; these lists only feed the picker and the random roll.
import { MARTIAL_PATHS, POINT_BUY_BUDGET, pointBuyTotal, type AttributeKey } from "@/lib/game";

export type Race = { name: string; height: readonly [number, number]; weight: readonly [number, number] };

const r = (name: string, h1: number, h2: number, w1: number, w2: number): Race => ({ name, height: [h1, h2], weight: [w1, w2] });

export const RACES: Record<string, readonly Race[]> = {
  murim: [
    r("Human", 60, 76, 110, 220),
    r("Demonkin", 66, 84, 150, 300),
    r("Beastfolk", 58, 82, 100, 320),
    r("Spirit-Born", 58, 72, 80, 150),
    r("Shadowborn", 62, 76, 90, 170),
    r("Half-Dragon", 68, 86, 180, 340),
  ],
  onepiece: [
    r("Human", 60, 84, 110, 300),
    r("Fish-Man", 66, 120, 180, 900),
    r("Merfolk", 60, 96, 110, 400),
    r("Mink", 48, 108, 70, 600),
    r("Giant", 480, 840, 20000, 90000),
    r("Dwarf (Tontatta)", 6, 12, 1, 3),
    r("Long-Arm Tribe", 66, 96, 140, 300),
    r("Long-Leg Tribe", 78, 120, 150, 320),
    r("Snakeneck Tribe", 72, 108, 140, 300),
    r("Three-Eye Tribe", 60, 80, 110, 240),
    r("Skypiean", 60, 80, 100, 220),
    r("Lunarian", 72, 120, 170, 500),
    r("Oni", 96, 300, 400, 6000),
    r("Buccaneer", 240, 300, 2500, 5000),
    r("Shandian", 60, 84, 110, 280),
    r("Birkan", 60, 84, 100, 260),
    r("Half Fish-Man", 62, 96, 130, 400),
    r("Wotan", 240, 480, 5000, 30000),
    r("Longlimb Human", 78, 120, 150, 320),
    r("Ancient Giant", 1800, 2700, 60000, 100000),
    r("Numbers", 900, 1500, 40000, 100000),
    r("Cyborg", 66, 300, 200, 5000),
    r("Seraphim", 48, 66, 60, 140),
    r("Zombie", 60, 240, 110, 3000),
    r("Homie", 12, 240, 5, 4000),
  ],
  dragonball: [
    r("Saiyan", 62, 78, 120, 240),
    r("Half-Saiyan", 60, 76, 110, 220),
    r("Earthling", 58, 76, 100, 220),
    r("Namekian", 72, 92, 170, 300),
    r("Frieza Race", 54, 78, 90, 220),
    r("Majin", 60, 84, 100, 600),
    r("Android", 62, 80, 150, 500),
    r("Bio-Android", 72, 90, 180, 320),
    r("Kai (Shin-jin)", 56, 76, 90, 200),
    r("Angel", 66, 90, 120, 220),
    r("Tuffle", 48, 64, 70, 140),
    r("Animal-type Earthling", 36, 84, 40, 400),
    r("Yardratian", 48, 66, 70, 150),
    r("Kanassan", 60, 76, 110, 200),
    r("Cerealian", 62, 78, 110, 220),
    r("Sugarian", 24, 42, 25, 70),
    r("Metalman", 96, 132, 1500, 4000),
    r("Saibaman", 36, 48, 40, 90),
    r("Ogre", 72, 120, 220, 900),
    r("Demon", 48, 96, 80, 500),
    r("Hera", 70, 90, 170, 350),
  ],
  transformers: [
    r("Cybertronian", 180, 400, 4000, 70000),
    r("Maximal", 96, 180, 800, 6000),
    r("Predacon", 96, 216, 900, 9000),
    r("Dinobot", 240, 480, 20000, 90000),
    r("Mini-Con", 48, 84, 150, 900),
    r("Insecticon", 144, 300, 2500, 30000),
    r("Junkion", 168, 300, 3000, 30000),
    r("Quintesson", 120, 240, 1500, 12000),
    r("Titan", 2400, 12000, 100000, 100000),
    r("Human", 60, 76, 110, 220),
  ],
  dnd5e: [
    r("Human", 58, 78, 110, 250),
    r("Elf", 56, 74, 90, 170),
    r("Dwarf", 46, 58, 130, 220),
    r("Halfling", 33, 39, 35, 45),
    r("Gnome", 35, 43, 35, 45),
    r("Half-Elf", 59, 73, 110, 220),
    r("Half-Orc", 60, 80, 150, 380),
    r("Dragonborn", 68, 82, 190, 360),
    r("Tiefling", 59, 73, 110, 220),
  ],
};

export const DEFAULT_HEIGHT = 68;
export const MAX_HEIGHT = 100_000;

export function racesFor(theme: string | null | undefined): readonly Race[] {
  return RACES[theme ?? ""] ?? [];
}

/** Murim and games people make themselves accept any race; the other built-in games only their original ones. */
export function raceIsOpen(theme: string | null | undefined) {
  return theme === "murim" || racesFor(theme).length === 0;
}

export function findRace(theme: string | null | undefined, name: string): Race | undefined {
  const wanted = name.trim().toLowerCase();
  return racesFor(theme).find((x) => x.name.toLowerCase() === wanted);
}

/** "5 ft 8 in" from inches. */
export function formatHeight(inches: number) {
  const total = Math.max(0, Math.round(Number(inches) || 0));
  return `${Math.floor(total / 12)} ft ${total % 12} in`;
}

const between = (range: readonly [number, number], rng: () => number) =>
  Math.round(range[0] + Math.min(0.999999, Math.max(0, rng())) * (range[1] - range[0]));

/** The middle of a race's usual size, used when a player picks that race by hand. */
export function typicalBuild(race: Race) {
  return { height: Math.round((race.height[0] + race.height[1]) / 2), weight: Math.round((race.weight[0] + race.weight[1]) / 2) };
}

/** A random race from the game's list with a height and weight inside that race's usual range. */
export function randomBuild(theme: string | null | undefined, rng: () => number = Math.random) {
  const list = racesFor(theme);
  const race = list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
  if (!race) return { race: "", height: between([60, 76], rng), weight: between([110, 220], rng) };
  return { race: race.name, height: between(race.height, rng), weight: between(race.weight, rng) };
}

/** Random starting attributes that obey the 27-point buy: every score 8 to 15. */
export function randomPointBuy(rng: () => number = Math.random): Record<AttributeKey, number> {
  const scores: Record<AttributeKey, number> = { strength: 8, dexterity: 8, constitution: 8, intelligence: 8, wisdom: 8, charisma: 8 };
  const keys = Object.keys(scores) as AttributeKey[];
  for (let i = 0; i < 400; i++) {
    const key = keys[Math.min(keys.length - 1, Math.floor(rng() * keys.length))];
    if (!key || scores[key] >= 15) continue;
    scores[key] += 1;
    if (pointBuyTotal(Object.values(scores)) > POINT_BUY_BUDGET) scores[key] -= 1;
  }
  return scores;
}

export function randomPath(rng: () => number = Math.random) {
  return (MARTIAL_PATHS[Math.min(MARTIAL_PATHS.length - 1, Math.floor(rng() * MARTIAL_PATHS.length))] ?? MARTIAL_PATHS[0]).key;
}

/** A random starting value, 8 to 15, for one stat of a game with its own stats. */
export function randomStat(rng: () => number = Math.random) {
  return 8 + Math.min(7, Math.floor(rng() * 8));
}
