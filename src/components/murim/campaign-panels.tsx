import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { EmptyNote, Meter, Panel } from "@/components/murim/bits";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import {
  campaignQuery,
  combatantsQuery,
  locationsQuery,
  missionsQuery,
  updateCharacter,
  type Campaign,
  type Character,
  type Combatant,
} from "@/lib/data";
import { rulesFor, useSystems } from "@/hooks/use-systems";
import { abilityMod, applyDelta, clamp, rollDice } from "@/lib/game";
import { gameOf, locationKinds } from "@/lib/games";
import { FIGHT_DIFFICULTIES } from "@/lib/leveling";
import type { FightDifficulty } from "@/lib/rewards";
import { recordFight } from "@/lib/leveling.functions";

type Result = { error: { message: string } | null };

/** Runs a write, reports a refusal, and refreshes the campaign for this screen. */
function useCampaignWrite(campaignId: string) {
  const queryClient = useQueryClient();
  return async (action: PromiseLike<Result> | Promise<void>) => {
    try {
      const result = await action;
      if (result && result.error) throw new Error(result.error.message);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "That could not be saved");
    }
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["campaign", campaignId] }),
      queryClient.invalidateQueries({ queryKey: ["campaign-characters", campaignId] }),
    ]);
  };
}

const field = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

export function PartyList({
  characters,
  selectedId,
  onSelect,
}: {
  characters: Character[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
}) {
  const systems = useSystems();
  if (characters.length === 0) return <EmptyNote>No characters have entered this campaign yet.</EmptyNote>;
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      {characters.map((c) => {
        const rules = rulesFor(c, systems);
        const body = (
          <>
            <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3">
              <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary font-hanzi text-2xl text-primary-foreground">
                {rules.badge}
              </span>
              <div className="min-w-0 text-left">
                <p className="truncate font-display">{c.name}</p>
                <p className="truncate text-xs text-muted-foreground">{rules.rank}</p>
              </div>
            </div>
            <div className="mt-3 space-y-1.5 text-left text-xs tabular-nums text-muted-foreground">
              <div className="flex justify-between">
                <span>{rules.hpLabel}</span>
                <span>
                  {c.hp.toLocaleString()} / {c.max_hp.toLocaleString()}
                </span>
              </div>
              <Meter value={c.hp} max={c.max_hp} tone="hp" label={`${c.name} HP`} />
              <div className="flex justify-between">
                <span>{rules.energyLabel}</span>
                <span>
                  {c.ki.toLocaleString()} / {c.max_ki.toLocaleString()}
                </span>
              </div>
              <Meter value={c.ki} max={c.max_ki} tone="ki" label={`${c.name} Ki`} />
            </div>
          </>
        );
        const cls = `block w-full rounded-md border p-3 ${selectedId === c.id ? "border-gold bg-accent/40" : "border-border bg-background/50"}`;
        return (
          <li key={c.id}>
            {onSelect ? (
              <button type="button" aria-pressed={selectedId === c.id} className={`${cls} hover:bg-accent/30`} onClick={() => onSelect(c.id)}>
                {body}
              </button>
            ) : (
              <div className={cls}>{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

const STATUS_TONE: Record<string, string> = {
  active: "bg-primary text-primary-foreground",
  completed: "bg-gold text-background",
  failed: "bg-muted text-muted-foreground",
};

export function MissionsPanel({ campaignId, isDm }: { campaignId: string; isDm: boolean }) {
  const missions = useQuery(missionsQuery(campaignId));
  const write = useCampaignWrite(campaignId);

  const add = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const title = field(f, "title");
    if (!title) return;
    e.currentTarget.reset();
    void write(
      supabase.from("missions").insert({
        campaign_id: campaignId,
        title,
        description: field(f, "description"),
        rank: field(f, "rank") || "C",
        reward: field(f, "reward"),
      }),
    );
  };

  return (
    <Panel title="Missions" hanzi="令">
      {missions.data?.length === 0 ? <EmptyNote>No missions have been issued.</EmptyNote> : null}
      <ul className="space-y-2">
        {(missions.data ?? []).map((m) => (
          <li key={m.id} className="rounded-md border border-border bg-background/50 p-3">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
              <div className="min-w-0">
                <p className="font-display">
                  <span className="mr-2 text-gold">[{m.rank}]</span>
                  {m.title}
                </p>
                {m.description ? <p className="mt-1 text-sm text-muted-foreground">{m.description}</p> : null}
                {m.reward ? <p className="mt-1 text-xs text-gold">Reward: {m.reward}</p> : null}
              </div>
              <span className={`shrink-0 rounded-sm px-2 py-0.5 text-xs capitalize ${STATUS_TONE[m.status] ?? ""}`}>{m.status}</span>
            </div>
            {isDm ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {(["active", "completed", "failed"] as const)
                  .filter((s) => s !== m.status)
                  .map((s) => (
                    <Button key={s} size="sm" variant="outline" onClick={() => void write(supabase.from("missions").update({ status: s }).eq("id", m.id))}>
                      Mark {s}
                    </Button>
                  ))}
                <Button size="sm" variant="ghost" onClick={() => void write(supabase.from("missions").delete().eq("id", m.id))}>
                  <Trash2 /> Delete
                </Button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      {isDm ? (
        <form onSubmit={add} className="mt-4 grid gap-2 border-t border-border pt-4 sm:grid-cols-2">
          <input name="title" required aria-label="Mission title" placeholder="Mission title" className="field" />
          <select name="rank" aria-label="Mission rank" className="field" defaultValue="C">
            {["S", "A", "B", "C", "D"].map((r) => (
              <option key={r} value={r}>
                Rank {r}
              </option>
            ))}
          </select>
          <input name="description" aria-label="Mission description" placeholder="Briefing" className="field sm:col-span-2" />
          <input name="reward" aria-label="Mission reward" placeholder="Reward" className="field" />
          <Button type="submit">Create mission</Button>
        </form>
      ) : null}
    </Panel>
  );
}

export function AtlasPanel({ campaignId, isDm }: { campaignId: string; isDm: boolean }) {
  const locations = useQuery(locationsQuery(campaignId));
  const write = useCampaignWrite(campaignId);
  // Kinds of place follow the campaign's own game: a sect belongs to Murim only.
  const theme = gameOf(useQuery(campaignQuery(campaignId)).data?.system_id ?? null, useSystems()).theme;

  const add = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const name = field(f, "name");
    if (!name) return;
    e.currentTarget.reset();
    void write(
      supabase.from("locations").insert({
        campaign_id: campaignId,
        name,
        region: field(f, "region"),
        kind: field(f, "kind") || "City",
        danger: clamp(Number(f.get("danger")), 1, 5),
        description: field(f, "description"),
      }),
    );
  };

  return (
    <Panel title="World atlas" hanzi="圖">
      {locations.data?.length === 0 ? <EmptyNote>The map is still blank.</EmptyNote> : null}
      <ul className="grid gap-2 sm:grid-cols-2">
        {(locations.data ?? []).map((l) => (
          <li key={l.id} className="rounded-md border border-border bg-background/50 p-3">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
              <div className="min-w-0">
                <p className="truncate font-display">{l.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {l.kind}
                  {l.region ? ` · ${l.region}` : ""}
                </p>
              </div>
              <span className="shrink-0 text-xs text-crimson" aria-label={`Danger ${l.danger} of 5`}>
                {"◆".repeat(l.danger)}
                <span className="text-muted-foreground/40">{"◆".repeat(5 - l.danger)}</span>
              </span>
            </div>
            {l.description ? <p className="mt-2 text-sm text-muted-foreground">{l.description}</p> : null}
            {isDm ? (
              <Button size="sm" variant="ghost" className="mt-2" onClick={() => void write(supabase.from("locations").delete().eq("id", l.id))}>
                <Trash2 /> Remove
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
      {isDm ? (
        <form onSubmit={add} className="mt-4 grid gap-2 border-t border-border pt-4 sm:grid-cols-2">
          <input name="name" required aria-label="Location name" placeholder="Location name" className="field" />
          <input name="region" aria-label="Region" placeholder="Region" className="field" />
          <select name="kind" aria-label="Location kind" className="field">
            {locationKinds(theme).map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          <select name="danger" aria-label="Danger" className="field" defaultValue="1">
            {[1, 2, 3, 4, 5].map((d) => (
              <option key={d} value={d}>
                Danger {d}
              </option>
            ))}
          </select>
          <input name="description" aria-label="Location description" placeholder="Description" className="field sm:col-span-2" />
          <Button type="submit" className="sm:col-span-2">
            Add to atlas
          </Button>
        </form>
      ) : null}
    </Panel>
  );
}

export function CombatPanel({ campaign, characters, isDm }: { campaign: Campaign; characters: Character[]; isDm: boolean }) {
  const campaignId = campaign.id;
  const combatants = useQuery(combatantsQuery(campaignId));
  const write = useCampaignWrite(campaignId);
  const queryClient = useQueryClient();
  const fought = useServerFn(recordFight);
  const [amount, setAmount] = useState(5);
  const [difficulty, setDifficulty] = useState<FightDifficulty>("even");
  /** The Dungeon Master's own amount for this fight; empty uses the amount set for its difficulty. */
  const [ownAmount, setOwnAmount] = useState("");
  const list = combatants.data ?? [];
  const byId = new Map(characters.map((c) => [c.id, c]));
  const inFight = new Set(list.map((c) => c.character_id));
  const available = characters.filter((c) => !inFight.has(c.id));

  const vitals = (c: Combatant) => {
    const ch = c.character_id ? byId.get(c.character_id) : undefined;
    return ch ? { hp: ch.hp, max: ch.max_hp, name: ch.name } : { hp: c.hp, max: c.max_hp, name: c.name };
  };

  const hit = (c: Combatant, delta: number) => {
    const v = vitals(c);
    const hp = applyDelta(v.hp, delta, v.max);
    void write(c.character_id ? updateCharacter(c.character_id, { hp }) : supabase.from("combatants").update({ hp }).eq("id", c.id));
  };

  const setCombat = (patch: Partial<Pick<Campaign, "combat_active" | "combat_round" | "combat_turn">>) =>
    write(supabase.from("campaigns").update(patch).eq("id", campaignId));

  const nextTurn = () => {
    if (list.length === 0) return;
    const index = list.findIndex((c) => c.id === campaign.combat_turn);
    const next = list[(index + 1) % list.length];
    const wrapped = index >= 0 && index + 1 >= list.length;
    void setCombat({ combat_turn: next?.id ?? null, combat_round: campaign.combat_round + (wrapped ? 1 : 0) });
  };

  const endCombat = async () => {
    // Everyone who fought gets what a fight gives in their game: power level in Dragon Ball, EXP elsewhere.
    const fighters = list.flatMap((c) => (c.character_id ? [c.character_id] : []));
    if (fighters.length > 0) {
      try {
        const res = await fought({ data: { characterIds: fighters, difficulty, ...(Number(ownAmount) >= 1 ? { amount: Math.floor(Number(ownAmount)) } : {}) } });
        setOwnAmount("");
        if (res.recorded > 0) toast.success(`Fight recorded for ${res.recorded} character${res.recorded === 1 ? "" : "s"}.`);
        await queryClient.invalidateQueries({ queryKey: ["campaign-characters", campaignId] });
      } catch {
        toast.error("The fight could not be recorded for the party.");
      }
    }
    await write(supabase.from("combatants").delete().eq("campaign_id", campaignId));
    await setCombat({ combat_active: false, combat_round: 1, combat_turn: null });
  };

  const addEnemy = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const name = field(f, "name");
    if (!name) return;
    const hp = clamp(Number(f.get("hp")), 1, 99_999);
    e.currentTarget.reset();
    void write(supabase.from("combatants").insert({ campaign_id: campaignId, name, hp, max_hp: hp, initiative: clamp(Number(f.get("initiative")), -20, 99) }));
  };

  const addCharacter = (c: Character) => {
    const r = rollDice({ count: 1, sides: 20, modifier: abilityMod(c.dexterity) });
    void write(supabase.from("combatants").insert({ campaign_id: campaignId, character_id: c.id, name: c.name, initiative: r.total, hp: c.hp, max_hp: c.max_hp }));
  };

  return (
    <Panel
      title="Combat"
      hanzi="戰"
      action={
        campaign.combat_active ? (
          <span className="rounded-sm bg-primary px-2 py-0.5 text-xs text-primary-foreground">Round {campaign.combat_round}</span>
        ) : (
          <span className="text-xs text-muted-foreground">No battle</span>
        )
      }
    >
      {isDm ? (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {campaign.combat_active ? (
            <>
              <Button onClick={nextTurn} disabled={list.length === 0}>
                Next turn
              </Button>
              <select
                aria-label="How hard the fight was"
                className="field w-auto"
                value={difficulty}
                onChange={(e) => setDifficulty(FIGHT_DIFFICULTIES.find((d) => d.key === e.target.value)?.key ?? "even")}
              >
                {FIGHT_DIFFICULTIES.map((d) => (
                  <option key={d.key} value={d.key}>
                    {d.label} fight
                  </option>
                ))}
              </select>
              <input type="number" min={1} aria-label="Own reward amount for this fight" placeholder="or own amount" value={ownAmount} onChange={(e) => setOwnAmount(e.target.value)} className="field w-32 tabular-nums" />
              <Button variant="outline" onClick={() => void endCombat()}>
                End combat
              </Button>
              <label className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
                Amount
                <input type="number" min={1} aria-label="Damage or healing amount" value={amount} onChange={(e) => setAmount(Math.max(1, Number(e.target.value) || 1))} className="field w-24 tabular-nums" />
              </label>
            </>
          ) : (
            <Button onClick={() => void setCombat({ combat_active: true, combat_round: 1, combat_turn: null })}>Start combat</Button>
          )}
        </div>
      ) : null}

      {campaign.combat_active && list.length === 0 ? <EmptyNote>No one has joined the battle yet.</EmptyNote> : null}
      {!campaign.combat_active && !isDm ? <EmptyNote>The Dungeon Master has not started a battle.</EmptyNote> : null}

      <ol className="space-y-2">
        {list.map((c) => {
          const v = vitals(c);
          const active = campaign.combat_turn === c.id;
          return (
            <li key={c.id} className={`rounded-md border p-3 ${active ? "border-gold bg-accent/40" : "border-border bg-background/50"}`}>
              <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-md border border-border font-display tabular-nums text-gold" aria-label={`Initiative ${c.initiative}`}>
                  {c.initiative}
                </span>
                <div className="min-w-0">
                  <p className="truncate">
                    {v.name}
                    {c.character_id ? null : <span className="ml-2 text-xs text-crimson">Enemy</span>}
                    {active ? <span className="ml-2 text-xs text-gold">Acting</span> : null}
                  </p>
                  <Meter value={v.hp} max={v.max} tone="hp" label={`${v.name} HP`} />
                </div>
                <span className="shrink-0 text-sm tabular-nums">
                  {v.hp.toLocaleString()} / {v.max.toLocaleString()}
                </span>
              </div>
              {isDm ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button size="sm" variant="destructive" onClick={() => hit(c, -amount)}>
                    Damage {amount}
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => hit(c, amount)}>
                    Heal {amount}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => void write(supabase.from("combatants").delete().eq("id", c.id))}>
                    <Trash2 /> Remove
                  </Button>
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>

      {isDm && campaign.combat_active ? (
        <div className="mt-4 space-y-3 border-t border-border pt-4">
          {available.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs uppercase tracking-wider text-muted-foreground">Roll initiative for</span>
              {available.map((c) => (
                <Button key={c.id} size="sm" variant="outline" onClick={() => addCharacter(c)}>
                  {c.name}
                </Button>
              ))}
            </div>
          ) : null}
          <form onSubmit={addEnemy} className="grid gap-2 sm:grid-cols-4">
            <input name="name" required aria-label="Enemy name" placeholder="Enemy name" className="field sm:col-span-1" />
            <input name="hp" type="number" min={1} defaultValue={20} aria-label="Enemy HP" className="field" />
            <input name="initiative" type="number" defaultValue={10} aria-label="Enemy initiative" className="field" />
            <Button type="submit" variant="secondary">
              Add enemy
            </Button>
          </form>
        </div>
      ) : null}
    </Panel>
  );
}
