// Name generators for character creation: each built-in game builds names in its own style from
// short lists of parts; custom games (and any unknown theme) get ordinary fantasy names.
type Rng = () => number;
const pick = (list: readonly string[], rng: Rng) => list[Math.min(list.length - 1, Math.floor(rng() * list.length))] ?? "";
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const STYLES: Record<string, (rng: Rng) => string> = {
  // Chinese-style: family name first, then a one- or two-syllable given name.
  murim: (r) => {
    const family = pick(["Baek", "Jin", "Seo", "Namgung", "Tang", "Zhuge", "Moyong", "Dan", "Yeon", "Hwa", "Cheon", "Ma", "Geum", "Pung", "Hyeok", "So"], r);
    const a = pick(["mu", "cheon", "ryong", "ha", "seol", "un", "gang", "yeon", "hwi", "jin", "so", "baek"], r);
    const b = pick(["", "", "gi", "rin", "ho", "wol", "hyeon", "ak", "seong", "yul"], r);
    return `${family} ${cap(a + b)}`;
  },
  // Family name first, often with a middle initial, in the spirit of the Grand Line.
  onepiece: (r) => {
    const family = pick(["Marlow", "Gordo", "Vinsley", "Kurohane", "Portgale", "Dracott", "Tsubaki", "Rockwell", "Shiranui", "Bellamor", "Donquill", "Charlow", "Akazumi", "Figaro", "Nefarra"], r);
    const given = pick(["Rokka", "Jino", "Bartel", "Kaido", "Suzu", "Marco", "Perla", "Tenzo", "Viola", "Raizo", "Koda", "Nami", "Bonzo", "Yuki", "Calico", "Hachi"], r);
    const initial = r() < 0.35 ? ` ${pick(["D.", "D.", "G.", "T.", "B.", "S."], r)}` : "";
    return `${family}${initial} ${given}`;
  },
  // Single punning names: Saiyans after vegetables, Earthlings after food, others after instruments and cold things.
  dragonball: (r) =>
    pick(
      r() < 0.5
        ? ["Radisha", "Kaleon", "Turnipa", "Okran", "Leekos", "Parsnik", "Zukin", "Celerin", "Shallot", "Beetan", "Cabba", "Endivo", "Arugal", "Chivon", "Daikor", "Spinaro"]
        : ["Mochi", "Udon", "Biscotto", "Pilaf", "Tofuu", "Gyoza", "Okara", "Tambor", "Clarino", "Viola", "Ocarin", "Frost", "Glacia", "Sleet", "Rimeo", "Sorbet"],
      r,
    ),
  // Compound call signs.
  transformers: (r) => {
    const a = pick(["Iron", "Steel", "Night", "Sky", "Thunder", "Road", "Star", "Storm", "Blast", "Turbo", "Shock", "Wild", "Grim", "Nova", "Dead", "Silver"], r);
    const b = pick(["strike", "wing", "blade", "runner", "breaker", "shot", "lock", "wave", "fire", "claw", "drive", "burn", "rider", "hide", "scream", "bolt"], r);
    return a + b;
  },
  // Classic fantasy: a given name and a surname or clan name.
  dnd5e: (r) => {
    const given = pick(["Thorin", "Elara", "Kael", "Mira", "Dorn", "Lyra", "Garrick", "Seraphine", "Bram", "Isolde", "Varis", "Nyx", "Orsik", "Thia", "Rurik", "Zanna"], r);
    const family = pick(["Stormwind", "Ironfist", "Brightwood", "Amakiir", "Tosscobble", "Ravenshade", "Holimion", "Fireforge", "Greycastle", "Nightbreeze", "Tealeaf", "Battlehammer", "Ashgrove", "Evenwood"], r);
    return `${given} ${family}`;
  },
};

const plain = (r: Rng) => {
  const given = pick(["Aren", "Bela", "Corin", "Dara", "Elio", "Fenn", "Galen", "Hana", "Ivo", "Juno", "Kira", "Leif", "Mara", "Nico", "Orla", "Pax", "Rhea", "Soren", "Tala", "Wren"], r);
  const family = pick(["Vale", "Marsh", "Carrow", "Thorne", "Ashby", "Locke", "Hale", "Rowan", "Starling", "Wilder", "Frost", "Reyes", "Okoro", "Lindqvist", "Sato", "Moreau"], r);
  return `${given} ${family}`;
};

/** A name in the style of the character's game; custom games get an ordinary name. */
export function randomName(theme: string | null | undefined, rng: Rng = Math.random): string {
  return (STYLES[theme ?? ""] ?? plain)(rng);
}
