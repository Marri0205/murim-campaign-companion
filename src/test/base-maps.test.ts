import { describe, expect, it } from "vitest";

import { BASE_COLS, BASE_MAPS, BASE_ROWS, baseMapTiles, baseMapsFor } from "@/lib/base-maps";
import { GAMES } from "@/lib/games";
import { TERRAIN } from "@/lib/world";

describe("Ready-made worlds", () => {
  it("every built-in game has two", () => {
    for (const g of GAMES) expect(baseMapsFor(g.theme)).toHaveLength(2);
  });

  it("each fills the detailed grid with known terrain and more than one kind of it", () => {
    const known = new Set<string>(TERRAIN.map((t) => t.char));
    for (const m of BASE_MAPS) {
      const drawn = m.draw().map((row) => row.join(""));
      expect(drawn.every((row) => [...row].every((ch) => known.has(ch)))).toBe(true);
      const tiles = baseMapTiles(m);
      expect(tiles).toHaveLength(BASE_COLS * BASE_ROWS);
      expect(new Set(tiles).size).toBeGreaterThan(4);
    }
  });
});
