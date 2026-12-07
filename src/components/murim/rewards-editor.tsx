import { Plus, X } from "lucide-react";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { FIGHT_DIFFICULTIES } from "@/lib/leveling";
import { ACTION_KEYS, MAX_AWARD, MAX_DEEDS, toRewards, type Deed, type Rewards } from "@/lib/rewards";

const ACTION_LABELS = { practice: "Training session", explore: "Exploring", technique: "Using an ability", equip: "Equipping gear" } as const;

/**
 * The basic amounts each kind of fight, action and deed gives, in the game's own unit. An empty fight box keeps
 * the game's usual amount. Saved by whoever owns the amounts: the Dungeon Master for a campaign, the player otherwise.
 */
export function RewardsEditor({ value, unit, theme, onSave, submitLabel = "Save amounts" }: { value: Rewards; unit: string; theme: string; onSave: (next: Rewards) => Promise<void> | void; submitLabel?: string }) {
  const [deeds, setDeeds] = useState<Deed[]>(value.deeds);
  const usual = (d: (typeof FIGHT_DIFFICULTIES)[number]) => (theme === "dragonball" ? `${Math.round(d.rate * 100)}% of power level` : `usual: ${d.exp}`);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const fights = Object.fromEntries(FIGHT_DIFFICULTIES.map((d) => [d.key, String(f.get(`fight-${d.key}`) ?? "").trim() === "" ? null : f.get(`fight-${d.key}`)]));
    const actions = Object.fromEntries(ACTION_KEYS.map((k) => [k, f.get(`action-${k}`)]));
    const list = deeds.map((_, i) => ({ label: f.get(`deed-label-${i}`), amount: f.get(`deed-amount-${i}`) }));
    const combat = { critFrom: f.get("crit-from"), critMastery: f.get("crit-mastery"), masteredDamage: f.get("mastered-damage") };
    void onSave(toRewards({ fights, actions, deeds: list, combat }));
  };

  return (
    <form onSubmit={submit} className="space-y-4" data-testid="rewards-editor">
      <fieldset>
        <legend className="text-xs uppercase tracking-wider text-muted-foreground">Fights ({unit})</legend>
        <div className="mt-1 grid grid-cols-2 gap-2 sm:grid-cols-5">
          {FIGHT_DIFFICULTIES.map((d) => (
            <label key={d.key} className="block text-sm">
              {d.label}
              <input name={`fight-${d.key}`} type="number" min={0} max={MAX_AWARD} defaultValue={value.fights[d.key] ?? ""} placeholder={usual(d)} aria-label={`${d.label} fight amount`} className="field mt-1 tabular-nums" />
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="text-xs uppercase tracking-wider text-muted-foreground">Actions ({unit})</legend>
        <div className="mt-1 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {ACTION_KEYS.map((k) => (
            <label key={k} className="block text-sm">
              {ACTION_LABELS[k]}
              <input name={`action-${k}`} type="number" min={0} max={MAX_AWARD} defaultValue={value.actions[k]} aria-label={`${ACTION_LABELS[k]} amount`} className="field mt-1 tabular-nums" />
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="text-xs uppercase tracking-wider text-muted-foreground">Other deeds ({unit})</legend>
        <ul className="mt-1 space-y-2">
          {deeds.map((d, i) => (
            <li key={`${i}-${deeds.length}`} className="grid grid-cols-[minmax(0,1fr)_6rem_auto] gap-2">
              <input name={`deed-label-${i}`} required maxLength={60} defaultValue={d.label} aria-label="Deed" placeholder="What it is for" className="field" />
              <input name={`deed-amount-${i}`} type="number" min={1} max={MAX_AWARD} defaultValue={d.amount} aria-label="Deed amount" className="field tabular-nums" />
              <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${d.label || "deed"}`} onClick={(e) => {
                // Keep what was typed in the other rows.
                const f = new FormData(e.currentTarget.form ?? undefined);
                setDeeds(deeds.flatMap((_, j) => (j === i ? [] : [{ label: String(f.get(`deed-label-${j}`) ?? ""), amount: Number(f.get(`deed-amount-${j}`)) || 1 }])));
              }}>
                <X />
              </Button>
            </li>
          ))}
        </ul>
        {deeds.length < MAX_DEEDS ? (
          <Button type="button" variant="ghost" size="sm" className="mt-2" onClick={(e) => {
            const f = new FormData(e.currentTarget.form ?? undefined);
            setDeeds([...deeds.map((_, j) => ({ label: String(f.get(`deed-label-${j}`) ?? ""), amount: Number(f.get(`deed-amount-${j}`)) || 1 })), { label: "", amount: 5 }]);
          }}>
            <Plus /> Add a deed
          </Button>
        ) : null}
      </fieldset>
      <fieldset>
        <legend className="text-xs uppercase tracking-wider text-muted-foreground">Critical hits and mastery</legend>
        <div className="mt-1 grid gap-2 sm:grid-cols-3">
          <label className="block text-sm">
            A critical is a natural roll of at least
            <input name="crit-from" type="number" min={2} max={20} defaultValue={value.combat.critFrom} aria-label="Lowest natural roll that is a critical" className="field mt-1 tabular-nums" />
          </label>
          <label className="block text-sm">
            Mastery gained on a critical (%)
            <input name="crit-mastery" type="number" min={0} max={100} step="0.1" defaultValue={value.combat.critMastery} aria-label="Mastery gained on a critical" className="field mt-1 tabular-nums" />
          </label>
          <label className="block text-sm">
            Extra damage once mastered
            <input name="mastered-damage" type="number" min={0} max={1000} defaultValue={value.combat.masteredDamage} aria-label="Extra damage once mastered" className="field mt-1 tabular-nums" />
          </label>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          The standard is a natural 20. A critical attack deals the most its damage dice could show, plus the roll. Whatever weapon, ability or skill was used gains the mastery above, and anything at 100%
          mastery deals the extra damage on every hit.
        </p>
      </fieldset>
      <Button type="submit">{submitLabel}</Button>
    </form>
  );
}
