import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";

import { EmptyNote } from "@/components/murim/bits";
import { Button } from "@/components/ui/button";
import { rollSkillCheck } from "@/lib/checks.functions";
import { logRoll, rollsQuery, type DiceRoll } from "@/lib/data";
import {
  SKILLS,
  abilityStat,
  saveKey,
  skillProfKey,
  trainedBonus,
  type Proficiencies,
  checkSpec,
  encumbrance,
  formatMod,
  proficiencyBonus,
  resolveAttack,
  rollDice,
  type AttackResult,
  type RollMode,
  type RollResult,
  type Encumbrance,
  type RollSpec,
  type SkillKey,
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

/**
 * Rolls an attack (a d20 to hit, then damage) and records both rolls. A critical deals the most the damage dice
 * could show plus the roll; `critFrom` is the natural roll the Dungeon Master counts as a critical.
 */
export function useAttack(opts: { userId: string; campaignId: string | null; roller: string }) {
  const queryClient = useQueryClient();
  return async (name: string, attack: Parameters<typeof resolveAttack>[0]): Promise<AttackResult> => {
    const a = resolveAttack(attack);
    const base = { user_id: opts.userId, campaign_id: opts.campaignId, roller: opts.roller };
    try {
      await logRoll({ ...base, label: `${name} attack${a.critical ? " (critical)" : ""}`, expression: a.hit.expression, total: a.hit.total, detail: a.hit.detail });
      if (a.rolled && a.damage !== null) await logRoll({ ...base, label: `${name} damage${a.critical ? " (critical)" : ""}`, expression: a.rolled.expression, total: a.damage, detail: a.detail });
      await queryClient.invalidateQueries({ queryKey: opts.campaignId ? ["campaign", opts.campaignId, "rolls"] : ["rolls", opts.userId] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The roll could not be recorded");
    }
    return a;
  };
}

/** What an attack came to, for the pop-up shown to whoever rolled it. */
export function attackToast(name: string, a: AttackResult, boost = 0) {
  const title = `${name}: ${a.hit.total} to hit${a.critical ? " — critical!" : ""}`;
  const parts = [a.damage !== null ? `${a.damage} damage · ${a.detail}` : "No damage dice set.", a.critical && boost > 0 ? `Mastery boosted by the critical (+${boost}%).` : ""];
  if (a.critical) toast.success(title, { description: parts.filter(Boolean).join(" "), duration: 10_000 });
  else toast(title, { description: parts.filter(Boolean).join(" ") });
}

export function RollFeed({ rolls, onShow }: { rolls: DiceRoll[]; /** Dungeon Master only: show a hidden roll to the players, or hide it again. */ onShow?: ((roll: DiceRoll, hidden: boolean) => void) | undefined }) {
  if (rolls.length === 0) return <EmptyNote>No rolls yet.</EmptyNote>;
  return (
    <ul className="max-h-80 space-y-1.5 overflow-y-auto pr-1 text-sm">
      {rolls.map((r) => (
        <li key={r.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-md bg-background/50 px-3 py-2">
          <div className="min-w-0">
            <p className="truncate">
              <span className="text-gold">{r.roller || "Someone"}</span>
              {r.label ? <span className="text-muted-foreground"> · {r.label}</span> : null}
              {r.hidden ? <span className="ml-2 rounded-sm border border-border px-1 text-xs text-muted-foreground">Hidden from players</span> : null}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {r.expression} {r.detail}
            </p>
          </div>
          <span className="flex shrink-0 items-center gap-2">
            {onShow && r.campaign_id ? (
              <Button size="sm" variant="ghost" onClick={() => onShow(r, !r.hidden)}>
                {r.hidden ? "Show" : "Hide"}
              </Button>
            ) : null}
            <span className="font-display text-xl tabular-nums">{r.total}</span>
          </span>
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
  load = encumbrance(0, 10),
  characterId,
  trained,
  onShowRoll,
  critFrom = 20,
  onCritical,
}: {
  /** The lowest natural d20 that is a critical here: 20 unless the Dungeon Master changed it. */
  critFrom?: number;
  /** Called with the skill's name when a skill check comes up a critical, so its mastery can be boosted. */
  onCritical?: ((skill: string) => void) | undefined;
  /** Dungeon Master only: lets a hidden roll be shown to the players. */
  onShowRoll?: ((roll: DiceRoll, hidden: boolean) => void) | undefined;
  /** The character's proficient and half-proficient saves and skills; with it, saving throws are offered too. */
  trained?: Proficiencies | undefined;
  userId: string;
  campaignId: string | null;
  roller: string;
  /** Stat checks offered under the dice, with the proficiency bonus that may be added. */
  checks?: { key?: string; label: string; short: string; value: number }[];
  proficiency?: number;
  /** How weighed down the character is; it lowers their checks. */
  load?: Encumbrance;
  /** With a character, skill checks are rolled on the server and can uncover hidden things on the map. */
  characterId?: string | undefined;
}) {
  const [sides, setSides] = useState(20);
  const [count, setCount] = useState(1);
  const [modifier, setModifier] = useState(0);
  const [mode, setMode] = useState<RollMode>("normal");
  const [proficient, setProficient] = useState(false);
  const [last, setLast] = useState<{ result: RollResult; label: string; n: number } | null>(null);
  const roll = useRoller({ userId, campaignId, roller });
  const history = useQuery(rollsQuery(campaignId ? { campaignId } : { userId }));
  const queryClient = useQueryClient();
  const skillCheck = useServerFn(rollSkillCheck);
  const [searching, setSearching] = useState(false);

  const runSkill = async (skill: SkillKey) => {
    if (!characterId || searching) return;
    setSearching(true);
    try {
      const r = await skillCheck({ data: { characterId, skill, mode } });
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      const crit = r.result.natural >= critFrom;
      setLast((prev) => ({ result: { ...r.result, crit }, label: r.label, n: (prev?.n ?? 0) + 1 }));
      if (crit) onCritical?.(SKILLS.find((k) => k.key === skill)?.label ?? r.label);
      for (const f of r.found) toast.success(`You notice: ${f.title}`, { description: f.detail, duration: 12_000 });
      await queryClient.invalidateQueries({ queryKey: campaignId ? ["campaign", campaignId] : ["rolls", userId] });
    } catch {
      toast.error("The check could not be rolled. Try again.");
    } finally {
      setSearching(false);
    }
  };

  const run = async (spec: RollSpec, label: string) => {
    const result = await roll({ ...spec, critFrom }, label);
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
                const spec = checkSpec({ score: a.value, statKey: a.key ?? "", proficiency: proficient ? proficiency : 0, mode, load });
                return (
                  <Button key={a.label} variant="secondary" onClick={() => void run(spec, `${a.label} check`)}>
                    {a.short} {formatMod(spec.modifier)}
                  </Button>
                );
              })}
            </div>
            {load.level !== "light" ? (
              <p className="text-xs text-crimson">
                {load.label}: {formatMod(load.penalty)} to every check
                {load.physicalDisadvantage ? ", and disadvantage on Strength, Dexterity and Constitution" : ""}.
              </p>
            ) : null}
          </div>
        ) : null}

        {trained && checks && checks.length > 0 ? (
          <div className="space-y-2 border-t border-border pt-4">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">Saving throws (d20)</p>
            <div className="grid grid-cols-3 gap-2" role="group" aria-label="Saving throws">
              {checks.map((a) => {
                const spec = checkSpec({ score: a.value, statKey: a.key ?? "", proficiency: trainedBonus(trained[saveKey(a.key ?? "")], proficiency), mode, load });
                return (
                  <Button key={a.label} variant="secondary" onClick={() => void run(spec, `${a.label} save`)}>
                    {a.short} {formatMod(spec.modifier)}
                  </Button>
                );
              })}
            </div>
          </div>
        ) : null}

        {characterId ? (
          <div className="space-y-2 border-t border-border pt-4">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">Skill checks (d20)</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="group" aria-label="Skill checks">
              {SKILLS.map((k) => {
                const stat = abilityStat(checks ?? [], k.ability);
                const spec = checkSpec({ score: stat?.value ?? 10, statKey: stat ? k.ability : "", proficiency: trainedBonus(trained?.[skillProfKey(k.key)], proficiency), mode, load });
                return (
                  <Button key={k.key} variant="outline" className="justify-between gap-1 px-2" disabled={searching} onClick={() => void runSkill(k.key)}>
                    <span className="min-w-0 truncate">{k.label}</span>
                    <span className="shrink-0 tabular-nums text-gold">{formatMod(spec.modifier)}</span>
                  </Button>
                );
              })}
            </div>
            <p className="text-xs text-muted-foreground">
              {campaignId
                ? "A good enough roll reveals hidden things near your character on the map — only to you."
                : "Enter a campaign to search its map for hidden things."}
            </p>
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
              {last.result.crit ? <p className="mt-1 text-sm text-gold">Natural {last.result.natural} — critical!</p> : null}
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
          <RollFeed rolls={history.data ?? []} onShow={onShowRoll} />
        </div>
      </div>
    </div>
  );
}
