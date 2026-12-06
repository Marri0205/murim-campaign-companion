// Map rules: a grid of terrain tiles, shared by everyone in a campaign.

export const MAP_COLS = 24;
export const MAP_ROWS = 16;

export const TERRAIN = [
  { char: ".", label: "Ground", color: "color-mix(in oklab, var(--muted) 85%, var(--gold))" },
  { char: "#", label: "Wall", color: "color-mix(in oklab, var(--background) 60%, black)" },
  { char: "+", label: "Floor", color: "color-mix(in oklab, var(--card) 70%, var(--gold))" },
  { char: "D", label: "Door", color: "color-mix(in oklab, var(--gold) 70%, black)" },
  { char: "=", label: "Road", color: "color-mix(in oklab, var(--muted-foreground) 45%, black)" },
  { char: "~", label: "Water", color: "color-mix(in oklab, var(--ki) 55%, black)" },
  { char: "T", label: "Forest", color: "color-mix(in oklab, oklch(0.5 0.12 150) 70%, black)" },
  { char: "^", label: "Rock", color: "color-mix(in oklab, var(--violet) 35%, black)" },
] as const;

const KNOWN = new Set<string>(TERRAIN.map((t) => t.char));

export function terrainColor(char: string) {
  return (TERRAIN.find((t) => t.char === char) ?? TERRAIN[0]).color;
}

export function emptyTiles(cols = MAP_COLS, rows = MAP_ROWS) {
  return ".".repeat(cols * rows);
}

/** Turn rows of text (from the AI or the database) into exactly cols × rows known tiles. */
export function normalizeTiles(input: string[] | string, cols = MAP_COLS, rows = MAP_ROWS) {
  const lines =
    typeof input === "string"
      ? Array.from({ length: rows }, (_, r) => input.slice(r * cols, (r + 1) * cols))
      : input;
  let out = "";
  for (let r = 0; r < rows; r++) {
    const line = lines[r] ?? "";
    for (let c = 0; c < cols; c++) {
      const ch = line[c] ?? ".";
      out += KNOWN.has(ch) ? ch : ".";
    }
  }
  return out;
}

export function paintTile(tiles: string, cols: number, x: number, y: number, char: string) {
  const i = y * cols + x;
  if (i < 0 || i >= tiles.length || !KNOWN.has(char)) return tiles;
  return tiles.slice(0, i) + char + tiles.slice(i + 1);
}

export type GeneratedNpc = {
  name: string;
  role: string;
  personality: string;
  thoughts: string;
  secret: string;
  x: number;
  y: number;
};
export type GeneratedWorld = { name: string; description: string; rows: string[]; npcs: GeneratedNpc[] };
