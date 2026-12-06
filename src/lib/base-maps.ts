// Ready-made maps for the built-in games, drawn on the detailed 40 x 28 grid as short lists of shapes.
// A "world" is the land itself plus famous places the Dungeon Master switches on or off; a "close-up" is one location.
// Worlds for the licensed games follow the original geography and place names; only Murim's are our own.
import { normalizeTiles } from "@/lib/world";

export const BASE_COLS = 40;
export const BASE_ROWS = 28;

type Grid = string[][];

const blank = (ch: string): Grid => Array.from({ length: BASE_ROWS }, () => Array.from({ length: BASE_COLS }, () => ch));
const put = (g: Grid, x: number, y: number, ch: string) => {
  const row = g[y];
  if (row && x >= 0 && x < BASE_COLS) row[x] = ch;
};
const rect = (g: Grid, x: number, y: number, w: number, h: number, ch: string) => {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) put(g, i, j, ch);
};
const oval = (g: Grid, cx: number, cy: number, rx: number, ry: number, ch: string) => {
  for (let j = cy - ry; j <= cy + ry; j++)
    for (let i = cx - rx; i <= cx + rx; i++)
      if (((i - cx) / (rx + 0.4)) ** 2 + ((j - cy) / (ry + 0.4)) ** 2 <= 1) put(g, i, j, ch);
};
const line = (g: Grid, x1: number, y1: number, x2: number, y2: number, ch: string) => {
  const steps = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1), 1);
  for (let s = 0; s <= steps; s++) put(g, Math.round(x1 + ((x2 - x1) * s) / steps), Math.round(y1 + ((y2 - y1) * s) / steps), ch);
};
/** A walled building with a floor and a door in the middle of its bottom wall. */
const house = (g: Grid, x: number, y: number, w: number, h: number) => {
  rect(g, x, y, w, h, "#");
  rect(g, x + 1, y + 1, w - 2, h - 2, "+");
  put(g, x + Math.floor(w / 2), y + h - 1, "D");
};
const wall = (g: Grid, x: number, y: number, w: number, h: number) => {
  line(g, x, y, x + w - 1, y, "#");
  line(g, x, y + h - 1, x + w - 1, y + h - 1, "#");
  line(g, x, y, x, y + h - 1, "#");
  line(g, x + w - 1, y, x + w - 1, y + h - 1, "#");
};

export type Landmark = { name: string; x: number; y: number; note: string };
/** A famous place: its label, and what it adds to the terrain when the Dungeon Master switches it on. */
export type Place = Landmark & { paint?: (g: Grid) => void };
export type BaseMap = {
  key: string;
  theme: string;
  kind: "world" | "closeup";
  name: string;
  description: string;
  draw: () => Grid;
  places: readonly Place[];
};

const p = (name: string, x: number, y: number, note: string, paint?: (g: Grid) => void): Place =>
  paint ? { name, x, y, note, paint } : { name, x, y, note };
const town = (x: number, y: number) => (g: Grid) => rect(g, x, y, 2, 2, "+");
const tile = (x: number, y: number, ch: string) => (g: Grid) => put(g, x, y, ch);
const isle = (cx: number, cy: number, rx: number, ry: number, ch: string, centre = "+") => (g: Grid) => {
  oval(g, cx, cy, rx, ry, ch);
  put(g, cx, cy, centre);
};
const hall = (x: number, y: number, w = 4, h = 3) => (g: Grid) => house(g, x, y, w, h);
const peak = (x: number, y: number, centre = "*") => (g: Grid) => {
  oval(g, x, y, 1, 1, "^");
  put(g, x, y, centre);
};

export const BASE_MAPS: readonly BaseMap[] = [
  {
    key: "murim-world",
    theme: "murim",
    kind: "world",
    name: "The Murim World",
    description:
      "The whole martial world. Beyond the Great Wall lie the northern steppe of the barbarian tribes and the frozen far north; south of it the Central Plains, home of the orthodox sects, between the Yellow River and the Long River; mountains and desert to the west, jungle to the south and the sea to the east.",
    draw: () => {
      const g = blank(",");
      rect(g, 0, 0, 40, 3, "^");
      rect(g, 0, 3, 40, 6, ":");
      oval(g, 30, 5, 5, 1, ",");
      line(g, 6, 9, 35, 9, "#");
      put(g, 20, 9, "D");
      rect(g, 0, 9, 5, 9, "^");
      oval(g, 4, 11, 3, 2, ":");
      rect(g, 36, 9, 4, 19, "~");
      oval(g, 37, 14, 2, 3, "~");
      line(g, 5, 12, 36, 11, "~");
      line(g, 5, 19, 36, 20, "~");
      rect(g, 0, 23, 36, 5, "T");
      oval(g, 5, 23, 5, 3, "^");
      line(g, 20, 10, 20, 22, "=");
      line(g, 8, 15, 34, 16, "=");
      return g;
    },
    places: [
      p("Central Plains", 22, 14, "Heartland of the orthodox sects and the great clans."),
      p("Murim Alliance", 23, 16, "Headquarters of the orthodox alliance.", hall(23, 16, 5, 3)),
      p("Mount Hua Sect", 11, 14, "Plum-blossom swordsmen on the western peak.", peak(11, 14)),
      p("Shaolin Temple", 17, 13, "Mount Song, the root of all martial arts.", peak(17, 13)),
      p("Wudang Sect", 15, 18, "Taoist swordsmen of Mount Wudang.", peak(15, 18)),
      p("Kaifeng — Beggars' Union", 27, 13, "The great city, and the ears of the martial world.", town(27, 13)),
      p("Namgung Clan", 31, 18, "The sword clan of the eastern plains.", hall(31, 17)),
      p("Sichuan Tang Clan", 8, 20, "Masters of poison and hidden weapons.", hall(8, 20)),
      p("Kunlun Sect", 2, 14, "A remote sect in the western mountains.", tile(2, 14, "*")),
      p("Northern Steppe", 12, 5, "Lands of the barbarian tribes beyond the Great Wall.", (g) => {
        put(g, 12, 6, "o");
        put(g, 13, 6, "o");
        put(g, 14, 5, "o");
      }),
      p("Northern Ice Palace", 22, 1, "A hidden palace of frost arts in the frozen far north.", hall(21, 0, 4, 3)),
      p("Heavenly Demon Cult", 5, 24, "The demonic cult in the Hundred Thousand Mountains.", (g) => {
        house(g, 4, 22, 4, 3);
        put(g, 5, 23, "!");
      }),
      p("Southern Beast Palace", 22, 25, "Beast tamers of the southern jungle.", hall(21, 24)),
      p("Shadow Pavilion", 33, 22, "The assassins' stronghold, hidden on the east coast.", tile(33, 22, "*")),
    ],
  },
  {
    key: "onepiece-world",
    theme: "onepiece",
    kind: "world",
    name: "The Four Blues and the Grand Line",
    description:
      "The whole world. The Red Line runs north to south and the Grand Line crosses it east to west. North Blue is top-left, East Blue top-right, West Blue bottom-left, South Blue bottom-right. Paradise lies east of the Red Line and the New World west of it.",
    draw: () => {
      const g = blank("~");
      rect(g, 19, 0, 2, 28, "^");
      return g;
    },
    places: [
      p("Reverse Mountain", 19, 14, "Where the four seas climb the Red Line into the Grand Line.", (g) => rect(g, 19, 13, 2, 2, ">")),
      p("Mary Geoise", 20, 11, "The holy land of the World Nobles atop the Red Line.", tile(20, 11, "*")),
      p("Fish-Man Island", 19, 16, "Ten thousand metres beneath the Red Line.", tile(19, 16, "D")),
      p("Dawn Island", 32, 4, "East Blue: Foosha Village and the Goa Kingdom.", isle(32, 4, 3, 2, ",")),
      p("Loguetown", 25, 8, "East Blue: the town of the beginning and the end.", isle(25, 8, 2, 1, ",")),
      p("Lvneel", 8, 4, "North Blue kingdom, home of Noland's tale.", isle(8, 4, 3, 2, ",")),
      p("Ohara", 6, 22, "West Blue: the island of scholars.", isle(6, 22, 3, 2, "T", "%")),
      p("Baterilla", 29, 23, "South Blue island.", isle(29, 23, 3, 2, ",")),
      p("Alabasta", 27, 13, "Paradise: the desert kingdom.", isle(27, 13, 2, 1, ":")),
      p("Skypiea", 30, 11, "Paradise: the island in the sky above Jaya.", tile(30, 11, "*")),
      p("Water 7", 32, 14, "Paradise: the city of water and shipwrights.", isle(32, 14, 2, 1, "+", "~")),
      p("Sabaody Archipelago", 36, 13, "Paradise: the mangrove groves before the Red Line.", isle(36, 13, 1, 1, "T", "T")),
      p("Marineford", 23, 15, "Marine Headquarters.", isle(23, 15, 1, 1, ".", "#")),
      p("Impel Down", 24, 11, "The great underwater prison in the Calm Belt.", tile(24, 11, "#")),
      p("Amazon Lily", 26, 17, "Isle of Women in the Calm Belt.", isle(26, 17, 1, 1, "T", "^")),
      p("Dressrosa", 14, 13, "New World: the kingdom of love and passion.", isle(14, 13, 2, 1, ",")),
      p("Wano Country", 9, 14, "New World: the closed land of samurai.", isle(9, 14, 2, 1, "T", "^")),
      p("Whole Cake Island", 3, 13, "New World: Big Mom's territory.", isle(3, 13, 2, 1, ",")),
    ],
  },
  {
    key: "dragonball-earth",
    theme: "dragonball",
    kind: "world",
    name: "Earth",
    description:
      "The Dragon World's Earth: one great continent with the frozen mountains in the north, Diablo Desert in the south-west, forests and peaks in the east, and small islands in the southern sea.",
    draw: () => {
      const g = blank("~");
      oval(g, 19, 13, 16, 9, ",");
      oval(g, 18, 4, 9, 2, "^");
      oval(g, 12, 18, 5, 3, ":");
      oval(g, 28, 10, 4, 3, "T");
      oval(g, 30, 9, 2, 1, "^");
      line(g, 9, 12, 18, 13, "=");
      line(g, 22, 13, 28, 12, "=");
      line(g, 20, 15, 20, 21, "=");
      return g;
    },
    places: [
      p("West City — Capsule Corp.", 6, 11, "Bulma's home and the Capsule Corporation.", (g) => rect(g, 6, 11, 3, 2, "+")),
      p("Central City", 19, 13, "Seat of the King of the World.", (g) => rect(g, 19, 13, 3, 2, "+")),
      p("Korin Tower and the Lookout", 20, 9, "The tower to Kami's Lookout.", (g) => {
        put(g, 20, 9, "*");
        put(g, 20, 10, ">");
      }),
      p("Mount Paozu", 30, 9, "Goku's home in the eastern mountains.", tile(30, 9, "+")),
      p("Fire Mountain", 32, 13, "The Ox-King's burning castle.", (g) => {
        put(g, 31, 13, "^");
        put(g, 32, 13, "!");
      }),
      p("Jingle Village", 17, 4, "A village in the frozen north, near Muscle Tower.", tile(17, 4, "+")),
      p("Diablo Desert", 12, 18, "Yamcha's old hunting ground."),
      p("Kame House", 36, 23, "Master Roshi's island.", isle(36, 23, 1, 1, ":")),
      p("Papaya Island", 26, 25, "Home of the World Martial Arts Tournament.", isle(26, 25, 3, 1, ",")),
      p("Cell Games Arena", 24, 17, "The ring Cell raised in the wilderness.", (g) => rect(g, 24, 17, 2, 2, "+")),
    ],
  },
  {
    key: "dragonball-namek",
    theme: "dragonball",
    kind: "world",
    name: "Planet Namek",
    description:
      "The Namekian homeworld under three suns: green seas dotted with islands of blue grass, rock spires and scattered villages. Destroyed in the battle with Frieza.",
    draw: () => {
      const g = blank("~");
      oval(g, 10, 7, 7, 4, ",");
      oval(g, 28, 8, 8, 5, ",");
      oval(g, 18, 20, 9, 5, ",");
      oval(g, 34, 22, 4, 3, ",");
      oval(g, 4, 21, 3, 4, ",");
      for (const [x, y] of [[8, 5], [13, 9], [25, 6], [32, 10], [14, 22], [22, 18], [35, 23], [4, 19]] as const) put(g, x, y, "T");
      oval(g, 30, 5, 2, 1, "^");
      oval(g, 12, 19, 2, 1, "^");
      return g;
    },
    places: [
      p("Guru's House", 30, 5, "The Grand Elder's home on its high spire.", tile(30, 5, "*")),
      p("Moori's Village", 10, 7, "The village where Frieza's men came for a Dragon Ball.", (g) => {
        put(g, 9, 7, "+");
        put(g, 11, 7, "+");
        put(g, 10, 8, "+");
      }),
      p("Frieza's Spaceship", 27, 10, "Frieza's saucer and base of his forces.", hall(26, 9, 4, 3)),
      p("Ginyu Force Landing Site", 18, 21, "Where the five pods came down.", (g) => rect(g, 17, 21, 3, 1, "o")),
      p("Goku's Landing Site", 34, 22, "Where the Capsule Corp ship touched down.", tile(34, 22, "o")),
      p("Porunga's Summoning Ground", 20, 17, "Where the seven Namekian Dragon Balls were gathered.", tile(20, 17, "*")),
      p("Bulma's Cave", 5, 22, "The capsule house hidden among the rocks.", peak(5, 22, "D")),
    ],
  },
  {
    key: "dragonball-new-namek",
    theme: "dragonball",
    kind: "world",
    name: "New Namek",
    description:
      "The world the Namekians settled after their planet was destroyed: the same green seas and blue grass, with young Ajisa groves and rebuilt villages under Elder Moori.",
    draw: () => {
      const g = blank("~");
      oval(g, 20, 13, 13, 8, ",");
      oval(g, 5, 6, 4, 3, ",");
      oval(g, 35, 22, 3, 3, ",");
      oval(g, 14, 10, 3, 2, "T");
      oval(g, 27, 16, 3, 2, "T");
      oval(g, 22, 8, 2, 1, "^");
      line(g, 12, 14, 28, 13, "=");
      return g;
    },
    places: [
      p("Elder Moori's Village", 20, 13, "Home of the Grand Elder of New Namek.", (g) => {
        rect(g, 19, 12, 3, 1, "+");
        put(g, 20, 13, "+");
      }),
      p("Dragon Ball Altar", 22, 8, "Where the Namekian Dragon Balls are kept.", tile(22, 8, "*")),
      p("Ajisa Groves", 14, 10, "Young Ajisa trees planted by the villagers."),
      p("Western Village", 5, 6, "A farming village on the western isle.", town(5, 6)),
      p("Southern Landing Field", 35, 22, "Where visiting ships set down.", tile(35, 22, "o")),
    ],
  },
  {
    key: "dragonball-vegeta",
    theme: "dragonball",
    kind: "world",
    name: "Planet Vegeta",
    description:
      "The harsh red homeworld of the Saiyans, ten times Earth's gravity, under the rule of King Vegeta and the shadow of Frieza. Destroyed by Frieza.",
    draw: () => {
      const g = blank(":");
      oval(g, 8, 6, 6, 3, "^");
      oval(g, 31, 20, 7, 4, "^");
      oval(g, 30, 6, 5, 3, "%");
      oval(g, 9, 21, 5, 3, "%");
      line(g, 0, 14, 39, 13, "=");
      line(g, 20, 0, 20, 27, "=");
      return g;
    },
    places: [
      p("King Vegeta's Palace", 20, 11, "The royal palace of the Saiyans.", hall(17, 9, 7, 4)),
      p("Saiyan Capital", 23, 16, "The city around the palace.", (g) => rect(g, 22, 15, 5, 3, "+")),
      p("Pod Launch Field", 12, 15, "Where attack pods leave for other worlds.", (g) => rect(g, 10, 15, 5, 2, "o")),
      p("Bardock's Home", 30, 12, "A low-class warrior's house on the edge of town.", hall(29, 11, 3, 3)),
      p("Frieza Force Outpost", 31, 5, "The garrison watching the Saiyans.", hall(30, 4, 4, 3)),
      p("Infant Training Grounds", 9, 21, "Where Saiyan children are tested for power level."),
    ],
  },
  {
    key: "dragonball-king-kai",
    theme: "dragonball",
    kind: "world",
    name: "King Kai's Planet",
    description:
      "The tiny planet at the end of Snake Way, with ten times Earth's gravity: King Kai's house, his car and the road that circles the whole world.",
    draw: () => {
      const g = blank("#");
      oval(g, 20, 15, 11, 9, ",");
      for (let a = 0; a < 64; a++) put(g, Math.round(20 + 7 * Math.cos((a / 64) * Math.PI * 2)), Math.round(15 + 5.5 * Math.sin((a / 64) * Math.PI * 2)), "=");
      line(g, 20, 0, 20, 5, ":");
      return g;
    },
    places: [
      p("King Kai's House", 20, 14, "The domed house of the North Kai.", hall(18, 13, 5, 3)),
      p("Snake Way's End", 20, 2, "The tail of Snake Way, a long jump above the planet.", tile(20, 2, ">")),
      p("King Kai's Car", 26, 16, "His prized red car.", tile(26, 16, "o")),
      p("Bubbles' Tree", 13, 16, "Where the first test begins: catch Bubbles.", tile(13, 16, "T")),
      p("Training Field", 20, 20, "Open ground for Gregory's test and the Spirit Bomb.", (g) => rect(g, 18, 19, 5, 2, ".")),
    ],
  },
  {
    key: "dragonball-king-kai-after",
    theme: "dragonball",
    kind: "world",
    name: "King Kai's Planet (after Cell)",
    description:
      "What is left after Cell's self-destruction: drifting fragments of the planet at the end of Snake Way.",
    draw: () => {
      const g = blank("#");
      oval(g, 13, 16, 4, 3, "%");
      oval(g, 25, 12, 3, 2, "%");
      oval(g, 28, 21, 3, 2, ",");
      oval(g, 18, 23, 2, 1, "%");
      oval(g, 8, 8, 1, 1, "%");
      oval(g, 33, 15, 1, 1, "%");
      put(g, 13, 16, "!");
      line(g, 20, 0, 20, 5, ":");
      return g;
    },
    places: [
      p("Snake Way's End", 20, 2, "Still hanging above the wreckage.", tile(20, 2, ">")),
      p("Ruins of the House", 25, 12, "A broken dome on a drifting rock.", tile(25, 12, "o")),
      p("Last Patch of Grass", 28, 21, "The largest fragment still whole.", tile(28, 21, "T")),
      p("Blast Crater", 13, 16, "Where Cell exploded."),
    ],
  },
  {
    key: "transformers-cybertron",
    theme: "transformers",
    kind: "world",
    name: "Cybertron",
    description:
      "The metal homeworld of the Transformers: plated plains crossed by highways, the Rust Sea in the south-east and the Badlands in the west.",
    draw: () => {
      const g = blank("+");
      oval(g, 9, 8, 5, 3, "%");
      oval(g, 28, 20, 7, 4, ":");
      oval(g, 28, 20, 3, 2, "~");
      line(g, 31, 9, 22, 13, "=");
      line(g, 18, 14, 10, 18, "=");
      line(g, 20, 8, 20, 11, "=");
      line(g, 0, 26, 39, 26, "=");
      return g;
    },
    places: [
      p("Iacon", 32, 5, "The Autobot capital.", (g) => {
        house(g, 27, 2, 10, 7);
        put(g, 32, 5, "o");
      }),
      p("Kaon", 8, 20, "The Decepticon stronghold and its gladiator pits.", (g) => {
        house(g, 3, 17, 10, 7);
        put(g, 8, 20, "o");
      }),
      p("Tyger Pax", 20, 5, "Site of the great battle for the AllSpark.", hall(17, 3, 7, 5)),
      p("Well of All Sparks", 20, 13, "Where new life rises from Cybertron's core.", (g) => {
        oval(g, 20, 13, 3, 2, "^");
        put(g, 20, 13, "*");
      }),
      p("Sea of Rust", 28, 20, "A wasteland of corroded metal."),
      p("Badlands", 9, 8, "Lawless wreckage west of Iacon."),
      p("Smelting Pits", 15, 22, "Kaon's molten pits.", (g) => rect(g, 14, 21, 3, 3, "!")),
      p("Vos", 4, 3, "The city of the Seekers.", hall(2, 2, 5, 3)),
      p("Praxus", 34, 14, "A city of crystal and learning.", hall(33, 13, 4, 3)),
      p("Crystal City", 13, 13, "Gleaming towers of science.", tile(13, 13, "*")),
    ],
  },
  {
    key: "transformers-earth",
    theme: "transformers",
    kind: "world",
    name: "Earth",
    description:
      "Earth, where the Ark crashed four million years ago: the Pacific to the west, desert and mountains inland, a river and its dam, highways and human cities.",
    draw: () => {
      const g = blank(",");
      rect(g, 0, 0, 7, 28, "~");
      oval(g, 6, 14, 2, 6, "~");
      oval(g, 22, 18, 8, 5, ":");
      oval(g, 16, 6, 6, 3, "^");
      oval(g, 33, 9, 4, 4, "T");
      line(g, 27, 0, 30, 27, "~");
      line(g, 8, 22, 39, 20, "=");
      line(g, 12, 4, 12, 22, "=");
      return g;
    },
    places: [
      p("The Ark — Mount St. Hilary", 16, 6, "Autobot headquarters inside the volcano.", (g) => {
        house(g, 14, 6, 5, 3);
        put(g, 16, 4, "!");
        put(g, 16, 7, "*");
      }),
      p("The Nemesis", 3, 16, "The Decepticons' sunken ship and undersea base.", (g) => {
        rect(g, 2, 15, 3, 3, "#");
        put(g, 3, 16, "D");
      }),
      p("Sherman Dam", 28, 12, "The dam Megatron's forces raided for energon.", (g) => line(g, 27, 12, 30, 12, "#")),
      p("Autobot City", 22, 24, "Metroplex, the fortress city.", hall(20, 23, 6, 4)),
      p("Portland", 10, 9, "The nearest human city.", (g) => rect(g, 9, 8, 3, 3, "+")),
      p("Central City", 35, 21, "A human city on the highway.", (g) => rect(g, 34, 20, 3, 3, "+")),
      p("Dinobot Island", 2, 5, "A lost island of prehistoric life.", isle(3, 5, 2, 2, "T", "^")),
      p("Oil Fields", 22, 17, "Rigs the Decepticons drain for energon.", (g) => {
        put(g, 21, 17, "o");
        put(g, 23, 18, "o");
        put(g, 22, 19, "o");
      }),
    ],
  },
  {
    key: "dnd5e-sword-coast",
    theme: "dnd5e",
    kind: "world",
    name: "The Sword Coast",
    description:
      "The western coast of Faerûn: the Sea of Swords to the west, the High Road running north to south, woods and mountains inland and the great desert in the far north-east.",
    draw: () => {
      const g = blank(",");
      rect(g, 0, 0, 8, 28, "~");
      oval(g, 7, 9, 2, 4, "~");
      oval(g, 8, 21, 2, 3, "~");
      oval(g, 17, 5, 5, 3, "T");
      oval(g, 15, 13, 3, 3, "^");
      oval(g, 27, 11, 6, 4, "T");
      oval(g, 36, 5, 4, 5, ":");
      rect(g, 8, 0, 20, 1, "^");
      line(g, 9, 25, 39, 22, "~");
      line(g, 11, 1, 11, 26, "=");
      line(g, 11, 9, 16, 9, "=");
      return g;
    },
    places: [
      p("Icewind Dale", 16, 0, "The frozen north beyond the Spine of the World."),
      p("Luskan", 10, 1, "The City of Sails.", town(9, 1)),
      p("Neverwinter", 10, 4, "The Jewel of the North.", (g) => rect(g, 9, 3, 3, 2, "+")),
      p("Neverwinter Wood", 18, 5, "An old forest of fey and ruins."),
      p("Phandalin", 17, 9, "A frontier mining village.", tile(17, 9, "+")),
      p("Sword Mountains", 15, 13, "Orc-haunted peaks above the High Road."),
      p("Waterdeep", 10, 16, "The City of Splendors.", (g) => rect(g, 9, 15, 3, 3, "+")),
      p("Daggerford", 12, 20, "A walled town on the Delimbiyr.", tile(12, 20, "+")),
      p("Baldur's Gate", 12, 24, "The great port on the River Chionthar.", (g) => rect(g, 11, 23, 3, 2, "+")),
      p("Candlekeep", 9, 27, "The library fortress.", tile(9, 27, "*")),
      p("High Forest", 27, 11, "The vast elven forest."),
      p("Anauroch", 36, 5, "The Great Sand Sea."),
    ],
  },
  {
    key: "murim-shadow-pavilion",
    kind: "closeup",
    places: [],
    theme: "murim",
    name: "Shadow Pavilion Stronghold",
    description:
      "A walled assassin sect compound. The great hall with its shadow altar stands to the north, disciples' quarters and the armoury flank it, with a sand training ground, a koi pond and the south gate opening onto the forest road.",
    draw: () => {
      const g = blank("T");
      rect(g, 3, 2, 34, 24, ".");
      wall(g, 3, 2, 34, 24);
      line(g, 20, 11, 20, 27, "=");
      put(g, 20, 25, "D");
      house(g, 14, 4, 13, 7);
      put(g, 20, 6, "*");
      put(g, 16, 6, "o");
      put(g, 24, 6, "o");
      put(g, 25, 5, ">");
      house(g, 5, 5, 7, 5);
      house(g, 29, 5, 6, 5);
      put(g, 31, 7, "o");
      rect(g, 6, 14, 11, 7, ":");
      oval(g, 29, 18, 3, 2, "~");
      rect(g, 24, 15, 11, 1, ",");
      rect(g, 24, 21, 11, 2, ",");
      return g;
    },
  },
  {
    key: "onepiece-marineford",
    kind: "closeup",
    places: [],
    theme: "onepiece",
    name: "Marineford",
    description:
      "Marine Headquarters. A crescent island around a bay: the fortress at the north, the Oris Plaza below it with the execution platform at its centre, the encircling harbour wall and the docks reaching into the bay.",
    draw: () => {
      const g = blank("~");
      oval(g, 20, 11, 17, 10, ".");
      oval(g, 20, 19, 10, 6, "~");
      for (let x = 9; x <= 31; x++) put(g, x, 12 + Math.round(((x - 20) / 11) ** 2 * -2) + 2, "#");
      rect(g, 12, 9, 17, 3, "+");
      put(g, 20, 10, ">");
      house(g, 14, 2, 13, 6);
      put(g, 20, 4, "*");
      put(g, 17, 4, "o");
      put(g, 23, 4, "o");
      line(g, 14, 15, 14, 19, "=");
      line(g, 26, 15, 26, 19, "=");
      line(g, 20, 14, 20, 17, "=");
      house(g, 5, 8, 5, 4);
      house(g, 31, 8, 5, 4);
      return g;
    },
  },
  {
    key: "dragonball-tournament",
    kind: "closeup",
    places: [],
    theme: "dragonball",
    name: "World Martial Arts Tournament",
    description:
      "The Tenkaichi Budokai grounds on Papaya Island. The stone ring at the centre (leaving it is a ring-out onto the grass), the fighters' hall to the north, the spectator walls around, palm groves and the beach to the south.",
    draw: () => {
      const g = blank(",");
      rect(g, 0, 25, 40, 1, ":");
      rect(g, 0, 26, 40, 2, "~");
      wall(g, 5, 2, 30, 22);
      rect(g, 13, 10, 14, 10, "+");
      house(g, 14, 3, 12, 5);
      put(g, 17, 5, "o");
      put(g, 22, 5, "o");
      line(g, 20, 8, 20, 9, "=");
      line(g, 20, 20, 20, 24, "=");
      put(g, 20, 23, "D");
      for (const [x, y] of [[2, 4], [37, 4], [2, 14], [37, 14], [2, 22], [37, 22], [8, 21], [31, 21]] as const) put(g, x, y, "T");
      rect(g, 7, 10, 3, 10, "o");
      rect(g, 30, 10, 3, 10, "o");
      return g;
    },
  },
  {
    key: "transformers-ark",
    kind: "closeup",
    places: [],
    theme: "transformers",
    name: "The Ark at Mount St. Hilary",
    description:
      "Autobot headquarters on Earth. The Ark lies buried in the side of the volcano, its crater glowing to the north; inside are the command deck with Teletraan I (shrine) and the repair bay. A desert road runs from the cave mouth to the highway, with pine woods and a river to the east.",
    draw: () => {
      const g = blank(":");
      oval(g, 19, 10, 14, 9, "^");
      oval(g, 19, 2, 2, 1, "!");
      house(g, 10, 8, 19, 7);
      put(g, 14, 10, "*");
      put(g, 13, 12, "o");
      put(g, 24, 10, "o");
      put(g, 25, 12, "o");
      line(g, 19, 9, 19, 13, "#");
      put(g, 19, 11, "D");
      line(g, 19, 15, 19, 24, "=");
      rect(g, 0, 24, 40, 1, "=");
      oval(g, 35, 14, 4, 6, "T");
      line(g, 31, 0, 34, 27, "~");
      oval(g, 5, 21, 3, 1, "%");
      return g;
    },
  },
  {
    key: "dnd5e-phandalin",
    kind: "closeup",
    places: [],
    theme: "dnd5e",
    name: "Phandalin",
    description:
      "A frontier village. The Stonehill Inn and Barthen's Provisions north of the main road, the Townmaster's Hall and the Lionshield Coster south of it, the Shrine of Luck at the crossroads, the ruins of Tresendar Manor with their cellar stairs on the eastern hill, woods to the north and a stream to the south.",
    draw: () => {
      const g = blank(",");
      rect(g, 0, 0, 40, 3, "T");
      oval(g, 4, 4, 4, 2, "T");
      line(g, 0, 24, 39, 26, "~");
      rect(g, 0, 14, 40, 1, "=");
      line(g, 20, 3, 20, 23, "=");
      house(g, 12, 9, 7, 5);
      put(g, 14, 11, "o");
      house(g, 22, 9, 6, 5);
      house(g, 12, 16, 7, 5);
      house(g, 22, 16, 6, 5);
      put(g, 21, 15, "*");
      house(g, 4, 17, 5, 4);
      oval(g, 34, 7, 4, 3, "%");
      wall(g, 32, 6, 5, 4);
      put(g, 34, 9, "D");
      put(g, 34, 7, ">");
      line(g, 34, 10, 34, 14, "=");
      return g;
    },
  },
];

export function baseMapsFor(theme: string) {
  return BASE_MAPS.filter((m) => m.theme === theme);
}

/**
 * The map ready for the table: its terrain as one tile string, plus the named places.
 * `chosen` holds the names of the famous places to include; leave it out to include all.
 */
export function buildBaseMap(map: BaseMap, chosen?: ReadonlySet<string>): { tiles: string; landmarks: Landmark[] } {
  const g = map.draw();
  const kept = map.places.filter((place) => !chosen || chosen.has(place.name));
  for (const place of kept) place.paint?.(g);
  return {
    tiles: normalizeTiles(g.map((row) => row.join("")), BASE_COLS, BASE_ROWS),
    landmarks: kept.map(({ name, x, y, note }) => ({ name, x, y, note })),
  };
}

/** Named places as stored on a map, cleaned of anything malformed or off the grid. */
export function toLandmarks(value: unknown, cols: number, rows: number): Landmark[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((v) => {
    if (typeof v !== "object" || v === null) return [];
    const o = v as Record<string, unknown>;
    const name = typeof o["name"] === "string" ? o["name"].trim().slice(0, 60) : "";
    const x = Number(o["x"]);
    const y = Number(o["y"]);
    if (!name || !Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= cols || y >= rows) return [];
    return [{ name, x, y, note: typeof o["note"] === "string" ? o["note"].slice(0, 300) : "" }];
  });
}
