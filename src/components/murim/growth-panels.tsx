import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Trash2, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { EmptyNote, Meter, Panel } from "@/components/murim/bits";
import { Button } from "@/components/ui/button";
import type { SheetRules } from "@/hooks/use-systems";
import type { Character, CharacterPatch } from "@/lib/data";
import {
  ALIGNMENTS,
  MARTIAL_PATHS,
  SKILLS,
  abilityStat,
  carriedWeight,
  checkSpec,
  classKeys,
  encumbrance,
  formatMod,
  pathNameFor,
  proficiencyLevels,
  skillProfKey,
  toAlignment,
  trainedBonus,
} from "@/lib/game";
import {
  EXP_FOR,
  INSIGHT_NEEDED,
  MAX_REPS,
  TRAINING_KINDS,
  addExp,
  comprehendedTechnique,
  comprehension,
  practise,
  toGrowth,
  type Growth,
  type TrainingKind,
} from "@/lib/growth";
import { fightPowerGain, levelPlan } from "@/lib/leveling";
import { levelUp, recordFight } from "@/lib/leveling.functions";
import { POWER_MAX, roleScore, spellNumbers } from "@/lib/power";

type Save = (patch: CharacterPatch) => Promise<void>;
type Props = { c: Character; save: Save; canEdit: boolean; canEditCore: boolean; rules: SheetRules };
const newId = () => crypto.randomUUID();

/** The boxes on top of the abilities page, as in the 5e app, worded for the game, plus what the abilities are paid with. */
export function SpellHeader({ c, rules }: Pick<Props, "c" | "rules">) {
  const spell = spellNumbers(rules.stats, rules.power.proficiency);
  const cells: [string, string][] = [
    ["Level", String(rules.power.level)],
    [rules.words.attack, formatMod(spell.attack)],
    [rules.words.dc, String(spell.dc)],
    [rules.energyLabel, `${c.ki.toLocaleString()} / ${c.max_ki.toLocaleString()}`],
  ];
  return (
    <div className="mb-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {cells.map(([label, value]) => (
          <div key={label} className="rounded-lg border border-gold/40 bg-card p-2 text-center">
            <p className="truncate text-xs tracking-widest text-muted-foreground">{label}</p>
            <p className="font-display text-xl tabular-nums text-gold sm:text-2xl">{value}</p>
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Every {rules.words.one} is used here and paid for with {rules.energyLabel}.{spell.stat ? ` Attack and DC use ${spell.stat}.` : ""}
      </p>
    </div>
  );
}

/** Murim only: the classes followed (one or several) and the side that names them. */
export function ClassEditor({ c, save, canEditCore }: Pick<Props, "c" | "save" | "canEditCore">) {
  const chosen = classKeys(c);
  const side = toAlignment(c.alignment);
  const toggle = (key: string) => {
    const next = chosen.includes(key) ? chosen.filter((k) => k !== key) : [...chosen, key];
    if (next.length === 0) {
      toast.error("A warrior keeps at least one class.");
      return;
    }
    void save({ classes: next, martial_path: next[0] ?? c.martial_path });
  };
  return (
    <div className="space-y-3">
      <fieldset>
        <legend className="text-xs uppercase tracking-wider text-muted-foreground">Classes</legend>
        <div className="mt-1 grid grid-cols-2 gap-1">
          {MARTIAL_PATHS.map((p) => (
            <label key={p.key} className="flex min-w-0 items-center gap-2 text-sm">
              <input type="checkbox" checked={chosen.includes(p.key)} disabled={!canEditCore} onChange={() => toggle(p.key)} />
              <span className="min-w-0 truncate">{pathNameFor(p.key, side)}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="block text-xs uppercase tracking-wider text-muted-foreground">
        Side
        <select aria-label="Side" className="field mt-1" value={side} disabled={!canEditCore} onChange={(e) => void save({ alignment: e.target.value })}>
          {ALIGNMENTS.map((a) => (
            <option key={a.key} value={a.key}>
              {a.label}
            </option>
          ))}
        </select>
      </label>
      <p className="text-xs text-muted-foreground">
        Every class is open on every side. Nobody has to cultivate good or evil: the side only changes what the classes are called.
      </p>
    </div>
  );
}

/** The bonus the character rolls Insight with, the same number the sheet shows. */
function insightBonus(c: Character, rules: SheetRules) {
  const skill = SKILLS.find((k) => k.key === "insight");
  const stat = skill ? abilityStat(rules.stats, skill.ability) : undefined;
  if (!skill || !stat) return 0;
  const load = encumbrance(carriedWeight(c.inventory), rules.system ? 10 : c.strength, Number(c.body_weight), rules.usualWeight);
  const level = proficiencyLevels(rules.stats, c.proficiencies)[skillProfKey(skill.key)];
  return checkSpec({ score: stat.value, statKey: skill.ability, proficiency: trainedBonus(level, rules.power.proficiency), mode: "normal", load }).modifier;
}

/** Level in most games, cultivation in Murim: what the next step needs, the button that takes it, and the Dungeon Master's own amount. */
function LevelPanel({ c, save, canEdit, canEditCore, rules }: Props) {
  const queryClient = useQueryClient();
  const raise = useServerFn(levelUp);
  const fought = useServerFn(recordFight);
  const [busy, setBusy] = useState(false);
  const theme = rules.system ? (rules.system.is_builtin ? rules.system.theme : "custom") : "murim";
  const plan = levelPlan(theme, c, Math.floor((roleScore(rules.stats, "constitution") - 10) / 2));
  const verb = plan.title === "Cultivation" ? "Break through" : "Level up";
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["character", c.id] }),
      queryClient.invalidateQueries({ queryKey: ["campaign-characters"] }),
    ]);
  const go = async () => {
    setBusy(true);
    try {
      const res = await raise({ data: { characterId: c.id } });
      if (res.ok) toast.success(`${verb}: ${res.now}`);
      else toast.error(res.error);
      await refresh();
    } catch {
      toast.error("The level-up could not be saved. Try again.");
    } finally {
      setBusy(false);
    }
  };
  const fight = async () => {
    setBusy(true);
    try {
      const res = await fought({ data: { characterIds: [c.id] } });
      if (res.recorded > 0) toast.success("Fight recorded: the power level rose. Level up when you have reached the amount needed.");
      else toast.error("Only the Dungeon Master records fights inside a campaign.");
      await refresh();
    } catch {
      toast.error("The fight could not be recorded. Try again.");
    } finally {
      setBusy(false);
    }
  };
  const setNeeded = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const n = Math.floor(Number(new FormData(e.currentTarget).get("needed")));
    if (!Number.isFinite(n) || n < 1) return;
    void save({ next_cost: Math.min(n, POWER_MAX) });
  };
  return (
    <Panel title={plan.title} hanzi="境" className="lg:col-span-2">
      <p className="font-display text-2xl text-gold" data-testid="level-now">{plan.now}</p>
      {plan.next ? (
        <>
          <div className="mt-3">
            <Meter label={`${plan.unit} toward ${plan.next}`} tone="gold" value={Math.min(plan.have, plan.cost)} max={plan.cost} />
          </div>
          <p className="mt-2 text-sm tabular-nums text-muted-foreground" data-testid="level-cost">
            {plan.have.toLocaleString("en-US")} / {plan.cost.toLocaleString("en-US")} {plan.unit} needed for <span className="text-foreground">{plan.next}</span>
            {plan.custom ? " (set by the Dungeon Master)" : ""}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {canEdit ? (
              <Button disabled={!plan.ready || busy} onClick={() => void go()}>
                {verb}
              </Button>
            ) : null}
            {theme === "dragonball" && canEditCore ? (
              <Button variant="secondary" disabled={busy} onClick={() => void fight()}>
                Fought (+{fightPowerGain(plan.have).toLocaleString("en-US")} power level)
              </Button>
            ) : null}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            {plan.gives} {plan.rule} {plan.spends ? "The EXP is spent when you advance." : ""} The level never rises by itself: the player or the Dungeon Master takes the step.
            {theme === "dragonball" ? " Inside a campaign the Dungeon Master records each fight, and ending combat records it for everyone who fought." : ""}
          </p>
          {canEditCore ? (
            <form onSubmit={setNeeded} className="mt-4 border-t border-border pt-3">
              <label className="block text-xs uppercase tracking-wider text-muted-foreground" htmlFor={`needed-${c.id}`}>
                {plan.unit} needed for the next step
              </label>
              <div className="mt-1 grid grid-cols-[minmax(0,1fr)_auto_auto] gap-2">
                <input
                  id={`needed-${c.id}`}
                  key={`${plan.now}-${plan.cost}`}
                  name="needed"
                  type="number"
                  min={1}
                  max={POWER_MAX}
                  defaultValue={plan.cost}
                  className="field tabular-nums"
                />
                <Button type="submit" variant="secondary">
                  Set
                </Button>
                <Button type="button" variant="ghost" disabled={!plan.custom} onClick={() => void save({ next_cost: null })}>
                  Usual
                </Button>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {c.campaign_id ? "The Dungeon Master" : "Outside a campaign, you"} can set the exact amount this step needs. It goes back to the usual amount after the step is taken.
              </p>
            </form>
          ) : null}
        </>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">The highest {plan.title === "Cultivation" ? "realm" : "level"} has been reached.</p>
      )}
    </Panel>
  );
}

export function TrainingTab({ c, save, canEdit, canEditCore, rules }: Props) {
  const g = toGrowth(c.growth);
  const write = (growth: Growth, extra: CharacterPatch = {}) => save({ ...extra, growth });
  const cultivation = rules.power.kind === "realm";
  // Dragon Ball and Transformers level by their own power, so EXP has no use there and is not shown.
  const levelsByPower = rules.power.kind === "power-level" || rules.power.kind === "upgrades";
  const insight = insightBonus(c, rules);

  const train = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const name = String(f.get("name") ?? "").trim();
    const reps = Math.min(MAX_REPS, Math.max(1, Math.floor(Number(f.get("reps")) || 1)));
    if (!name) return;
    const next = practise(g, { name, intent: String(f.get("intent") ?? ""), reps }, newId);
    void write(next);
    const m = next.masteries.find((x) => x.name.toLowerCase() === name.toLowerCase());
    toast.success(`${name}: ${m?.percent ?? 0}% mastery`, { description: `+${next.exp - g.exp} EXP` });
    e.currentTarget.reset();
  };

  const addTo = (kind: TrainingKind) => (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const value = String(new FormData(e.currentTarget).get("value") ?? "").trim().slice(0, 60);
    if (!value || g.training[kind].some((x) => x.toLowerCase() === value.toLowerCase())) return;
    void write({ ...g, training: { ...g.training, [kind]: [...g.training[kind], value] } });
    e.currentTarget.reset();
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <LevelPanel c={c} save={save} canEdit={canEdit} canEditCore={canEditCore} rules={rules} />
      <Panel title={levelsByPower ? "Training and exploring" : "Experience"} hanzi="驗">
        <p className="font-display text-4xl tabular-nums text-gold" data-testid="exp">
          {levelsByPower ? "+" : ""}{g.exp.toLocaleString()} <span className="text-base text-muted-foreground">{levelsByPower ? rules.power.title : "EXP"}</span>
        </p>
        {canEdit ? (
          <div className="mt-3 grid grid-cols-2 gap-2">
            {rules.power.kind === "power-level" ? null : (
              <Button variant="secondary" onClick={() => void write(addExp(g, EXP_FOR.fight))}>
                Fought (+{EXP_FOR.fight})
              </Button>
            )}
            <Button variant="secondary" onClick={() => void write(addExp(g, EXP_FOR.explore))}>
              Explored (+{EXP_FOR.explore})
            </Button>
          </div>
        ) : null}
        <p className="mt-3 text-xs text-muted-foreground">
          {levelsByPower
            ? `This is added to the ${rules.power.title.toLowerCase()} and is never taken away by levelling up. It comes slowly from`
            : "EXP comes slowly from everything:"}{" "}
          training, fighting, exploring, using an ability (+{EXP_FOR.technique}) or equipping gear (+{EXP_FOR.equip}).
        </p>
      </Panel>

      <Panel title="Ideals" hanzi="志">
        <textarea
          key={g.ideals}
          aria-label="Ideals"
          defaultValue={g.ideals}
          disabled={!canEdit}
          rows={4}
          placeholder="What this character has come to believe in. Nothing is chosen at the start: it is written as they live."
          className="field h-auto py-2"
          onBlur={(e) => {
            if (e.currentTarget.value !== g.ideals) void write({ ...g, ideals: e.currentTarget.value.slice(0, 2000) });
          }}
        />
      </Panel>

      <Panel title="Practice and mastery" hanzi="練" className="lg:col-span-2">
        {canEdit ? (
          <form onSubmit={train} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_8rem_auto]">
            <input name="name" required maxLength={60} aria-label="What you practise" placeholder="What you practise, e.g. Chopping trees" className="field" />
            <input name="intent" maxLength={120} aria-label="Intent" placeholder="Intent (optional), e.g. Cut space" className="field" />
            <input name="reps" type="number" min={1} max={MAX_REPS} defaultValue={100} aria-label="Repetitions" className="field tabular-nums" />
            <Button type="submit">Practise</Button>
          </form>
        ) : null}
        <p className="mt-2 text-xs text-muted-foreground">
          Repeating an action builds a mastery in it, faster with an intent behind it. It gets harder as it grows: gains are halved past 25%, halved again past 50% and again past 75%. Equipping a weapon or using an ability also raises its mastery.
          {cultivation
            ? ` At 100% mastery, a practice done with intent can be comprehended into a new technique if Insight is +${INSIGHT_NEEDED} or higher (yours is ${formatMod(insight)}).`
            : " Comprehending a new technique from practice belongs to cultivation worlds only."}{" "}
          It has to make sense in this world: the Dungeon Master sees every new mastery and can remove it.
        </p>
        {g.masteries.length === 0 ? <div className="mt-3"><EmptyNote>Nothing practised yet.</EmptyNote></div> : null}
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {g.masteries.map((m) => {
            const can = comprehension(m, insight, cultivation);
            return (
              <li key={m.id} className="rounded-md border border-border bg-background/50 p-3">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-display">{m.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {m.intent ? `Intent: ${m.intent}` : "No intent"}
                      {m.reps > 0 ? ` · ${m.reps.toLocaleString()} repetitions` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <span className="font-display tabular-nums text-gold">{m.percent}%</span>
                    {canEdit ? (
                      <Button size="icon" variant="ghost" aria-label={`Forget ${m.name}`} onClick={() => void write({ ...g, masteries: g.masteries.filter((x) => x.id !== m.id) })}>
                        <Trash2 />
                      </Button>
                    ) : null}
                  </div>
                </div>
                <div className="mt-2">
                  <Meter value={m.percent} max={100} tone="gold" label={`${m.name} mastery`} />
                </div>
                {cultivation && m.intent ? (
                  can.ok && canEdit ? (
                    <Button
                      className="mt-2"
                      size="sm"
                      onClick={() => {
                        const technique = comprehendedTechnique(m, newId());
                        void write({ ...g, masteries: g.masteries.map((x) => (x.id === m.id ? { ...x, learned: true } : x)) }, { techniques: [...c.techniques, technique] });
                        toast.success(`Comprehended: ${technique.name}`, { description: `It is now under ${rules.words.tab}.` });
                      }}
                    >
                      Comprehend "{m.intent}"
                    </Button>
                  ) : (
                    <p className="mt-2 text-xs text-muted-foreground">{can.reason}</p>
                  )
                ) : null}
              </li>
            );
          })}
        </ul>
      </Panel>

      <Panel title="Training gained" hanzi="習" className="lg:col-span-2">
        <div className="grid gap-4 sm:grid-cols-2">
          {TRAINING_KINDS.map((k) => (
            <div key={k.key}>
              <h3 className="text-xs uppercase tracking-wider text-muted-foreground">{k.label}</h3>
              <ul className="mt-1 flex flex-wrap gap-1.5">
                {g.training[k.key].length === 0 ? <li className="text-sm text-muted-foreground">None yet</li> : null}
                {g.training[k.key].map((x) => (
                  <li key={x} className="inline-flex items-center gap-1 rounded-full border border-gold/40 bg-background/50 py-0.5 pl-2.5 pr-1 text-sm">
                    {x}
                    {canEdit ? (
                      <button
                        type="button"
                        aria-label={`Remove ${x}`}
                        className="grid size-5 place-items-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
                        onClick={() => void write({ ...g, training: { ...g.training, [k.key]: g.training[k.key].filter((y) => y !== x) } })}
                      >
                        <X className="size-3" />
                      </button>
                    ) : (
                      <span className="w-1.5" />
                    )}
                  </li>
                ))}
              </ul>
              {canEdit ? (
                <form onSubmit={addTo(k.key)} className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                  <input name="value" maxLength={60} aria-label={`Add ${k.label.toLowerCase()}`} placeholder={`Add ${k.label.toLowerCase()}`} className="field" />
                  <Button type="submit" variant="secondary">
                    Add
                  </Button>
                </form>
              ) : null}
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">Nothing here is given at the start. Add each one as the character earns it by training, fighting or exploring.</p>
      </Panel>
    </div>
  );
}
