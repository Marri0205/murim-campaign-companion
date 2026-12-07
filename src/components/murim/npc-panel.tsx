import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Sparkles, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { EmptyNote, Panel } from "@/components/murim/bits";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { generateWorld } from "@/lib/ai.functions";
import { npcsQuery, updateCharacter, type Character, type Npc } from "@/lib/data";
import { carriedWeight, type Item } from "@/lib/game";
import { toItems } from "@/lib/world";

/** What one NPC carries: the Dungeon Master adds to it, asks the AI, or hands an item to a character as a drop. */
function Belongings({ npc, characters, campaignId, onChange }: { npc: Npc; characters: Character[]; campaignId: string; onChange: () => Promise<unknown> }) {
  const generate = useServerFn(generateWorld);
  const [busy, setBusy] = useState(false);

  const setItems = async (items: Item[]) => {
    const { error } = await supabase.from("npcs").update({ items: items as never }).eq("id", npc.id);
    if (error) toast.error(error.message);
    await onChange();
  };

  const add = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const name = String(f.get("name") ?? "").trim();
    if (!name) return;
    const kind = String(f.get("kind") ?? "item");
    void setItems([...npc.items, ...toItems([{ name, kind, qty: Number(f.get("qty")) || 1, weight: Number(f.get("weight")) || 0, description: "" }], () => crypto.randomUUID())]);
    form.reset();
  };

  const suggest = async () => {
    setBusy(true);
    try {
      const result = await generate({ data: { campaignId, kind: "loot", prompt: "", npcId: npc.id } });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const items = toItems(result.world.npcs[0]?.items ?? [], () => crypto.randomUUID());
      await setItems([...npc.items, ...items]);
      toast.success(`${items.length} belongings added to ${npc.name}`);
    } finally {
      setBusy(false);
    }
  };

  const give = async (item: Item, characterId: string) => {
    const c = characters.find((x) => x.id === characterId);
    if (!c) return;
    try {
      await updateCharacter(c.id, { inventory: [...c.inventory, { ...item, id: crypto.randomUUID(), equipped: false }] });
      await setItems(npc.items.filter((i) => i.id !== item.id));
      toast.success(`${c.name} takes ${item.name}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The item could not be handed over");
    }
  };

  return (
    <div className="mt-3 border-t border-border pt-3">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <p className="text-xs uppercase tracking-wider text-muted-foreground">Carries · {carriedWeight(npc.items)} lb</p>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => void suggest()}>
          <Sparkles /> {busy ? "Thinking…" : "Suggest belongings"}
        </Button>
      </div>
      <ul className="mt-2 space-y-1.5">
        {npc.items.map((i) => (
          <li key={i.id} data-testid="npc-item" className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-md bg-background/60 px-2 py-1.5 text-sm">
            <div className="min-w-0">
              <p className="truncate">
                {i.name} {i.qty > 1 ? <span className="text-muted-foreground">×{i.qty}</span> : null}
                <span className="ml-2 text-xs text-muted-foreground tabular-nums">{i.weight ?? 0} lb</span>
              </p>
              {i.description ? <p className="truncate text-xs text-muted-foreground">{i.description}</p> : null}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {characters.length > 0 ? (
                <select
                  aria-label={`Give ${i.name} to a character`}
                  className="field h-8 w-28 text-xs"
                  value=""
                  onChange={(e) => {
                    if (e.target.value) void give(i, e.target.value);
                  }}
                >
                  <option value="">Drop to…</option>
                  {characters.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              ) : null}
              <Button size="icon" variant="ghost" aria-label={`Remove ${i.name} from ${npc.name}`} onClick={() => void setItems(npc.items.filter((x) => x.id !== i.id))}>
                <Trash2 />
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_7rem_4.5rem_5.5rem_auto]">
        <input name="name" required maxLength={80} aria-label={`Item for ${npc.name}`} placeholder="Item name" className="field col-span-2 sm:col-span-1" />
        <select name="kind" aria-label="Item kind" className="field">
          <option value="item">Item</option>
          <option value="equipment">Equipment</option>
          <option value="treasure">Treasure</option>
          <option value="weapon">Weapon</option>
        </select>
        <input name="qty" type="number" min={1} defaultValue={1} aria-label="Quantity" className="field" />
        <input name="weight" type="number" min={0} step="0.1" aria-label="Weight in pounds" placeholder="lb" className="field" />
        <Button type="submit" size="sm" variant="secondary" className="h-9">
          Add
        </Button>
      </form>
    </div>
  );
}

/** Dungeon Master only: the campaign's NPCs with their private thoughts and secrets. */
export function NpcPanel({ campaignId, characters }: { campaignId: string; characters: Character[] }) {
  const queryClient = useQueryClient();
  const npcs = useQuery(npcsQuery(campaignId));
  const generate = useServerFn(generateWorld);
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["campaign", campaignId] });

  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const get = (k: string) => String(f.get(k) ?? "").trim();
    if (!get("name")) return;
    const { error } = await supabase.from("npcs").insert({
      campaign_id: campaignId,
      name: get("name"),
      role: get("role"),
      personality: get("personality"),
      thoughts: get("thoughts"),
      secret: get("secret"),
    });
    if (error) toast.error(error.message);
    else form.reset();
    await refresh();
  };

  const invent = async () => {
    setBusy(true);
    try {
      const result = await generate({ data: { campaignId, kind: "npcs", prompt } });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const { error } = await supabase.from("npcs").insert(
        result.world.npcs.map((n) => ({ campaign_id: campaignId, name: n.name, role: n.role, personality: n.personality, thoughts: n.thoughts, secret: n.secret, items: toItems(n.items, () => crypto.randomUUID()) as never })),
      );
      if (error) toast.error(error.message);
      else toast.success(`${result.world.npcs.length} NPCs added`);
    } finally {
      setBusy(false);
      await refresh();
    }
  };

  return (
    <Panel title="NPCs" hanzi="人">
      <p className="mb-3 text-xs text-muted-foreground">Only you can see this list, including what each NPC carries. Place NPCs on the map from the Map tab.</p>
      <div className="mb-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
        <input
          aria-label="Describe the NPCs for the AI"
          placeholder="Optional: who do you need? e.g. rival assassins of the Black Lotus"
          className="field"
          maxLength={600}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
        />
        <Button variant="secondary" disabled={busy} onClick={() => void invent()}>
          <Sparkles /> {busy ? "Inventing NPCs…" : "Generate NPCs with AI"}
        </Button>
      </div>

      {npcs.data?.length === 0 ? <EmptyNote>No NPCs yet.</EmptyNote> : null}
      <ul className="grid gap-2 lg:grid-cols-2">
        {(npcs.data ?? []).map((n) => (
          <li key={n.id} className="rounded-md border border-border bg-background/50 p-3">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
              <div className="min-w-0">
                <p className="truncate font-display">{n.name}</p>
                <p className="truncate text-xs text-gold">{n.role}</p>
              </div>
              <Button
                size="icon"
                variant="ghost"
                aria-label={`Delete ${n.name}`}
                onClick={() => void supabase.from("npcs").delete().eq("id", n.id).then(() => refresh())}
              >
                <Trash2 />
              </Button>
            </div>
            {n.personality ? <p className="mt-2 text-sm text-muted-foreground">{n.personality}</p> : null}
            {n.thoughts ? <p className="mt-2 border-l-2 border-violet pl-2 text-sm italic">“{n.thoughts}”</p> : null}
            {n.secret ? (
              <p className="mt-2 text-xs">
                <span className="text-crimson">Secret:</span> {n.secret}
              </p>
            ) : null}
            <Belongings npc={n} characters={characters} campaignId={campaignId} onChange={refresh} />
          </li>
        ))}
      </ul>

      <form onSubmit={add} className="mt-4 grid gap-2 border-t border-border pt-4 sm:grid-cols-2">
        <input name="name" required aria-label="NPC name" placeholder="Name" className="field" />
        <input name="role" aria-label="NPC role" placeholder="Role" className="field" />
        <input name="personality" aria-label="NPC personality" placeholder="Personality" className="field sm:col-span-2" />
        <input name="thoughts" aria-label="NPC thoughts" placeholder="What are they thinking?" className="field" />
        <input name="secret" aria-label="NPC secret" placeholder="Secret" className="field" />
        <Button type="submit" className="sm:col-span-2">
          Add NPC
        </Button>
      </form>
    </Panel>
  );
}
