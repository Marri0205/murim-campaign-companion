// Ready-made worlds for the built-in games: two per game, drawn on the detailed 40 x 28 grid.
// Each is a short list of shapes instead of 1,120 typed tiles, so a world stays easy to adjust.
// Worlds for the licensed games follow the original geography; only Murim's are our own.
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

export type BaseMap = { key: string; theme: string; name: string; description: string; draw: () => Grid };

export const BASE_MAPS: readonly BaseMap[] = [
  {
    key: "murim-central-plains",
    theme: "murim",
    name: "The Central Plains",
    description:
      "The heart of the martial world. Northern peaks with the Mount Hua shrine (north-west), the Great River crossing east to west, the Murim Alliance hall at the centre, the Demonic Cult fortress in the south-east, a bamboo forest in the north-east and the western desert.",
    draw: () => {
      const g = blank(",");
      rect(g, 0, 0, 40, 3, "^");
      oval(g, 6, 5, 5, 3, "^");
      oval(g, 31, 7, 6, 3, "T");
      oval(g, 3, 22, 4, 5, ":");
      line(g, 0, 13, 39, 16, "~");
      line(g, 0, 14, 39, 17, "~");
      oval(g, 12, 21, 4, 2, "~");
      line(g, 4, 25, 36, 5, "=");
      line(g, 20, 3, 20, 27, "=");
      house(g, 17, 7, 7, 4);
      house(g, 30, 20, 7, 5);
      put(g, 33, 22, "!");
      house(g, 8, 9, 4, 3);
      put(g, 6, 5, "*");
      put(g, 6, 6, ">");
      return g;
    },
  },
  {
    key: "murim-shadow-pavilion",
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
    key: "onepiece-world",
    theme: "onepiece",
    name: "The Four Blues and the Grand Line",
    description:
      "The whole world. The Red Line runs north to south and the Grand Line crosses it east to west, meeting at Reverse Mountain. North Blue is top-left, East Blue top-right (Dawn Island, Loguetown), West Blue bottom-left, South Blue bottom-right. Paradise lies east of the Red Line (Alabasta, Water 7, Sabaody) and the New World west of it (Dressrosa, Whole Cake Island, Wano).",
    draw: () => {
      const g = blank("~");
      // The four Blues
      oval(g, 8, 4, 3, 2, ",");
      oval(g, 14, 8, 2, 1, "T");
      oval(g, 32, 4, 3, 2, ",");
      put(g, 32, 4, "+");
      oval(g, 25, 8, 2, 1, ",");
      put(g, 25, 8, "+");
      oval(g, 6, 22, 3, 2, "T");
      oval(g, 13, 19, 2, 1, ",");
      oval(g, 29, 23, 3, 2, ",");
      oval(g, 35, 20, 2, 1, "T");
      // Grand Line islands
      oval(g, 27, 13, 2, 1, ":");
      oval(g, 32, 14, 2, 1, "+");
      oval(g, 37, 13, 1, 1, "T");
      oval(g, 14, 13, 2, 1, ",");
      oval(g, 9, 14, 2, 1, "T");
      put(g, 9, 14, "^");
      oval(g, 3, 13, 2, 1, ",");
      put(g, 3, 13, "+");
      // The Red Line and Reverse Mountain
      rect(g, 19, 0, 2, 28, "^");
      rect(g, 19, 13, 2, 2, ">");
      put(g, 19, 12, "*");
      return g;
    },
  },
  {
    key: "onepiece-marineford",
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
    key: "dragonball-earth",
    theme: "dragonball",
    name: "Earth",
    description:
      "The Dragon World. West City on the west coast, Central City at the middle, Korin Tower and the Lookout north of it (shrine), Mount Paozu and Fire Mountain to the east, Diablo Desert in the south-west, the frozen north around Jingle Village, Kame House on its tiny island to the south-east and Papaya Island to the south.",
    draw: () => {
      const g = blank("~");
      oval(g, 19, 13, 16, 9, ",");
      oval(g, 18, 4, 9, 2, "^");
      oval(g, 12, 18, 5, 3, ":");
      oval(g, 28, 10, 4, 3, "T");
      oval(g, 30, 9, 2, 1, "^");
      put(g, 32, 13, "!");
      put(g, 31, 13, "^");
      rect(g, 6, 11, 3, 2, "+");
      rect(g, 19, 13, 3, 2, "+");
      put(g, 20, 9, "*");
      put(g, 20, 10, ">");
      put(g, 17, 4, "+");
      line(g, 9, 12, 18, 13, "=");
      line(g, 22, 13, 28, 12, "=");
      line(g, 20, 15, 20, 21, "=");
      oval(g, 36, 23, 1, 1, ":");
      put(g, 36, 23, "+");
      oval(g, 26, 25, 3, 1, ",");
      put(g, 26, 25, "+");
      return g;
    },
  },
  {
    key: "dragonball-tournament",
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
    key: "transformers-cybertron",
    theme: "transformers",
    name: "Cybertron",
    description:
      "The metal homeworld. Iacon, the Autobot capital, in the north-east; Kaon, the Decepticon stronghold, in the south-west with its smelting pits; Tyger Pax in the north; the Well of All Sparks at the centre; the Sea of Rust to the south-east and the Badlands in the west, joined by highways.",
    draw: () => {
      const g = blank("+");
      oval(g, 9, 8, 5, 3, "%");
      oval(g, 28, 20, 7, 4, ":");
      oval(g, 28, 20, 3, 2, "~");
      oval(g, 20, 13, 3, 2, "^");
      put(g, 20, 13, "*");
      line(g, 31, 9, 22, 13, "=");
      line(g, 18, 14, 10, 18, "=");
      line(g, 20, 8, 20, 11, "=");
      line(g, 0, 26, 39, 26, "=");
      house(g, 27, 2, 10, 7);
      put(g, 32, 5, "o");
      put(g, 30, 4, ">");
      house(g, 3, 17, 10, 7);
      put(g, 8, 20, "o");
      rect(g, 14, 21, 3, 3, "!");
      house(g, 17, 3, 7, 5);
      return g;
    },
  },
  {
    key: "transformers-ark",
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
    key: "dnd5e-sword-coast",
    theme: "dnd5e",
    name: "The Sword Coast",
    description:
      "The western coast of Faerûn. The Sea of Swords to the west; Neverwinter in the north with Neverwinter Wood beside it; Phandalin and the Sword Mountains inland; Waterdeep on the coast; Baldur's Gate in the south on the River Chionthar. The High Road joins the cities, the High Forest lies east and the Anauroch desert in the far north-east.",
    draw: () => {
      const g = blank(",");
      rect(g, 0, 0, 8, 28, "~");
      oval(g, 7, 9, 2, 4, "~");
      oval(g, 8, 21, 2, 3, "~");
      oval(g, 17, 5, 5, 3, "T");
      oval(g, 15, 13, 3, 3, "^");
      oval(g, 27, 11, 6, 4, "T");
      oval(g, 36, 5, 4, 5, ":");
      line(g, 9, 25, 39, 22, "~");
      line(g, 11, 3, 11, 26, "=");
      line(g, 11, 9, 16, 9, "=");
      rect(g, 10, 2, 3, 2, "+");
      rect(g, 10, 15, 3, 3, "+");
      rect(g, 11, 24, 3, 2, "+");
      put(g, 17, 9, "+");
      put(g, 9, 27, "*");
      return g;
    },
  },
  {
    key: "dnd5e-phandalin",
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

/** The world's terrain as one tile string, ready for the campaign map. */
export function baseMapTiles(map: BaseMap) {
  return normalizeTiles(map.draw().map((row) => row.join("")), BASE_COLS, BASE_ROWS);
}
