import { describe, expect, it } from "vitest";

import { BASE_COLS, BASE_MAPS, BASE_ROWS, baseMapsFor, buildBaseMap, toLandmarks } from "@/lib/base-maps";
import { GAMES } from "@/lib/games";
import { TERRAIN } from "@/lib/world";

const worlds = (theme: string) => baseMapsFor(theme).filter((m) => m.kind === "world").map((m) => m.name);

describe("Ready-made worlds", () => {
  it("every built-in game has a world map with famous places", () => {
    for (const g of GAMES) {
      const list = baseMapsFor(g.theme).filter((m) => m.kind === "world");
      expect(list.length).toBeGreaterThan(0);
      for (const m of list) expect(m.places.length).toBeGreaterThan(3);
    }
  });

  it("has the worlds the owner named", () => {
    expect(worlds("transformers")).toEqual(["Cybertron", "Earth"]);
    expect(worlds("dragonball")).toEqual(["Earth", "Planet Namek", "New Namek", "Planet Vegeta", "King Kai's Planet", "King Kai's Planet (after Cell)"]);
    const murim = BASE_MAPS.find((m) => m.key === "murim-world")?.places.map((x) => x.name) ?? [];
    for (const name of ["Central Plains", "Northern Steppe", "Northern Ice Palace", "Mount Hua Sect"]) expect(murim).toContain(name);
  });

  it("each fills the detailed grid with known terrain, and its places sit on the grid", () => {
    const known = new Set<string>(TERRAIN.map((t) => t.char));
    for (const m of BASE_MAPS) {
      const { tiles, landmarks } = buildBaseMap(m);
      expect(tiles).toHaveLength(BASE_COLS * BASE_ROWS);
      expect([...tiles].every((ch) => known.has(ch))).toBe(true);
      expect(landmarks).toHaveLength(m.places.length);
      expect(toLandmarks(landmarks, BASE_COLS, BASE_ROWS)).toEqual(landmarks);
      expect(new Set(landmarks.map((l) => `${l.x},${l.y}`)).size).toBe(landmarks.length);
    }
  });

  it("leaves out the famous places the Dungeon Master switches off", () => {
    const world = BASE_MAPS.find((m) => m.key === "murim-world");
    if (!world) throw new Error("missing world");
    const all = buildBaseMap(world);
    const some = buildBaseMap(world, new Set(["Mount Hua Sect"]));
    expect(some.landmarks.map((l) => l.name)).toEqual(["Mount Hua Sect"]);
    expect(some.tiles).not.toBe(all.tiles);
    expect(buildBaseMap(world, new Set()).landmarks).toEqual([]);
  });
});
