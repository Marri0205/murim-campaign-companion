import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { EmptyNote, Meter, Panel } from "@/components/murim/bits";
import { Button } from "@/components/ui/button";
import { themeOf, type SheetRules } from "@/hooks/use-systems";
import type { Character } from "@/lib/data";
import { toGrowth, type Gain } from "@/lib/growth";
import { DEEDS, FIGHT_DIFFICULTIES, MAX_AWARD, fightGain, gainUnit, levelPlan, type FightDifficulty } from "@/lib/leveling";
import { awardProgress, recordFight } from "@/lib/leveling.functions";
import { roleScore } from "@/lib/power";

type Props = { c: Character; canEditCore: boolean; rules: SheetRules };
const fmt = (n: number) => n.toLocaleString("en-US");
const gainLine = (g: Gain) => (g.amount > 0 ? `+${fmt(g.amount)} ${g.unit}` : "");

function planFor(c: Character, rules: SheetRules) {
  return levelPlan(themeOf(rules), c, Math.floor((roleScore(rules.stats, "constitution") - 10) / 2));
}

/** One line of progress for lists: how far the character is toward its next step, in its game's own measure. */
export function progressLine(c: Character, rules: SheetRules) {
  const plan = planFor(c, rules);
  return plan.next ? `${fmt(plan.have)} / ${fmt(plan.cost)} ${plan.unit} to ${plan.next}` : `Highest ${plan.title === "Cultivation" ? "realm" : "level"} reached`;
}

/** The character's overall power in its game's own terms, how far the next step is and what was last gained. Shown above every tab. */
export function PowerStrip({ c, rules }: Pick<Props, "c" | "rules">) {
  const plan = planFor(c, rules);
  const last = toGrowth(c.growth).log[0];
  return (
    <section className="panel p-3.5 sm:p-4" aria-label="Overall power" data-testid="power-strip">
      <p className="text-xs uppercase tracking-wider text-muted-foreground">{rules.power.title}</p>
      <p className="mt-0.5 font-display text-xl text-gold sm:text-2xl" data-testid="power-now">{rules.rank}</p>
      {plan.next ? (
        <div className="mt-2">
          <Meter label={`${plan.unit} toward ${plan.next}`} tone="gold" value={Math.min(plan.have, plan.cost)} max={plan.cost} />
          <p className="mt-1 text-xs tabular-nums text-muted-foreground" data-testid="power-progress">
            {fmt(plan.have)} / {fmt(plan.cost)} {plan.unit} for <span className="text-foreground">{plan.next}</span>
            {plan.ready ? " · ready: take the step in Training" : ""}
          </p>
        </div>
      ) : null}
      {last ? (
        <p className="mt-1 text-xs text-muted-foreground" data-testid="power-last">
          Last gained: <span className="text-foreground">{gainLine(last) || last.what}</span>
          {gainLine(last) ? ` · ${last.what}` : ""}
        </p>
      ) : null}
    </section>
  );
}

/** Fights (the harder, the more they give), rewards for anything else, and the list of what was gained. */
export function FightingTab({ c, canEditCore, rules }: Props) {
  const queryClient = useQueryClient();
  const fought = useServerFn(recordFight);
  const award = useServerFn(awardProgress);
  const [busy, setBusy] = useState(false);
  const theme = themeOf(rules);
  const unit = gainUnit(theme);
  const g = toGrowth(c.growth);
  const who = c.campaign_id ? "The Dungeon Master" : "You";

  const run = async (work: () => Promise<string | null>) => {
    setBusy(true);
    try {
      const error = await work();
      if (error) toast.error(error);
      await Promise.all([queryClient.invalidateQueries({ queryKey: ["character", c.id] }), queryClient.invalidateQueries({ queryKey: ["campaign-characters"] })]);
    } catch {
      toast.error("That could not be saved. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const fight = (difficulty: FightDifficulty, label: string, gain: number) =>
    run(async () => {
      const res = await fought({ data: { characterIds: [c.id], difficulty } });
      if (res.recorded === 0) return "Only the Dungeon Master records fights inside a campaign.";
      toast.success(`${label} fight: +${fmt(gain)} ${unit}`);
      return null;
    });

  const reward = (what: string, amount: number) =>
    run(async () => {
      const res = await award({ data: { characterId: c.id, what, amount } });
      if (!res.ok) return res.error;
      toast.success(`${what}: +${fmt(amount)} ${unit}`);
      return null;
    });

  const custom = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const what = String(f.get("what") ?? "").trim().slice(0, 80);
    const amount = Math.min(MAX_AWARD, Math.floor(Number(f.get("amount")) || 0));
    if (!what || amount < 1) return;
    e.currentTarget.reset();
    void reward(what, amount);
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Fights" hanzi="戰">
        <p className="font-display text-4xl tabular-nums text-gold" data-testid="fights">
          {fmt(g.fights)} <span className="text-base text-muted-foreground">fought</span>
        </p>
        <ul className="mt-3 grid gap-2">
          {FIGHT_DIFFICULTIES.map((d) => {
            const gain = fightGain(theme, c, d.key);
            return (
              <li key={d.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-md border border-border bg-background/50 px-3 py-2">
                <div className="min-w-0">
                  <p className="font-medium">{d.label}</p>
                  <p className="truncate text-xs text-muted-foreground">{d.note}</p>
                </div>
                {canEditCore ? (
                  <Button variant="secondary" disabled={busy} aria-label={`Record ${d.label.toLowerCase()} fight`} onClick={() => void fight(d.key, d.label, gain)}>
                    +{fmt(gain)} {unit}
                  </Button>
                ) : (
                  <span className="shrink-0 text-sm tabular-nums text-gold">
                    +{fmt(gain)} {unit}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-xs text-muted-foreground">
          The harder the fight, the more it gives. {who} record{c.campaign_id ? "s" : ""} each fight and say{c.campaign_id ? "s" : ""} how hard it was
          {c.campaign_id ? "; ending combat in the campaign records it for everyone who fought" : ""}. A fight only adds toward the next step: the level never rises by itself.
        </p>
      </Panel>

      <Panel title="Other deeds" hanzi="功">
        <p className="text-sm text-muted-foreground">
          Fighting is not the only way to grow: quests, discoveries and anything else worth rewarding add {unit} toward the next step too.
        </p>
        {canEditCore ? (
          <>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {DEEDS.map((d) => (
                <Button key={d.label} variant="secondary" disabled={busy} className="h-auto whitespace-normal py-2" onClick={() => void reward(d.label, d.amount)}>
                  {d.label} (+{d.amount})
                </Button>
              ))}
            </div>
            <form onSubmit={custom} className="mt-3 grid grid-cols-[minmax(0,1fr)_6rem_auto] gap-2 border-t border-border pt-3">
              <input name="what" required maxLength={80} aria-label="What it was for" placeholder="What it was for" className="field" />
              <input name="amount" type="number" min={1} max={MAX_AWARD} defaultValue={5} aria-label={`${unit} to give`} className="field tabular-nums" />
              <Button type="submit" disabled={busy}>
                Give
              </Button>
            </form>
          </>
        ) : (
          <p className="mt-3 text-xs text-muted-foreground">Inside a campaign the Dungeon Master gives these rewards.</p>
        )}
      </Panel>

      <Panel title="What was gained" hanzi="錄" className="lg:col-span-2">
        {g.log.length === 0 ? (
          <EmptyNote>Nothing gained yet. Fights, training, exploring and other deeds show up here.</EmptyNote>
        ) : (
          <ul className="divide-y divide-border" data-testid="gains">
            {g.log.map((e, i) => (
              <li key={`${e.at}-${i}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3 py-2">
                <div className="min-w-0">
                  <p className="truncate">{e.what}</p>
                  {e.at ? <p className="text-xs text-muted-foreground">{e.at.slice(0, 10)}</p> : null}
                </div>
                <span className="shrink-0 tabular-nums text-gold">{gainLine(e)}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-muted-foreground">The last 30 gains are kept.</p>
      </Panel>
    </div>
  );
}
