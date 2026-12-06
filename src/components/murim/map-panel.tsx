import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Minus, Plus, Sparkles, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { EditableText, EmptyNote, Panel } from "@/components/murim/bits";
import { DiscoveryList, MapLibrary, SecretList, applyMapContents, fitTokens } from "@/components/murim/map-extras";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { generateWorld } from "@/lib/ai.functions";
import { discoveriesQuery, mapQuery, npcsQuery, secretsQuery, tokensQuery, type Character, type MapToken } from "@/lib/data";
import { SKILLS, clamp } from "@/lib/game";
import {
  MAP_COLS,
  MAP_ROWS,
  MAP_SIZES,
  TERRAIN,
  emptyTiles,
  mapSize,
  normalizeTiles,
  paintTile,
  resizeTiles,
  terrainColor,
  toHiddenThings,
  toItems,
  type MapSizeKey,
} from "@/lib/world";

type Tool = "move" | "npc" | "paint" | "secret";
const BLOCKED = new Set(["#", "~", "^", "!"]);
const KIND_LABEL: Record<string, string> = { pc: "Player", npc: "NPC", mount: "Mount", summon: "Summon" };
const TOKEN_STYLE: Record<string, string> = {
  pc: "border-gold bg-primary text-primary-foreground",
  npc: "border-foreground/60 bg-violet text-foreground",
  mount: "border-gold bg-card text-gold",
  summon: "border-violet bg-background text-foreground",
};
const DOT_STYLE: Record<string, string> = { pc: "bg-primary", npc: "bg-violet", mount: "bg-gold", summon: "border border-violet bg-background" };

export function MapPanel({
  campaignId,
  characters,
  userId,
  isDm,
}: {
  campaignId: string;
  characters: Character[];
  userId: string;
  /** The Dungeon Master paints terrain, places NPCs and hidden things, and may move any token. */
  isDm: boolean;
}) {
  const queryClient = useQueryClient();
  const map = useQuery(mapQuery(campaignId));
  const tokens = useQuery(tokensQuery(campaignId));
  const npcs = useQuery({ ...npcsQuery(campaignId), enabled: isDm });
  const secrets = useQuery({ ...secretsQuery(campaignId), enabled: isDm });
  const discoveries = useQuery(discoveriesQuery(campaignId));
  const generate = useServerFn(generateWorld);

  const [selected, setSelected] = useState<string | null>(null);
  const [tool, setTool] = useState<Tool>("move");
  const [brush, setBrush] = useState("#");
  const [npcName, setNpcName] = useState("");
  const [npcId, setNpcId] = useState("");
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState<"map" | "secrets" | null>(null);
  const [zoom, setZoom] = useState(26);
  const [hidden, setHidden] = useState({ title: "", detail: "", skill: "perception", dc: 12, radius: 5 });

  const cols = map.data?.cols ?? MAP_COLS;
  const rows = map.data?.rows ?? MAP_ROWS;
  const sizeKey: MapSizeKey = cols > MAP_COLS ? "detailed" : "standard";
  const tiles = normalizeTiles(map.data?.tiles || emptyTiles(cols, rows), cols, rows);
  const list = tokens.data ?? [];
  const secretList = secrets.data ?? [];
  const found = discoveries.data ?? [];
  const tokenKey = ["campaign", campaignId, "tokens"];
  const myCharacters = characters.filter((c) => c.owner_id === userId);
  const mine = new Set(myCharacters.map((c) => c.id));
  /** Players move only themselves, their mounts and their summons. */
  const canMove = (t: MapToken) =>
    isDm ||
    (t.kind === "pc" && t.character_id !== null && mine.has(t.character_id)) ||
    ((t.kind === "mount" || t.kind === "summon") && t.owner_character_id !== null && mine.has(t.owner_character_id));
  const unplaced = characters.filter((c) => (isDm || c.owner_id === userId) && !list.some((t) => t.character_id === c.id));

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["campaign", campaignId] });
  const report = (error: { message: string } | null) => {
    if (error) toast.error(error.message);
    return refresh();
  };

  const saveMap = async (change: { tiles?: string; name?: string; description?: string; cols?: number; rows?: number }) => {
    const next = { campaign_id: campaignId, cols, rows, tiles, ...change };
    queryClient.setQueryData(["campaign", campaignId, "map"], (m: typeof map.data) =>
      m ? { ...m, ...next } : { name: "Unnamed ground", description: "", updated_at: "", ...next },
    );
    const { error } = await supabase.from("campaign_maps").upsert(next);
    if (error) await report(error);
  };

  const changeSize = async (key: string) => {
    const size = mapSize(key);
    if (size.cols === cols && size.rows === rows) return;
    await saveMap({ cols: size.cols, rows: size.rows, tiles: resizeTiles(tiles, cols, size.cols, size.rows) });
    await fitTokens(size.cols, size.rows, list);
    await Promise.all(
      secretList
        .filter((s) => s.x >= size.cols || s.y >= size.rows)
        .map((s) => supabase.from("map_secrets").update({ x: Math.min(s.x, size.cols - 1), y: Math.min(s.y, size.rows - 1) }).eq("id", s.id)),
    );
    await refresh();
  };

  /** The nearest open, walkable tile to a point. */
  const freeTile = (near: { x: number; y: number } = { x: 0, y: 0 }) => {
    const taken = new Set(list.map((t) => `${t.x},${t.y}`));
    let best = near;
    let bestDist = Number.POSITIVE_INFINITY;
    for (let i = 0; i < cols * rows; i++) {
      const x = i % cols;
      const y = Math.floor(i / cols);
      const dist = Math.max(Math.abs(x - near.x), Math.abs(y - near.y));
      if (dist < bestDist && !BLOCKED.has(tiles[i] ?? ".") && !taken.has(`${x},${y}`)) {
        best = { x, y };
        bestDist = dist;
      }
    }
    return best;
  };

  const clickTile = async (x: number, y: number) => {
    if (isDm && tool === "paint") {
      await saveMap({ tiles: paintTile(tiles, cols, x, y, brush) });
      return;
    }
    if (isDm && tool === "npc") {
      const npc = npcs.data?.find((n) => n.id === npcId);
      const name = npc?.name ?? npcName.trim();
      if (!name) {
        toast.error("Name the NPC or pick one from your list first.");
        return;
      }
      const { error } = await supabase
        .from("map_tokens")
        .insert({ campaign_id: campaignId, kind: "npc", name, x, y, npc_id: npc?.id ?? null });
      setNpcName("");
      await report(error);
      return;
    }
    if (isDm && tool === "secret") {
      if (!hidden.title.trim()) {
        toast.error("Say what is hidden first.");
        return;
      }
      const { error } = await supabase.from("map_secrets").insert({
        campaign_id: campaignId,
        title: hidden.title.trim(),
        detail: hidden.detail.trim(),
        skill: hidden.skill,
        dc: clamp(hidden.dc, 1, 40),
        radius: clamp(hidden.radius, 0, 60),
        x,
        y,
      });
      if (!error) setHidden((h) => ({ ...h, title: "", detail: "" }));
      await report(error);
      return;
    }
    const token = list.find((t) => t.id === selected);
    if (!token || !canMove(token)) return;
    queryClient.setQueryData<MapToken[]>(tokenKey, (old) => old?.map((t) => (t.id === token.id ? { ...t, x, y } : t)));
    const { error } = await supabase.from("map_tokens").update({ x, y }).eq("id", token.id);
    if (error) await report(error);
  };

  const place = async (c: Character) => {
    const { x, y } = freeTile();
    const { data, error } = await supabase
      .from("map_tokens")
      .insert({ campaign_id: campaignId, kind: "pc", character_id: c.id, name: c.name, x, y })
      .select("id")
      .single();
    if (data) setSelected(data.id);
    await report(error);
  };

  const placeCompanion = async (ownerId: string, kind: "mount" | "summon", name: string) => {
    const owner = list.find((t) => t.character_id === ownerId);
    const { x, y } = freeTile(owner ?? undefined);
    const { data, error } = await supabase
      .from("map_tokens")
      .insert({ campaign_id: campaignId, kind, owner_character_id: ownerId, name, x, y })
      .select("id")
      .single();
    if (data) setSelected(data.id);
    await report(error);
  };

  const addCompanion = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const name = String(f.get("name") ?? "").trim();
    const ownerId = String(f.get("owner") ?? "");
    if (!name || !mine.has(ownerId)) return;
    void placeCompanion(ownerId, f.get("kind") === "mount" ? "mount" : "summon", name);
    form.reset();
  };

  const drawWithAi = async (size: MapSizeKey) => {
    setBusy("map");
    try {
      const result = await generate({ data: { campaignId, kind: "map", prompt, size } });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const w = result.world;
      const dims = mapSize(size);
      const saved = await supabase.from("campaign_maps").upsert({
        campaign_id: campaignId,
        name: w.name,
        description: w.description,
        cols: dims.cols,
        rows: dims.rows,
        tiles: normalizeTiles(w.rows, dims.cols, dims.rows),
      });
      if (saved.error) throw new Error(saved.error.message);
      await supabase.from("map_tokens").delete().eq("campaign_id", campaignId).eq("kind", "npc");
      await applyMapContents(campaignId, dims.cols, dims.rows, toHiddenThings(w.secrets, dims.cols, dims.rows), list.filter((t) => t.kind !== "npc"));
      if (w.npcs.length > 0) {
        const created = await supabase
          .from("npcs")
          .insert(
            w.npcs.map((n) => ({
              campaign_id: campaignId,
              name: n.name,
              role: n.role,
              personality: n.personality,
              thoughts: n.thoughts,
              secret: n.secret,
              items: toItems(n.items, () => crypto.randomUUID()) as never,
            })),
          )
          .select("id, name");
        if (created.error) throw new Error(created.error.message);
        await supabase.from("map_tokens").insert(
          w.npcs.map((n, i) => ({
            campaign_id: campaignId,
            kind: "npc",
            name: n.name,
            npc_id: created.data[i]?.id ?? null,
            x: clamp(n.x, 0, dims.cols - 1),
            y: clamp(n.y, 0, dims.rows - 1),
          })),
        );
      }
      toast.success(`${w.name} is drawn`, { description: `${w.npcs.length} NPCs placed, ${w.secrets.length} things hidden` });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The map could not be saved");
    } finally {
      setBusy(null);
      await refresh();
    }
  };

  const hideWithAi = async () => {
    setBusy("secrets");
    try {
      const result = await generate({ data: { campaignId, kind: "secrets", prompt, size: sizeKey } });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const things = toHiddenThings(result.world.secrets, cols, rows);
      const { error } = await supabase.from("map_secrets").insert(things.map((s) => ({ ...s, campaign_id: campaignId })));
      if (error) toast.error(error.message);
      else toast.success(`${things.length} hidden things added`);
    } finally {
      setBusy(null);
      await refresh();
    }
  };

  const at = new Map(list.map((t) => [`${t.x},${t.y}`, t]));
  const marks = new Map<string, string>();
  if (isDm) for (const s of secretList) marks.set(`${s.x},${s.y}`, s.title);
  else for (const d of found) marks.set(`${d.x},${d.y}`, d.title);
  const myShadows = myCharacters.flatMap((c) =>
    c.shadows
      .filter((s) => s.summoned && !list.some((t) => t.kind === "summon" && t.owner_character_id === c.id && t.name === s.name))
      .map((s) => ({ ownerId: c.id, name: s.name })),
  );

  return (
    <Panel
      title={map.data?.name ?? "Map"}
      hanzi="地"
      className="lg:col-span-2"
      action={
        <div className="flex items-center gap-1" role="group" aria-label="Zoom">
          <Button size="icon" variant="outline" aria-label="Zoom out" disabled={zoom <= 14} onClick={() => setZoom((z) => Math.max(14, z - 6))}>
            <Minus />
          </Button>
          <Button size="icon" variant="outline" aria-label="Zoom in" disabled={zoom >= 56} onClick={() => setZoom((z) => Math.min(56, z + 6))}>
            <Plus />
          </Button>
        </div>
      }
    >
      {map.data?.description ? <p className="mb-3 text-sm text-muted-foreground">{map.data.description}</p> : null}

      {isDm ? (
        <div className="mb-4 space-y-3 rounded-md border border-border bg-background/40 p-3">
          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
            <EditableText label="Map name" placeholder="Name this map" value={map.data?.name ?? ""} onCommit={(name) => void saveMap({ name: name || "Unnamed ground" })} />
            <select aria-label="Map size" className="field sm:w-48" value={sizeKey} onChange={(e) => void changeSize(e.target.value)}>
              {MAP_SIZES.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Map tool">
            {(
              [
                ["move", "Move tokens"],
                ["npc", "Place NPC"],
                ["paint", "Paint terrain"],
                ["secret", "Hide something"],
              ] as const
            ).map(([key, label]) => (
              <Button key={key} size="sm" variant={tool === key ? "default" : "outline"} aria-pressed={tool === key} onClick={() => setTool(key)}>
                {label}
              </Button>
            ))}
          </div>
          {tool === "npc" ? (
            <div className="grid gap-2 sm:grid-cols-2">
              <select aria-label="NPC from your list" className="field" value={npcId} onChange={(e) => setNpcId(e.target.value)}>
                <option value="">New NPC by name…</option>
                {(npcs.data ?? []).map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name}
                  </option>
                ))}
              </select>
              {npcId === "" ? (
                <input aria-label="NPC name" placeholder="NPC name, then tap a tile" className="field" value={npcName} onChange={(e) => setNpcName(e.target.value)} />
              ) : (
                <p className="self-center text-sm text-muted-foreground">Tap a tile to place them.</p>
              )}
            </div>
          ) : null}
          {tool === "paint" ? (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Terrain">
              {TERRAIN.map((t) => (
                <button
                  key={t.char}
                  type="button"
                  aria-pressed={brush === t.char}
                  onClick={() => setBrush(t.char)}
                  className={`flex items-center gap-2 rounded-md border px-2 py-1 text-xs ${brush === t.char ? "border-gold" : "border-border"}`}
                >
                  <span aria-hidden="true" className="size-4 rounded-sm border border-border" style={{ background: t.color }} />
                  {t.label}
                </button>
              ))}
            </div>
          ) : null}
          {tool === "secret" ? (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <input aria-label="What is hidden" placeholder="What is hidden, e.g. Loose floorboard" className="field sm:col-span-2" maxLength={80} value={hidden.title} onChange={(e) => setHidden({ ...hidden, title: e.target.value })} />
              <select aria-label="Skill that finds it" className="field" value={hidden.skill} onChange={(e) => setHidden({ ...hidden, skill: e.target.value })}>
                {SKILLS.map((k) => (
                  <option key={k.key} value={k.key}>
                    {k.label}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input aria-label="Difficulty" title="Difficulty" type="number" min={1} max={40} className="field tabular-nums" value={hidden.dc} onChange={(e) => setHidden({ ...hidden, dc: Number(e.target.value) || 1 })} />
                <input aria-label="Reach in tiles (0 for anywhere)" title="Reach in tiles (0 for anywhere)" type="number" min={0} max={60} className="field tabular-nums" value={hidden.radius} onChange={(e) => setHidden({ ...hidden, radius: Number(e.target.value) || 0 })} />
              </div>
              <input aria-label="What the character learns" placeholder="What the character learns when they find it" className="field sm:col-span-2 lg:col-span-4" maxLength={600} value={hidden.detail} onChange={(e) => setHidden({ ...hidden, detail: e.target.value })} />
              <p className="text-xs text-muted-foreground sm:col-span-2 lg:col-span-4">
                Set the difficulty and how many tiles away it can be noticed, then tap the tile where it is.
              </p>
            </div>
          ) : null}
          <div className="grid gap-2 border-t border-border pt-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
            <input
              aria-label="Describe the place for the AI"
              placeholder="Optional: describe the place, e.g. a burning tea house by a river"
              className="field"
              maxLength={600}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
            />
            <Button variant="secondary" disabled={busy !== null} onClick={() => void drawWithAi(sizeKey)}>
              <Sparkles /> {busy === "map" ? "Drawing the map…" : "Generate map with AI"}
            </Button>
            <Button variant="outline" disabled={busy !== null} onClick={() => void hideWithAi()}>
              <Sparkles /> {busy === "secrets" ? "Hiding things…" : "Suggest hidden things"}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Generating a map replaces the terrain, the NPC tokens and the hidden things, in the size chosen above. It can take up to a minute.
          </p>
          <MapLibrary campaignId={campaignId} current={map.data} secrets={secretList} tokens={list} />
        </div>
      ) : null}

      <div className="max-h-[75vh] overflow-auto rounded-md border border-border">
        <div
          role="grid"
          aria-label="Campaign map"
          className="grid gap-px bg-background"
          style={{ gridTemplateColumns: `repeat(${cols}, ${zoom}px)`, width: "max-content" }}
        >
          {Array.from({ length: cols * rows }, (_, i) => {
            const x = i % cols;
            const y = Math.floor(i / cols);
            const token = at.get(`${x},${y}`);
            const mark = marks.get(`${x},${y}`);
            const isSelected = token?.id === selected;
            return (
              <button
                key={i}
                type="button"
                aria-label={`${token ? `${token.name} at ${x + 1}, ${y + 1}` : `Tile ${x + 1}, ${y + 1}`}${mark ? ` — hidden: ${mark}` : ""}`}
                title={mark}
                data-token={token?.kind}
                data-hidden={mark ? "true" : undefined}
                className="relative aspect-square min-w-0 hover:brightness-150 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-ring"
                style={{ background: terrainColor(tiles[i] ?? ".") }}
                onClick={() => {
                  if (token && tool === "move") {
                    if (canMove(token)) setSelected(isSelected ? null : token.id);
                    return;
                  }
                  void clickTile(x, y);
                }}
              >
                {mark ? <span aria-hidden="true" className="absolute right-0 top-0 size-[38%] rounded-bl-full bg-gold" /> : null}
                {token ? (
                  <span
                    className={`absolute inset-[8%] flex items-center justify-center border font-semibold leading-none ${token.kind === "mount" ? "rounded-md" : "rounded-full"} ${TOKEN_STYLE[token.kind] ?? TOKEN_STYLE["npc"]} ${isSelected ? "ring-2 ring-gold ring-offset-1 ring-offset-background" : ""}`}
                    style={{ fontSize: `${Math.max(8, zoom * 0.38)}px` }}
                  >
                    {token.name.slice(0, 2)}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      <p className="mt-3 text-xs text-muted-foreground">
        {isDm
          ? "Tap a token to pick it up, then tap a tile to move it. Gold corners mark hidden things."
          : "Tap your own character, mount or summon, then tap a tile to move there. Gold corners mark what you have uncovered."}
      </p>

      {unplaced.length > 0 ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs uppercase tracking-wider text-muted-foreground">Put on the map</span>
          {unplaced.map((c) => (
            <Button key={c.id} size="sm" variant="outline" onClick={() => void place(c)}>
              {c.name}
            </Button>
          ))}
        </div>
      ) : null}

      {myCharacters.length > 0 ? (
        <div className="mt-3 space-y-2">
          {myShadows.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs uppercase tracking-wider text-muted-foreground">Summoned shadows</span>
              {myShadows.map((s) => (
                <Button key={`${s.ownerId}-${s.name}`} size="sm" variant="outline" onClick={() => void placeCompanion(s.ownerId, "summon", s.name)}>
                  {s.name}
                </Button>
              ))}
            </div>
          ) : null}
          <form onSubmit={addCompanion} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto]">
            <input name="name" required maxLength={40} aria-label="Mount or summon name" placeholder="Add a mount or summon, e.g. Black Wind" className="field" />
            <select name="kind" aria-label="Mount or summon" className="field sm:w-32">
              <option value="mount">Mount</option>
              <option value="summon">Summon</option>
            </select>
            <select name="owner" aria-label="Belongs to" className="field sm:w-40" hidden={myCharacters.length === 1}>
              {myCharacters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <Button type="submit" variant="secondary">
              Put on the map
            </Button>
          </form>
        </div>
      ) : null}

      {list.length === 0 ? (
        <div className="mt-3">
          <EmptyNote>No one is on the map yet.</EmptyNote>
        </div>
      ) : (
        <ul className="mt-3 flex flex-wrap gap-2">
          {list.map((t) => (
            <li key={t.id} className="flex items-center gap-2 rounded-md border border-border bg-background/50 py-1 pl-2 pr-1 text-xs">
              <span aria-hidden="true" className={`size-2.5 rounded-full ${DOT_STYLE[t.kind] ?? "bg-violet"}`} />
              {t.name}
              <span className="text-muted-foreground">{KIND_LABEL[t.kind] ?? "NPC"}</span>
              {canMove(t) ? (
                <button
                  type="button"
                  aria-label={`Remove ${t.name} from the map`}
                  className="rounded-sm p-1 text-muted-foreground hover:text-destructive"
                  onClick={() => void supabase.from("map_tokens").delete().eq("id", t.id).then(({ error }) => report(error))}
                >
                  <Trash2 className="size-3.5" />
                </button>
              ) : (
                <span className="w-1" />
              )}
            </li>
          ))}
        </ul>
      )}

      {isDm ? (
        <SecretList campaignId={campaignId} secrets={secretList} discoveries={found} characters={characters} />
      ) : (
        <DiscoveryList discoveries={found} characters={characters} />
      )}
    </Panel>
  );
}
