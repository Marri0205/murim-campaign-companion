import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { EmptyNote } from "@/components/murim/bits";
import { Button } from "@/components/ui/button";
import { logRoll, rollsQuery, type DiceRoll } from "@/lib/data";
import {
  abilityMod,
  formatMod,
  proficiencyBonus,
  rollDice,
  type RollMode,
  type RollResult,
  type RollSpec,
} from "@/lib/game";
import { cn } from "@/lib/utils";

const DICE = [4, 6, 8, 10, 12, 20, 100];

/** Rolls, records the roll (shared with the campaign when there is one) and returns the result. */
export function useRoller(opts: { userId: string; campaignId: string | null; roller: string }) {
  const queryClient = useQueryClient();
  return async (spec: RollSpec, label: string): Promise<RollResult> => {
    const result = rollDice(spec);
    try {
      await logRoll({
        user_id: opts.userId,
        campaign_id: opts.campaignId,
        roller: opts.roller,
        label,
        expression: result.expression,
        total: result.total,
        detail: result.detail,
      });
      await queryClient.invalidateQueries({
        queryKey: opts.campaignId ? ["campaign", opts.campaignId, "rolls"] : ["rolls", opts.userId],
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The roll could not be recorded");
    }
    return result;
  };
}

export function RollFeed({ rolls }: { rolls: DiceRoll[] }) {
  if (rolls.length === 0) return <EmptyNote>No rolls yet.</EmptyNote>;
  return (
    <ul className="max-h-80 space-y-1.5 overflow-y-auto pr-1 text-sm">
      {rolls.map((r) => (
        <li key={r.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-md bg-background/50 px-3 py-2">
          <div className="min-w-0">
            <p className="truncate">
              <span className="text-gold">{r.roller || "Someone"}</span>
              {r.label ? <span className="text-muted-foreground"> · {r.label}</span> : null}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {r.expression} {r.detail}
            </p>
          </div>
          <span className="shrink-0 font-display text-xl tabular-nums">{r.total}</span>
        </li>
      ))}
    </ul>
  );
}

export function DiceRoller({
  userId,
  campaignId,
  roller,
  checks,
  proficiency = proficiencyBonus(1),
}: {
  userId: string;
  campaignId: string | null;
  roller: string;
  /** Stat checks offered under the dice, with the proficiency bonus that may be added. */
  checks?: { label: string; short: string; value: number }[];
  proficiency?: number;
}) {
  const [sides, setSides] = useState(20);
  const [count, setCount] = useState(1);
  const [modifier, setModifier] = useState(0);
  const [mode, setMode] = useState<RollMode>("normal");
  const [proficient, setProficient] = useState(false);
  const [last, setLast] = useState<{ result: RollResult; label: string; n: number } | null>(null);
  const roll = useRoller({ userId, campaignId, roller });
  const history = useQuery(rollsQuery(campaignId ? { campaignId } : { userId }));

  const run = async (spec: RollSpec, label: string) => {
    const result = await roll(spec, label);
    setLast((prev) => ({ result, label, n: (prev?.n ?? 0) + 1 }));
  };

  const advantageApplies = sides === 20 && count === 1;

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Die">
          {DICE.map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={sides === d}
              onClick={() => setSides(d)}
              className={cn(
                "h-11 min-w-12 rounded-md border px-2 font-display text-sm transition-colors",
                sides === d ? "border-gold bg-primary text-primary-foreground" : "border-border bg-background/50 hover:bg-accent",
              )}
            >
              d{d}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-xs uppercase tracking-wider text-muted-foreground">
            Number of dice
            <input
              type="number"
              min={1}
              max={100}
              value={count}
              onChange={(e) => setCount(Math.max(1, Math.min(100, Number(e.target.value) || 1)))}
              className="field mt-1 tabular-nums"
            />
          </label>
          <label className="text-xs uppercase tracking-wider text-muted-foreground">
            Modifier
            <input
              type="number"
              value={modifier}
              onChange={(e) => setModifier(Number(e.target.value) || 0)}
              className="field mt-1 tabular-nums"
            />
          </label>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Roll mode">
          {(["normal", "advantage", "disadvantage"] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => setMode(m)}
              className={cn(
                "rounded-md border px-3 py-1.5 text-xs capitalize",
                mode === m ? "border-gold bg-accent text-accent-foreground" : "border-border text-muted-foreground hover:bg-accent/50",
              )}
            >
              {m}
            </button>
          ))}
        </div>
        {mode !== "normal" && !advantageApplies ? (
          <p className="text-xs text-muted-foreground">Advantage and disadvantage apply to a single d20.</p>
        ) : null}
        <Button className="w-full" size="lg" onClick={() => void run({ count, sides, modifier, mode }, "Roll")}>
          Roll {count}d{sides}
          {modifier ? formatMod(modifier) : ""}
        </Button>

        {checks && checks.length > 0 ? (
          <div className="space-y-2 border-t border-border pt-4">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
              <p className="text-xs uppercase tracking-wider text-muted-foreground">Stat checks (d20)</p>
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                <input type="checkbox" checked={proficient} onChange={(e) => setProficient(e.target.checked)} />
                Proficient ({formatMod(proficiency)})
              </label>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {checks.map((a) => {
                const mod = abilityMod(a.value) + (proficient ? proficiency : 0);
                return (
                  <Button
                    key={a.label}
                    variant="secondary"
                    onClick={() => void run({ count: 1, sides: 20, modifier: mod, mode }, `${a.label} check`)}
                  >
                    {a.short} {formatMod(mod)}
                  </Button>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>

      <div className="space-y-4">
        <div
          aria-live="polite"
          className="flex min-h-36 flex-col items-center justify-center rounded-md border border-border bg-background/60 p-4 text-center"
        >
          {last ? (
            <div key={last.n} className="animate-die-pop">
              <p className="text-xs uppercase tracking-wider text-muted-foreground">{last.label}</p>
              <p
                data-testid="roll-total"
                className={cn(
                  "font-display text-6xl tabular-nums",
                  last.result.crit ? "text-gold" : last.result.fumble ? "text-crimson" : "text-foreground",
                )}
              >
                {last.result.total}
              </p>
              <p className="text-sm text-muted-foreground">
                {last.result.expression} {last.result.detail}
              </p>
              {last.result.crit ? <p className="mt-1 text-sm text-gold">Natural 20 — critical!</p> : null}
              {last.result.fumble ? <p className="mt-1 text-sm text-crimson">Natural 1 — critical failure.</p> : null}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Choose a die and cast it.</p>
          )}
        </div>
        <div>
          <p className="mb-2 text-xs uppercase tracking-wider text-muted-foreground">
            {campaignId ? "Campaign roll log" : "Recent rolls"}
          </p>
          <RollFeed rolls={history.data ?? []} />
        </div>
      </div>
    </div>
  );
}
