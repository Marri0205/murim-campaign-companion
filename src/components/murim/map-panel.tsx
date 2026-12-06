import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Sparkles, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { EmptyNote, Panel } from "@/components/murim/bits";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { generateWorld } from "@/lib/ai.functions";
import { mapQuery, npcsQuery, tokensQuery, type Character, type MapToken } from "@/lib/data";
import { clamp } from "@/lib/game";
import { MAP_COLS, MAP_ROWS, TERRAIN, emptyTiles, normalizeTiles, paintTile, terrainColor } from "@/lib/world";

type Tool = "move" | "npc" | "paint";

export function MapPanel({
  campaignId,
  characters,
  userId,
  isDm,
}: {
  campaignId: string;
  characters: Character[];
  userId: string;
  /** The Dungeon Master paints terrain, places NPCs and may move any token. */
  isDm: boolean;
}) {
  const queryClient = useQueryClient();
  const map = useQuery(mapQuery(campaignId));
  const tokens = useQuery(tokensQuery(campaignId));
  const npcs = useQuery({ ...npcsQuery(campaignId), enabled: isDm });
  const generate = useServerFn(generateWorld);

  const [selected, setSelected] = useState<string | null>(null);
  const [tool, setTool] = useState<Tool>("move");
  const [brush, setBrush] = useState("#");
  const [npcName, setNpcName] = useState("");
  const [npcId, setNpcId] = useState("");
  const [prompt, setPrompt] = useState("");
  const [drawing, setDrawing] = useState(false);

  const cols = map.data?.cols ?? MAP_COLS;
  const rows = map.data?.rows ?? MAP_ROWS;
  const tiles = normalizeTiles(map.data?.tiles || emptyTiles(cols, rows), cols, rows);
  const list = tokens.data ?? [];
  const tokenKey = ["campaign", campaignId, "tokens"];
  const mine = new Set(characters.filter((c) => c.owner_id === userId).map((c) => c.id));
  const canMove = (t: MapToken) => isDm || (t.kind === "pc" && t.character_id !== null && mine.has(t.character_id));
  const unplaced = characters.filter((c) => (isDm || c.owner_id === userId) && !list.some((t) => t.character_id === c.id));

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["campaign", campaignId] });
  const report = (error: { message: string } | null) => {
    if (error) toast.error(error.message);
    return refresh();
  };

  const saveTiles = async (next: string) => {
    queryClient.setQueryData(["campaign", campaignId, "map"], (m: typeof map.data) =>
      m ? { ...m, tiles: next } : { campaign_id: campaignId, name: "Unnamed ground", description: "", cols, rows, tiles: next, updated_at: "" },
    );
    const { error } = await supabase.from("campaign_maps").upsert({ campaign_id: campaignId, cols, rows, tiles: next });
    if (error) await report(error);
  };

  const clickTile = async (x: number, y: number) => {
    if (isDm && tool === "paint") {
      await saveTiles(paintTile(tiles, cols, x, y, brush));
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
    const token = list.find((t) => t.id === selected);
    if (!token || !canMove(token)) return;
    queryClient.setQueryData<MapToken[]>(tokenKey, (old) => old?.map((t) => (t.id === token.id ? { ...t, x, y } : t)));
    const { error } = await supabase.from("map_tokens").update({ x, y }).eq("id", token.id);
    if (error) await report(error);
  };

  const place = async (c: Character) => {
    const taken = new Set(list.map((t) => `${t.x},${t.y}`));
    let x = 0;
    let y = 0;
    for (let i = 0; i < cols * rows; i++) {
      x = i % cols;
      y = Math.floor(i / cols);
      if (tiles[i] !== "#" && tiles[i] !== "~" && !taken.has(`${x},${y}`)) break;
    }
    const { data, error } = await supabase
      .from("map_tokens")
      .insert({ campaign_id: campaignId, kind: "pc", character_id: c.id, name: c.name, x, y })
      .select("id")
      .single();
    if (data) setSelected(data.id);
    await report(error);
  };

  const drawWithAi = async () => {
    setDrawing(true);
    try {
      const result = await generate({ data: { campaignId, kind: "map", prompt } });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const w = result.world;
      const next = normalizeTiles(w.rows, MAP_COLS, MAP_ROWS);
      const saved = await supabase.from("campaign_maps").upsert({
        campaign_id: campaignId,
        name: w.name,
        description: w.description,
        cols: MAP_COLS,
        rows: MAP_ROWS,
        tiles: next,
      });
      if (saved.error) throw new Error(saved.error.message);
      await supabase.from("map_tokens").delete().eq("campaign_id", campaignId).eq("kind", "npc");
      if (w.npcs.length > 0) {
        const created = await supabase
          .from("npcs")
          .insert(w.npcs.map((n) => ({ campaign_id: campaignId, name: n.name, role: n.role, personality: n.personality, thoughts: n.thoughts, secret: n.secret })))
          .select("id, name");
        if (created.error) throw new Error(created.error.message);
        await supabase.from("map_tokens").insert(
          w.npcs.map((n, i) => ({
            campaign_id: campaignId,
            kind: "npc",
            name: n.name,
            npc_id: created.data[i]?.id ?? null,
            x: clamp(n.x, 0, MAP_COLS - 1),
            y: clamp(n.y, 0, MAP_ROWS - 1),
          })),
        );
      }
      toast.success(`${w.name} is drawn`, { description: `${w.npcs.length} NPCs placed` });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The map could not be saved");
    } finally {
      setDrawing(false);
      await refresh();
    }
  };

  const at = new Map(list.map((t) => [`${t.x},${t.y}`, t]));

  return (
    <Panel title={map.data?.name ?? "Map"} hanzi="地" className="lg:col-span-2">
      {map.data?.description ? <p className="mb-3 text-sm text-muted-foreground">{map.data.description}</p> : null}

      {isDm ? (
        <div className="mb-4 space-y-3 rounded-md border border-border bg-background/40 p-3">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Map tool">
            {(
              [
                ["move", "Move tokens"],
                ["npc", "Place NPC"],
                ["paint", "Paint terrain"],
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
          <div className="grid gap-2 border-t border-border pt-3 sm:grid-cols-[minmax(0,1fr)_auto]">
            <input
              aria-label="Describe the place for the AI"
              placeholder="Optional: describe the place, e.g. a burning tea house by a river"
              className="field"
              maxLength={600}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
            />
            <Button variant="secondary" disabled={drawing} onClick={() => void drawWithAi()}>
              <Sparkles /> {drawing ? "Drawing the map…" : "Generate map with AI"}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">Generating replaces the terrain and the NPC tokens on the map. It can take up to a minute.</p>
        </div>
      ) : null}

      <div className="overflow-x-auto">
        <div
          role="grid"
          aria-label="Campaign map"
          className="grid min-w-[600px] gap-px overflow-hidden rounded-md border border-border bg-background"
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: cols * rows }, (_, i) => {
            const x = i % cols;
            const y = Math.floor(i / cols);
            const token = at.get(`${x},${y}`);
            const isSelected = token?.id === selected;
            return (
              <button
                key={i}
                type="button"
                aria-label={token ? `${token.name} at ${x + 1}, ${y + 1}` : `Tile ${x + 1}, ${y + 1}`}
                data-token={token?.kind}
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
                {token ? (
                  <span
                    className={`absolute inset-[8%] flex items-center justify-center rounded-full border text-[0.6rem] font-semibold leading-none sm:text-xs ${
                      token.kind === "pc" ? "border-gold bg-primary text-primary-foreground" : "border-foreground/60 bg-violet text-foreground"
                    } ${isSelected ? "ring-2 ring-gold ring-offset-1 ring-offset-background" : ""}`}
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
        {isDm ? "Tap a token to pick it up, then tap a tile to move it." : "Tap your own token, then tap a tile to move there."}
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

      {list.length === 0 ? (
        <div className="mt-3">
          <EmptyNote>No one is on the map yet.</EmptyNote>
        </div>
      ) : (
        <ul className="mt-3 flex flex-wrap gap-2">
          {list.map((t) => (
            <li key={t.id} className="flex items-center gap-2 rounded-md border border-border bg-background/50 py-1 pl-2 pr-1 text-xs">
              <span aria-hidden="true" className={`size-2.5 rounded-full ${t.kind === "pc" ? "bg-primary" : "bg-violet"}`} />
              {t.name}
              <span className="text-muted-foreground">{t.kind === "pc" ? "Player" : "NPC"}</span>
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
    </Panel>
  );
}
