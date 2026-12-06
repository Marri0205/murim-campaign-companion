import { BASE_COLS, BASE_ROWS, baseMapsFor, buildBaseMap, toLandmarks } from "@/lib/base-maps";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { EmptyNote } from "@/components/murim/bits";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { savedMapsQuery, type CampaignMap, type Character, type Discovery, type MapSecret, type MapToken, type SavedMap } from "@/lib/data";
import { clamp, skillInfo } from "@/lib/game";
import type { HiddenThing } from "@/lib/world";

/** Replace the hidden things on the live map and pull stray tokens back inside its edges. */
export async function applyMapContents(campaignId: string, cols: number, rows: number, secrets: HiddenThing[], tokens: MapToken[]) {
  const cleared = await supabase.from("map_secrets").delete().eq("campaign_id", campaignId);
  if (cleared.error) throw new Error(cleared.error.message);
  if (secrets.length > 0) {
    const added = await supabase.from("map_secrets").insert(
      secrets.map((s) => ({ ...s, campaign_id: campaignId, x: clamp(s.x, 0, cols - 1), y: clamp(s.y, 0, rows - 1) })),
    );
    if (added.error) throw new Error(added.error.message);
  }
  await fitTokens(cols, rows, tokens);
}

export async function fitTokens(cols: number, rows: number, tokens: MapToken[]) {
  await Promise.all(
    tokens
      .filter((t) => t.x >= cols || t.y >= rows)
      .map((t) => supabase.from("map_tokens").update({ x: Math.min(t.x, cols - 1), y: Math.min(t.y, rows - 1) }).eq("id", t.id)),
  );
}

/** Dungeon Master only: keep any number of maps and bring one back onto the table. */
export function MapLibrary({
  campaignId,
  current,
  secrets,
  tokens,
  theme,
}: {
  campaignId: string;
  current: CampaignMap | null | undefined;
  secrets: MapSecret[];
  tokens: MapToken[];
  /** The campaign's game; only its worlds are offered. */
  theme: string;
}) {
  const queryClient = useQueryClient();
  const saved = useQuery(savedMapsQuery(campaignId));
  const [busy, setBusy] = useState(false);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["campaign", campaignId] });
  const [worldKey, setWorldKey] = useState<string>(baseMapsFor(theme)[0]?.key ?? "");
  /** Famous places the Dungeon Master switched off for the chosen world. */
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set());
  const worlds = baseMapsFor(theme);
  const world = worlds.find((m) => m.key === worldKey) ?? worlds[0];

  const save = async () => {
    if (!current?.tiles) {
      toast.error("Paint or generate a map first.");
      return;
    }
    const { error } = await supabase.from("saved_maps").insert({
      campaign_id: campaignId,
      name: current.name,
      description: current.description,
      cols: current.cols,
      rows: current.rows,
      tiles: current.tiles,
      landmarks: toLandmarks(current.landmarks, current.cols, current.rows),
      secrets: secrets.map(({ title, detail, skill, dc, x, y, radius }) => ({ title, detail, skill, dc, x, y, radius })),
    });
    if (error) toast.error(error.message);
    else toast.success(`${current.name} saved to your maps`);
    await refresh();
  };

  const load = async (m: SavedMap) => {
    if (!window.confirm(`Bring "${m.name}" onto the table? It replaces the map and hidden things shown now.`)) return;
    setBusy(true);
    try {
      const put = await supabase
        .from("campaign_maps")
        .upsert({ campaign_id: campaignId, name: m.name, description: m.description, cols: m.cols, rows: m.rows, tiles: m.tiles, landmarks: toLandmarks(m.landmarks, m.cols, m.rows) });
      if (put.error) throw new Error(put.error.message);
      await applyMapContents(campaignId, m.cols, m.rows, m.secrets, tokens);
      toast.success(`${m.name} is on the table`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The map could not be loaded");
    } finally {
      setBusy(false);
      await refresh();
    }
  };

  const loadWorld = async () => {
    if (!world) return;
    const built = buildBaseMap(world, new Set(world.places.map((x) => x.name).filter((name) => !skipped.has(name))));
    if (!window.confirm(`Bring "${world.name}" onto the table? It replaces the map and hidden things shown now.`)) return;
    setBusy(true);
    try {
      const put = await supabase.from("campaign_maps").upsert({
        campaign_id: campaignId,
        name: world.name,
        description: world.description,
        cols: BASE_COLS,
        rows: BASE_ROWS,
        tiles: built.tiles,
        landmarks: built.landmarks,
      });
      if (put.error) throw new Error(put.error.message);
      await applyMapContents(campaignId, BASE_COLS, BASE_ROWS, [], tokens);
      toast.success(`${world.name} is on the table`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The map could not be loaded");
    } finally {
      setBusy(false);
      await refresh();
    }
  };

  return (
    <div className="space-y-2 border-t border-border pt-3">
      {world ? (
        <>
      <p className="text-xs uppercase tracking-wider text-muted-foreground">Ready-made worlds</p>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <select aria-label="Ready-made world" className="field" value={world?.key ?? ""} onChange={(e) => {
            setWorldKey(e.target.value);
            setSkipped(new Set());
          }}
        >
          {baseMapsFor(theme).map((m) => (
            <option key={m.key} value={m.key}>
              {m.kind === "world" ? `${m.name} (world map)` : `${m.name} (close-up)`}
            </option>
          ))}
        </select>
        <Button variant="secondary" disabled={busy} onClick={() => void loadWorld()}>
          Load world
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        {world?.description} You can repaint it, name more places yourself and save your own copy below.
      </p>
        </>
      ) : (
        <p className="text-xs text-muted-foreground">This is your own game, so it has no ready-made world: draw the map, generate one with the AI, or load one you saved.</p>
      )}
      {world && world.places.length > 0 ? (
        <fieldset>
          <legend className="mb-1 text-xs uppercase tracking-wider text-muted-foreground">Famous places to include</legend>
          <div className="grid grid-cols-2 gap-x-3 gap-y-1 sm:grid-cols-3">
            {world.places.map((place) => (
              <label key={place.name} className="flex min-w-0 items-center gap-2 text-sm" title={place.note}>
                <input
                  type="checkbox"
                  checked={!skipped.has(place.name)}
                  onChange={(e) => {
                    const next = new Set(skipped);
                    if (e.target.checked) next.delete(place.name);
                    else next.add(place.name);
                    setSkipped(next);
                  }}
                />
                <span className="truncate">{place.name}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-t border-border pt-3">
        <p className="text-xs uppercase tracking-wider text-muted-foreground">Saved maps</p>
        <Button size="sm" variant="secondary" onClick={() => void save()}>
          Save this map
        </Button>
      </div>
      {saved.data?.length === 0 ? <p className="text-xs text-muted-foreground">Nothing saved yet. Changes to the map on the table save by themselves; save a copy here to keep it for later.</p> : null}
      <ul className="grid gap-2 sm:grid-cols-2">
        {(saved.data ?? []).map((m) => (
          <li key={m.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-md border border-border bg-background/50 p-2">
            <div className="min-w-0">
              <p className="truncate text-sm">{m.name}</p>
              <p className="truncate text-xs text-muted-foreground">
                {m.cols} × {m.rows} · {m.secrets.length} hidden
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Button size="sm" variant="outline" disabled={busy} onClick={() => void load(m)}>
                Load
              </Button>
              <Button
                size="icon"
                variant="ghost"
                aria-label={`Delete saved map ${m.name}`}
                onClick={() => void supabase.from("saved_maps").delete().eq("id", m.id).then(() => refresh())}
              >
                <Trash2 />
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Dungeon Master only: every hidden thing on the map and who has found it. */
export function SecretList({
  campaignId,
  secrets,
  discoveries,
  characters,
}: {
  campaignId: string;
  secrets: MapSecret[];
  discoveries: Discovery[];
  characters: Character[];
}) {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["campaign", campaignId] });
  const nameOf = (id: string) => characters.find((c) => c.id === id)?.name ?? "Someone";

  const reveal = async (s: MapSecret, characterId: string) => {
    const { error } = await supabase
      .from("secret_discoveries")
      .upsert(
        { campaign_id: campaignId, secret_id: s.id, character_id: characterId, title: s.title, detail: s.detail, x: s.x, y: s.y },
        { onConflict: "secret_id,character_id", ignoreDuplicates: true },
      );
    if (error) toast.error(error.message);
    await refresh();
  };

  return (
    <div className="mt-4 border-t border-border pt-4">
      <p className="mb-2 text-xs uppercase tracking-wider text-muted-foreground">Hidden things (only you see these)</p>
      {secrets.length === 0 ? <EmptyNote>Nothing is hidden on this map yet.</EmptyNote> : null}
      <ul className="grid gap-2 lg:grid-cols-2">
        {secrets.map((s) => {
          const finders = discoveries.filter((d) => d.secret_id === s.id);
          const rest = characters.filter((c) => !finders.some((d) => d.character_id === c.id));
          return (
            <li key={s.id} data-testid="secret" className="rounded-md border border-border bg-background/50 p-3">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                <div className="min-w-0">
                  <p className="truncate font-display">{s.title}</p>
                  <p className="text-xs text-gold">
                    {skillInfo(s.skill).label} · difficulty {s.dc} · tile {s.x + 1}, {s.y + 1} · {s.radius > 0 ? `within ${s.radius} tiles` : "from anywhere"}
                  </p>
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Delete hidden thing ${s.title}`}
                  onClick={() => void supabase.from("map_secrets").delete().eq("id", s.id).then(() => refresh())}
                >
                  <Trash2 />
                </Button>
              </div>
              {s.detail ? <p className="mt-2 text-sm text-muted-foreground">{s.detail}</p> : null}
              <p className="mt-2 text-xs">
                {finders.length > 0 ? `Found by ${finders.map((d) => nameOf(d.character_id)).join(", ")}` : "Not found yet"}
              </p>
              {rest.length > 0 ? (
                <select
                  aria-label={`Reveal ${s.title} to a character`}
                  className="field mt-2"
                  value=""
                  onChange={(e) => {
                    if (e.target.value) void reveal(s, e.target.value);
                  }}
                >
                  <option value="">Reveal it to…</option>
                  {rest.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** What a player's own characters have uncovered. */
export function DiscoveryList({ discoveries, characters }: { discoveries: Discovery[]; characters: Character[] }) {
  if (discoveries.length === 0) return null;
  return (
    <div className="mt-4 border-t border-border pt-4">
      <p className="mb-2 text-xs uppercase tracking-wider text-muted-foreground">What you have uncovered</p>
      <ul className="grid gap-2 lg:grid-cols-2">
        {discoveries.map((d) => (
          <li key={d.id} data-testid="discovery" className="rounded-md border border-gold/40 bg-background/50 p-3">
            <p className="font-display text-gold">{d.title}</p>
            <p className="text-xs text-muted-foreground">
              {characters.find((c) => c.id === d.character_id)?.name ?? "Your character"} · tile {d.x + 1}, {d.y + 1}
            </p>
            {d.detail ? <p className="mt-2 text-sm">{d.detail}</p> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
