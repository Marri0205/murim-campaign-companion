import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Sparkles, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { EmptyNote, Panel } from "@/components/murim/bits";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { generateWorld, npcReact } from "@/lib/ai.functions";
import { gameSheet } from "@/hooks/use-systems";
import { npcsQuery, updateCharacter, type Character, type GameSystem, type Npc } from "@/lib/data";
import { parseDice } from "@/lib/game";
import { ATTITUDES, NPC_STATES, attitudeLabel, toAttitude, toNpcSheet, npcStat, type NpcAbility, type NpcSheet } from "@/lib/npc";
import { combatNumbers } from "@/lib/power";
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
          <option value="armor">Armor</option>
          <option value="tool">Tool</option>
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

type Game = ReturnType<typeof gameSheet>;

/** How the NPC feels about the party, whether it is up, and whether it acts on its own instead of being run by the Dungeon Master. */
function NpcMind({ npc, campaignId, onChange }: { npc: Npc; campaignId: string; onChange: () => Promise<unknown> }) {
  const react = useServerFn(npcReact);
  const [busy, setBusy] = useState(false);
  const [situation, setSituation] = useState("");
  const sheet = toNpcSheet(npc.sheet);
  const save = async (next: NpcSheet) => {
    const { error } = await supabase.from("npcs").update({ sheet: next as never }).eq("id", npc.id);
    if (error) toast.error(error.message);
    await onChange();
  };
  const setState = async (state: NpcSheet["state"]) => {
    if (state === sheet.state) return;
    if (state !== "alive") {
      // A death or knockout is always written into the campaign's record.
      const { error } = await supabase.from("npc_fates").insert({ campaign_id: campaignId, npc_id: npc.id, npc_name: npc.name, outcome: state === "dead" ? "killed" : "knocked_out" });
      if (error) toast.error(error.message);
    }
    await save({ ...sheet, state, hp: state === "alive" ? Math.max(1, sheet.hp) : 0 });
  };
  const decide = async () => {
    setBusy(true);
    try {
      const res = await react({ data: { campaignId, npcId: npc.id, situation } });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      await save({ ...sheet, attitude: toAttitude(res.attitude), lastAction: res.action });
      setSituation("");
      toast(`${npc.name} is ${attitudeLabel(toAttitude(res.attitude)).toLowerCase()}`, { description: res.action });
    } catch {
      toast.error("The AI helper could not be reached.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mt-3 space-y-2 border-t border-border pt-3">
      <div className="grid grid-cols-2 gap-2">
        <label className="block text-xs text-muted-foreground">
          Attitude to the party
          <select aria-label={`Attitude of ${npc.name}`} className="field mt-1" value={sheet.attitude} onChange={(e) => void save({ ...sheet, attitude: toAttitude(e.target.value) })}>
            {ATTITUDES.map((a) => (
              <option key={a.key} value={a.key}>
                {a.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-xs text-muted-foreground">
          Condition
          <select aria-label={`Condition of ${npc.name}`} className="field mt-1" value={sheet.state} onChange={(e) => void setState(NPC_STATES.find((x) => x.key === e.target.value)?.key ?? "alive")}>
            {NPC_STATES.map((x) => (
              <option key={x.key} value={x.key}>
                {x.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={sheet.independent} onChange={(e) => void save({ ...sheet, independent: e.target.checked })} aria-label={`${npc.name} acts on its own`} />
        Acts on its own
        <span className="text-xs text-muted-foreground">(you do not have to run it)</span>
      </label>
      {sheet.independent ? (
        <div className="space-y-2">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <input aria-label={`What is happening around ${npc.name}`} placeholder="What is happening? e.g. the party draws steel" maxLength={600} className="field" value={situation} onChange={(e) => setSituation(e.target.value)} />
            <Button size="sm" variant="secondary" className="h-9" disabled={busy || sheet.state !== "alive"} onClick={() => void decide()}>
              <Sparkles /> {busy ? "Deciding…" : "What does it do?"}
            </Button>
          </div>
          {sheet.lastAction ? <p className="border-l-2 border-gold pl-2 text-sm" data-testid="npc-last-action">{sheet.lastAction}</p> : null}
          <p className="text-xs text-muted-foreground">The AI decides how this NPC feels and what it does from who it is and the situation. It can turn very hostile or very friendly.</p>
        </div>
      ) : null}
    </div>
  );
}

/** Dungeon Master only: an NPC's level, health, armor, stats and abilities, in the words of the campaign's game. */
function NpcSheetEditor({ npc, game, onChange }: { npc: Npc; game: Game; onChange: () => Promise<unknown> }) {
  const sheet = toNpcSheet(npc.sheet);
  const save = async (next: NpcSheet) => {
    const { error } = await supabase.from("npcs").update({ sheet: toNpcSheet({ ...sheet, ...next }) as never }).eq("id", npc.id);
    if (error) toast.error(error.message);
    await onChange();
  };
  const numbers = combatNumbers(game.stats.map((st) => ({ label: st.label, value: npcStat(sheet, st.key) })), sheet.level);
  const basics: [keyof Pick<NpcSheet, "level" | "hp" | "maxHp" | "armor" | "energy">, string][] = [
    ["level", "Level"],
    ["hp", game.hpLabel],
    ["maxHp", `Max ${game.hpLabel}`],
    ["armor", "Armor"],
    ["energy", game.energyLabel],
  ];
  const patchAbility = (id: string, patch: Partial<NpcAbility>) => void save({ ...sheet, abilities: sheet.abilities.map((a) => (a.id === id ? { ...a, ...patch } : a)) });

  const addAbility = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const name = String(f.get("name") ?? "").trim();
    const damage = String(f.get("damage") ?? "").trim();
    if (!name) return;
    if (damage && !parseDice(damage)) {
      toast.error("Write damage as dice, for example 2d6 or 1d8+2.");
      return;
    }
    void save({ ...sheet, abilities: [...sheet.abilities, { id: crypto.randomUUID(), name, description: String(f.get("description") ?? ""), cost: Number(f.get("cost")) || 0, damage, mastery: Number(f.get("mastery")) || 0 }] });
    form.reset();
  };

  return (
    <details className="mt-3 border-t border-border pt-3" data-testid="npc-sheet">
      <summary className="cursor-pointer text-xs uppercase tracking-wider text-gold">
        Stats and abilities · Level {sheet.level} · {sheet.abilities.length} {sheet.abilities.length === 1 ? "ability" : "abilities"}
      </summary>
      <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5">
        {basics.map(([key, label]) => (
          <label key={key} className="block min-w-0 text-xs text-muted-foreground">
            <span className="block truncate">{label}</span>
            <input
              key={sheet[key]}
              type="number"
              min={0}
              aria-label={`${label} of ${npc.name}`}
              defaultValue={sheet[key]}
              className="field mt-1 tabular-nums"
              onBlur={(e) => {
                const n = Number(e.currentTarget.value);
                if (Number.isFinite(n) && n !== sheet[key]) void save({ ...sheet, [key]: n, ...(key === "maxHp" && sheet.hp === sheet.maxHp ? { hp: n } : {}) });
              }}
            />
          </label>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
        {game.stats.map((st) => (
          <label key={st.key} className="block min-w-0 text-xs text-muted-foreground">
            <span className="block truncate">{st.label}</span>
            <input
              key={npcStat(sheet, st.key)}
              type="number"
              min={1}
              max={999}
              aria-label={`${st.label} of ${npc.name}`}
              defaultValue={npcStat(sheet, st.key)}
              className="field mt-1 tabular-nums"
              onBlur={(e) => {
                const n = Number(e.currentTarget.value);
                if (Number.isFinite(n) && n !== npcStat(sheet, st.key)) void save({ ...sheet, stats: { ...sheet.stats, [st.key]: n } });
              }}
            />
          </label>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted-foreground tabular-nums">
        From these stats: initiative {numbers.initiative >= 0 ? "+" : ""}
        {numbers.initiative}, speed {numbers.speed} ft. Add this NPC to a battle from the Combat tab and it rolls initiative with that bonus.
      </p>

      <h4 className="mt-3 text-xs uppercase tracking-wider text-muted-foreground">Abilities</h4>
      {sheet.abilities.length === 0 ? <p className="mt-1 text-sm text-muted-foreground">None yet.</p> : null}
      <ul className="mt-1 space-y-1.5">
        {sheet.abilities.map((a) => (
          <li key={a.id} data-testid="npc-ability" className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-md bg-background/60 px-2 py-1.5 text-sm">
            <div className="min-w-0">
              <p className="truncate">
                {a.name}
                {a.damage ? <span className="ml-2 tabular-nums text-gold">{a.damage}</span> : null}
                {a.cost ? <span className="ml-2 text-xs text-muted-foreground tabular-nums">{a.cost} {game.energyLabel}</span> : null}
              </p>
              {a.description ? <p className="truncate text-xs text-muted-foreground">{a.description}</p> : null}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <input
                key={a.mastery}
                type="number"
                min={0}
                max={100}
                step="0.1"
                aria-label={`Mastery of ${a.name} in percent`}
                defaultValue={a.mastery}
                className="field h-8 w-16 px-1 text-center text-xs tabular-nums"
                onBlur={(e) => {
                  const n = Number(e.currentTarget.value);
                  if (Number.isFinite(n) && n !== a.mastery) patchAbility(a.id, { mastery: n });
                }}
              />
              <span className="text-xs text-muted-foreground">%</span>
              <Button size="icon" variant="ghost" aria-label={`Remove ${a.name} from ${npc.name}`} onClick={() => void save({ ...sheet, abilities: sheet.abilities.filter((x) => x.id !== a.id) })}>
                <Trash2 />
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <form onSubmit={addAbility} className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_5rem_5rem_5rem_auto]">
        <input name="name" required maxLength={60} aria-label={`Ability for ${npc.name}`} placeholder="Ability name" className="field col-span-2 sm:col-span-1" />
        <input name="damage" maxLength={20} aria-label="Ability damage dice" placeholder="2d6" className="field" />
        <input name="cost" type="number" min={0} aria-label={`Ability cost in ${game.energyLabel}`} placeholder={game.energyLabel} className="field" />
        <input name="mastery" type="number" min={0} max={100} aria-label="Starting mastery in percent" placeholder="%" className="field" />
        <Button type="submit" size="sm" variant="secondary" className="h-9">
          Add
        </Button>
        <input name="description" maxLength={300} aria-label="What the ability does" placeholder="What it does (optional)" className="field col-span-2 sm:col-span-5" />
      </form>
    </details>
  );
}

/** Dungeon Master only: the campaign's NPCs with their private thoughts and secrets. */
export function NpcPanel({ campaignId, characters, system }: { campaignId: string; characters: Character[]; system: GameSystem | null }) {
  const game = gameSheet(system);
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
      <p className="mb-3 text-xs text-muted-foreground">Only you can see this list, including what each NPC carries and can do. Open "Stats and abilities" on an NPC to set its level, stats and abilities; place NPCs on the map from the Map tab and train them with the party from the Training tab.</p>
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
            <NpcMind npc={n} campaignId={campaignId} onChange={refresh} />
            <NpcSheetEditor npc={n} game={game} onChange={refresh} />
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
