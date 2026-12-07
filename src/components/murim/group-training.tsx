import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { EmptyNote, Panel } from "@/components/murim/bits";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { npcsQuery, updateCharacter, type Campaign, type Character } from "@/lib/data";
import { MASTERY_KINDS, MAX_REPS, logGain, practise, toGrowth, toMasteryKind } from "@/lib/growth";
import { gainUnit } from "@/lib/leveling";
import { toNpcSheet, trainNpc } from "@/lib/npc";
import { toRewards } from "@/lib/rewards";
import { masterable } from "@/lib/styles";

/**
 * Dungeon Master only: one training session for the ones chosen. Characters who take part gain mastery and the
 * campaign's training amount; NPCs who take part raise the ability trained; everyone left out gains nothing.
 */
export function GroupTraining({ campaign, characters, theme }: { campaign: Campaign; characters: Character[]; theme: string }) {
  const queryClient = useQueryClient();
  const npcs = useQuery(npcsQuery(campaign.id));
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [kind, setKind] = useState(toMasteryKind("skill"));
  const [busy, setBusy] = useState(false);
  const unit = gainUnit(theme);
  const rate = toRewards(campaign.rewards).actions.practice;
  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const train = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const name = String(f.get("name") ?? "").trim();
    const intent = String(f.get("intent") ?? "").trim();
    const reps = Math.min(MAX_REPS, Math.max(1, Math.floor(Number(f.get("reps")) || 1)));
    const trainees = characters.filter((c) => picked.has(c.id));
    const npcTrainees = (npcs.data ?? []).filter((n) => picked.has(n.id));
    if (!name || trainees.length + npcTrainees.length === 0) {
      toast.error("Choose who trains and what they train.");
      return;
    }
    setBusy(true);
    try {
      const at = new Date().toISOString();
      for (const c of trainees) {
        const g = toGrowth(c.growth);
        const trained = practise(g, { name, intent, reps, kind }, () => crypto.randomUUID(), rate);
        await updateCharacter(c.id, { growth: logGain(trained, `Group training: ${name}`, trained.exp - g.exp, unit, at) });
      }
      for (const n of npcTrainees) {
        const { error } = await supabase.from("npcs").update({ sheet: trainNpc(toNpcSheet(n.sheet), name, reps, () => crypto.randomUUID(), Boolean(intent)) as never }).eq("id", n.id);
        if (error) throw new Error(error.message);
      }
      toast.success(`${trainees.length + npcTrainees.length} trained ${name}`, { description: "Nobody else gained anything." });
      form.reset();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The training could not be saved.");
    } finally {
      setBusy(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["campaign", campaign.id] }),
        queryClient.invalidateQueries({ queryKey: ["campaign-characters", campaign.id] }),
      ]);
    }
  };

  const options = masterable(theme, kind);
  const box = (id: string, label: string, note: string) => (
    <label key={id} className="flex min-w-0 items-center gap-2 rounded-md border border-border bg-background/50 px-3 py-2 text-sm">
      <input type="checkbox" checked={picked.has(id)} onChange={() => toggle(id)} aria-label={`${label} trains`} />
      <span className="min-w-0 truncate">{label}</span>
      <span className="ml-auto shrink-0 text-xs text-muted-foreground">{note}</span>
    </label>
  );

  return (
    <Panel title="Group training" hanzi="練">
      <p className="mb-3 text-sm text-muted-foreground">
        Tick the ones who train. Each character who takes part gains mastery in what is trained and {rate.toLocaleString("en-US")} {unit} for the session (more for more repetitions); each NPC who
        takes part raises that ability. Anyone not ticked gains nothing.
      </p>
      <h3 className="text-xs uppercase tracking-wider text-muted-foreground">Characters</h3>
      {characters.length === 0 ? <EmptyNote>No characters in this campaign yet.</EmptyNote> : null}
      <div className="mt-1 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{characters.map((c) => box(c.id, c.name, "Character"))}</div>
      <h3 className="mt-4 text-xs uppercase tracking-wider text-muted-foreground">NPCs</h3>
      {(npcs.data ?? []).length === 0 ? <EmptyNote>No NPCs yet. Add them in the NPCs tab.</EmptyNote> : null}
      <div className="mt-1 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{(npcs.data ?? []).map((n) => box(n.id, n.name, n.role || "NPC"))}</div>

      <form onSubmit={train} className="mt-4 grid gap-2 border-t border-border pt-4 sm:grid-cols-[10rem_minmax(0,1fr)_minmax(0,1fr)_8rem_auto]">
        <select aria-label="What kind of thing is trained" className="field" value={kind} onChange={(e) => setKind(toMasteryKind(e.target.value))}>
          {MASTERY_KINDS.map((k) => (
            <option key={k.key} value={k.key}>
              {k.label}
            </option>
          ))}
        </select>
        <input name="name" required maxLength={60} list="group-training-options" aria-label="What the group trains" placeholder="What they train" className="field" />
        <datalist id="group-training-options">
          {options.map((o) => (
            <option key={o} value={o} />
          ))}
        </datalist>
        <input name="intent" maxLength={120} aria-label="Intent of the training" placeholder="Intent (optional)" className="field" />
        <input name="reps" type="number" min={1} max={MAX_REPS} defaultValue={100} aria-label="Repetitions" className="field tabular-nums" />
        <Button type="submit" disabled={busy || picked.size === 0}>
          {busy ? "Training…" : `Train ${picked.size || ""}`.trim()}
        </Button>
      </form>
    </Panel>
  );
}
