// Map rules: a grid of terrain tiles, shared by everyone in a campaign.
import { SKILLS, clamp, type Item, type ItemKind } from "@/lib/game";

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
  { char: ",", label: "Grass", color: "color-mix(in oklab, oklch(0.6 0.13 140) 45%, black)" },
  { char: ":", label: "Sand", color: "color-mix(in oklab, oklch(0.8 0.08 85) 50%, black)" },
  { char: "%", label: "Rubble", color: "color-mix(in oklab, var(--muted-foreground) 30%, var(--violet))" },
  { char: "!", label: "Fire", color: "color-mix(in oklab, var(--crimson) 75%, var(--gold))" },
  { char: ">", label: "Stairs", color: "color-mix(in oklab, var(--gold) 40%, var(--card))" },
  { char: "o", label: "Furniture", color: "color-mix(in oklab, oklch(0.5 0.07 60) 70%, black)" },
  { char: "*", label: "Shrine", color: "color-mix(in oklab, var(--violet) 75%, white)" },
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

export const MAP_SIZES = [
  { key: "standard", label: "Standard (24 × 16)", cols: MAP_COLS, rows: MAP_ROWS },
  { key: "detailed", label: "Detailed (40 × 28)", cols: 40, rows: 28 },
] as const;
export type MapSizeKey = (typeof MAP_SIZES)[number]["key"];

export function mapSize(key: string) {
  return MAP_SIZES.find((s) => s.key === key) ?? MAP_SIZES[0];
}

/** Keep the top-left of a map when it changes size; new ground is open. */
export function resizeTiles(tiles: string, fromCols: number, toCols: number, toRows: number) {
  const fromRows = Math.ceil(tiles.length / fromCols);
  const lines = Array.from({ length: fromRows }, (_, r) => tiles.slice(r * fromCols, (r + 1) * fromCols));
  return normalizeTiles(lines, toCols, toRows);
}

export type HiddenThing = { title: string; detail: string; skill: string; dc: number; x: number; y: number; radius: number };

/**
 * Which hidden things a check uncovers: the right skill, a total that meets the difficulty,
 * and the character standing within reach (a radius of 0 is found from anywhere).
 */
export function secretsFound<T extends Pick<HiddenThing, "skill" | "dc" | "x" | "y" | "radius">>(
  secrets: readonly T[],
  check: { skill: string; total: number; position: { x: number; y: number } | null },
): T[] {
  return secrets.filter((s) => {
    if (s.skill !== check.skill || check.total < s.dc) return false;
    if (s.radius <= 0) return true;
    if (!check.position) return false;
    return Math.max(Math.abs(s.x - check.position.x), Math.abs(s.y - check.position.y)) <= s.radius;
  });
}

export type GeneratedItem = { name: string; kind: string; qty: number; weight: number; description: string };
export type GeneratedSecret = { title: string; detail: string; skill: string; dc: number; x: number; y: number };

export type GeneratedNpc = {
  name: string;
  role: string;
  personality: string;
  thoughts: string;
  secret: string;
  x: number;
  y: number;
  items: GeneratedItem[];
};
export type GeneratedWorld = { name: string; description: string; rows: string[]; npcs: GeneratedNpc[]; secrets: GeneratedSecret[] };

/** Clean belongings invented by the AI into inventory items. */
export function toItems(generated: readonly GeneratedItem[], newId: () => string): Item[] {
  return generated
    .filter((g) => g.name.trim() !== "")
    .map((g) => ({
      id: newId(),
      name: g.name.trim().slice(0, 80),
      kind: (["item", "equipment", "treasure", "weapon"] as const).find((k) => k === g.kind) ?? ("item" satisfies ItemKind),
      qty: clamp(g.qty, 1, 9999),
      equipped: false,
      description: g.description.trim().slice(0, 300),
      weight: Math.min(2000, Math.max(0, Math.round((Number(g.weight) || 0) * 10) / 10)),
    }));
}

/** Clean hidden things invented by the AI so they fit the map and use a known skill. */
export function toHiddenThings(generated: readonly GeneratedSecret[], cols: number, rows: number): HiddenThing[] {
  return generated
    .filter((g) => g.title.trim() !== "")
    .map((g) => ({
      title: g.title.trim().slice(0, 80),
      detail: g.detail.trim().slice(0, 600),
      skill: SKILLS.find((k) => k.key === g.skill)?.key ?? "perception",
      dc: clamp(g.dc, 1, 40),
      x: clamp(g.x, 0, cols - 1),
      y: clamp(g.y, 0, rows - 1),
      radius: 5,
    }));
}
