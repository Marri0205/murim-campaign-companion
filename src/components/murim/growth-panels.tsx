import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Trash2, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { ClaimBox, useNow } from "@/components/murim/approvals";
import { EmptyNote, Meter, Panel } from "@/components/murim/bits";
import { AmountsPanel } from "@/components/murim/fight-panels";
import { Button } from "@/components/ui/button";
import { useRewards } from "@/hooks/use-rewards";
import { themeOf, type SheetRules } from "@/hooks/use-systems";
import { waitingTotal } from "@/lib/claims";
import { characterClaimsQuery, type Character, type CharacterPatch } from "@/lib/data";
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
  INSIGHT_NEEDED,
  MASTERY_KINDS,
  MAX_REPS,
  TRAINING_KINDS,
  comprehendedTechnique,
  comprehension,
  logGain,
  practise,
  toGrowth,
  toMasteryKind,
  type Growth,
  type MasteryKind,
  type TrainingKind,
} from "@/lib/growth";
import { gainUnit, levelPlan } from "@/lib/leveling";
import { awardProgress, judgeTraining, levelUp } from "@/lib/leveling.functions";
import { MAX_AWARD } from "@/lib/rewards";
import { masterable } from "@/lib/styles";
import { supabase } from "@/integrations/supabase/client";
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
  const award = useServerFn(awardProgress);
  const rewards = useRewards(c);
  const [busy, setBusy] = useState(false);
  const theme = themeOf(rules);
  const unit = gainUnit(theme);
  /** Amounts of their own are the Dungeon Master's to give; a player alone uses the standards. */
  const isDm = c.campaign_id !== null && canEditCore;
  const plan = levelPlan(theme, c, Math.floor((roleScore(rules.stats, "constitution") - 10) / 2));
  const verb = plan.title === "Cultivation" ? "Break through" : "Level up";
  // What the player added that still waits for the Dungeon Master: it counts on the sheet until it is answered or its hour runs out.
  const now = useNow();
  const claims = useQuery({ ...characterClaimsQuery(c.id), enabled: c.campaign_id !== null, refetchInterval: 30_000 });
  const waiting = c.campaign_id ? waitingTotal(claims.data ?? [], now) : 0;
  const shown = plan.have + waiting;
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
  /** Adds toward the next step, exactly as the Fighting tab does: the server decides who may. */
  const give = async (what: string, amount: number) => {
    if (amount < 1) return;
    setBusy(true);
    try {
      const res = await award({ data: { characterId: c.id, what, amount } });
      if (res.ok) toast.success(`${what}: +${amount.toLocaleString("en-US")} ${unit}`);
      else toast.error(res.error);
      await refresh();
    } catch {
      toast.error("That could not be saved. Try again.");
    } finally {
      setBusy(false);
    }
  };
  const giveOwn = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const amount = Math.min(MAX_AWARD, Math.floor(Number(f.get("amount")) || 0));
    const what = String(f.get("what") ?? "").trim().slice(0, 80) || "Training";
    e.currentTarget.reset();
    void give(what, amount);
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
            <Meter label={`${plan.unit} toward ${plan.next}`} tone="gold" value={Math.min(shown, plan.cost)} max={plan.cost} />
          </div>
          <p className="mt-2 text-sm tabular-nums text-muted-foreground" data-testid="level-cost">
            {shown.toLocaleString("en-US")} / {plan.cost.toLocaleString("en-US")} {plan.unit} needed for <span className="text-foreground">{plan.next}</span>
            {plan.custom ? " (set by the Dungeon Master)" : ""}
            {waiting > 0 ? <span className="text-gold" data-testid="level-waiting"> · {waiting.toLocaleString("en-US")} of it waits for the Dungeon Master's approval</span> : null}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {canEditCore ? (
              <Button disabled={!plan.ready || busy} onClick={() => void go()}>
                {verb}
              </Button>
            ) : plan.ready ? (
              <p className="text-sm text-gold" data-testid="level-ready">Enough reached for {plan.next}. Your Dungeon Master has been told and decides when the step is taken.</p>
            ) : null}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            {plan.gives} {plan.rule} {plan.spends ? "The EXP is spent when you advance." : ""} The level never rises by itself: {c.campaign_id ? "inside a campaign the Dungeon Master takes the step, and is told as soon as enough is reached." : "you take the step."}
            {" "}Fights and other rewards are recorded in the Fighting tab.
          </p>
          <div className="mt-4 border-t border-border pt-3" data-testid="level-add">
            <h3 className="text-xs uppercase tracking-wider text-muted-foreground">Add {plan.unit}</h3>
            {canEditCore ? (
              <>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {rewards.deeds.map((d) => (
                    <Button key={d.label} variant="secondary" disabled={busy} className="h-auto whitespace-normal py-2" onClick={() => void give(d.label, d.amount)}>
                      {d.label} (+{d.amount.toLocaleString("en-US")})
                    </Button>
                  ))}
                </div>
                {isDm ? (
                  <form onSubmit={giveOwn} className="mt-2 grid grid-cols-[minmax(0,1fr)_7rem_auto] gap-2">
                    <input name="what" maxLength={80} aria-label="What it is for" placeholder="What it is for (optional)" className="field" />
                    <input name="amount" type="number" min={1} max={MAX_AWARD} required aria-label={`${plan.unit} to add`} placeholder="Amount" className="field tabular-nums" />
                    <Button type="submit" disabled={busy}>
                      Add
                    </Button>
                  </form>
                ) : (
                  <p className="mt-2 text-xs text-muted-foreground">
                    Outside a campaign these are the amounts of your standards. Training below and fights in the Fighting tab add to it as well.
                  </p>
                )}
              </>
            ) : canEdit ? (
              <ClaimBox c={c} unit={plan.unit} />
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">The player or the Dungeon Master adds {plan.unit} here.</p>
            )}
          </div>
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
  const insight = insightBonus(c, rules);
  const unit = gainUnit(themeOf(rules));
  const rewards = useRewards(c);

  const train = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const name = String(f.get("name") ?? "").trim();
    const reps = Math.min(MAX_REPS, Math.max(1, Math.floor(Number(f.get("reps")) || 1)));
    if (!name) return;
    const trained = practise(g, { name, intent: String(f.get("intent") ?? ""), reps, kind: toMasteryKind(f.get("kind")) }, newId, rewards.actions.practice);
    const next = logGain(trained, `Practised ${name}`, trained.exp - g.exp, unit, new Date().toISOString());
    void write(next);
    const m = next.masteries.find((x) => x.name.toLowerCase() === name.toLowerCase());
    toast.success(`${name}: ${m?.percent ?? 0}% mastery`, { description: `+${next.exp - g.exp} ${unit}` });
    e.currentTarget.reset();
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <LevelPanel c={c} save={save} canEdit={canEdit} canEditCore={canEditCore} rules={rules} />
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

      <Panel title="Training" hanzi="練" className="lg:col-span-2">
        <p className="mb-3 text-sm text-muted-foreground" data-testid="training-rate">
          Training anything gives a little {unit} over time: {rewards.actions.practice.toLocaleString("en-US")} for a session, more for more repetitions.{" "}
          {c.campaign_id ? "The Dungeon Master decides the amount." : "In solo play the AI Dungeon Master decides what training is worth."}
        </p>
        {c.campaign_id && canEditCore ? <TrainingJudge c={c} unit={unit} /> : null}
        {canEdit ? (
          <form onSubmit={train} className="grid gap-2 sm:grid-cols-[9rem_minmax(0,1fr)_minmax(0,1fr)_8rem_auto]">
            <select name="kind" aria-label="What kind of thing you practise" className="field" defaultValue="skill">
              {MASTERY_KINDS.map((k) => (
                <option key={k.key} value={k.key}>
                  {k.label}
                </option>
              ))}
            </select>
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
                      {m.kind === "skill" ? "" : `${MASTERY_KINDS.find((k) => k.key === m.kind)?.label ?? ""} · `}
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

      <div className="lg:col-span-2">
        <AmountsPanel c={c} canEditCore={canEditCore && canEdit} rules={rules} save={save} />
      </div>

      <Panel title="Learned through training" hanzi="習" className="lg:col-span-2">
        <div className="grid gap-4">
          {TRAINING_KINDS.filter((k) => k.key === "languages").map((k) => (
            <TrainedList key={k.key} kind={k.key} label={k.label} g={g} write={write} canEdit={canEdit} />
          ))}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          The languages this character has learned. Nothing is known at the start: add each one once training, fighting or exploring has taught it. Weapons, armor and tools the character has trained
          with are in the Weapons &amp; armor tab.
        </p>
      </Panel>
    </div>
  );
}

/**
 * The masteries of one kind (specific weapons, kinds of armor or fighting styles) with a box to train one.
 * The suggestions are the game's own; anything else that fits the world can be typed.
 */
export function MasteryGroup({ c, save, canEdit, rules, kind, title }: Pick<Props, "c" | "save" | "canEdit" | "rules"> & { kind: MasteryKind; title: string }) {
  const g = toGrowth(c.growth);
  const rewards = useRewards(c);
  const theme = themeOf(rules);
  const unit = gainUnit(theme);
  const list = g.masteries.filter((m) => m.kind === kind);
  const options = masterable(theme, kind);
  const listId = `masterable-${kind}-${c.id}`;
  const train = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const name = String(f.get("name") ?? "").trim();
    const reps = Math.min(MAX_REPS, Math.max(1, Math.floor(Number(f.get("reps")) || 1)));
    if (!name) return;
    const trained = practise(g, { name, intent: "", reps, kind }, newId, rewards.actions.practice);
    const next = logGain(trained, `Trained ${name}`, trained.exp - g.exp, unit, new Date().toISOString());
    void save({ growth: next });
    toast.success(`${name}: ${next.masteries.find((x) => x.name.toLowerCase() === name.toLowerCase())?.percent ?? 0}% mastery`, { description: `+${next.exp - g.exp} ${unit}` });
    e.currentTarget.reset();
  };
  return (
    <div data-testid={`mastery-${kind}`}>
      <h3 className="text-xs uppercase tracking-wider text-muted-foreground">{title}</h3>
      {list.length === 0 ? <p className="mt-1 text-sm text-muted-foreground">None yet</p> : null}
      <ul className="mt-1 space-y-2">
        {list.map((m) => (
          <li key={m.id}>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 text-sm">
              <span className="min-w-0 truncate">{m.name}</span>
              <span className="flex shrink-0 items-center gap-1">
                <span className="font-display tabular-nums text-gold">{m.percent}%</span>
                {canEdit ? (
                  <button
                    type="button"
                    aria-label={`Forget ${m.name}`}
                    className="grid size-6 place-items-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
                    onClick={() => void save({ growth: { ...g, masteries: g.masteries.filter((x) => x.id !== m.id) } })}
                  >
                    <X className="size-3" />
                  </button>
                ) : null}
              </span>
            </div>
            <Meter value={m.percent} max={100} tone="gold" label={`${m.name} mastery`} />
          </li>
        ))}
      </ul>
      {canEdit ? (
        <form onSubmit={train} className="mt-2 grid grid-cols-[minmax(0,1fr)_5.5rem_auto] gap-2">
          <input name="name" required maxLength={60} list={listId} aria-label={`Train ${title.toLowerCase()}`} placeholder={options[0] ? `e.g. ${options[0]}` : "Name"} className="field" />
          <datalist id={listId}>
            {options.map((o) => (
              <option key={o} value={o} />
            ))}
          </datalist>
          <input name="reps" type="number" min={1} max={MAX_REPS} defaultValue={100} aria-label={`Repetitions for ${title.toLowerCase()}`} className="field tabular-nums" />
          <Button type="submit" variant="secondary">
            Train
          </Button>
        </form>
      ) : null}
    </div>
  );
}

/** One list of things a character has learned to use (armor, weapons, tools or languages), with its add box. */
export function TrainedList({ kind, label, g, write, canEdit }: { kind: TrainingKind; label: string; g: Growth; write: (growth: Growth) => Promise<void> | void; canEdit: boolean }) {
  const add = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const value = String(new FormData(e.currentTarget).get("value") ?? "").trim().slice(0, 60);
    if (!value || g.training[kind].some((x) => x.toLowerCase() === value.toLowerCase())) return;
    void write({ ...g, training: { ...g.training, [kind]: [...g.training[kind], value] } });
    e.currentTarget.reset();
  };
  return (
    <div>
      <h3 className="text-xs uppercase tracking-wider text-muted-foreground">{label}</h3>
      <ul className="mt-1 flex flex-wrap gap-1.5">
        {g.training[kind].length === 0 ? <li className="text-sm text-muted-foreground">None yet</li> : null}
        {g.training[kind].map((x) => (
          <li key={x} className="inline-flex items-center gap-1 rounded-full border border-gold/40 bg-background/50 py-0.5 pl-2.5 pr-1 text-sm">
            {x}
            {canEdit ? (
              <button
                type="button"
                aria-label={`Remove ${x}`}
                className="grid size-5 place-items-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
                onClick={() => void write({ ...g, training: { ...g.training, [kind]: g.training[kind].filter((y) => y !== x) } })}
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
        <form onSubmit={add} className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
          <input name="value" maxLength={60} aria-label={`Add ${label.toLowerCase()}`} placeholder={`Add ${label.toLowerCase()}`} className="field" />
          <Button type="submit" variant="secondary">
            Add
          </Button>
        </form>
      ) : null}
    </div>
  );
}

/** Dungeon Master only: set what a training session gives in the campaign, give an amount of their own, or let the AI decide. */
function TrainingJudge({ c, unit }: { c: Character; unit: string }) {
  const queryClient = useQueryClient();
  const rewards = useRewards(c);
  const award = useServerFn(awardProgress);
  const judge = useServerFn(judgeTraining);
  const [busy, setBusy] = useState(false);
  const refresh = () => Promise.all([queryClient.invalidateQueries({ queryKey: ["character", c.id] }), queryClient.invalidateQueries({ queryKey: ["campaign-characters"] })]);

  const setRate = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!c.campaign_id) return;
    const n = Math.floor(Number(new FormData(e.currentTarget).get("rate")));
    if (!Number.isFinite(n) || n < 0) return;
    const next = { ...rewards, actions: { ...rewards.actions, practice: Math.min(n, MAX_AWARD) } };
    const { error } = await supabase.from("campaigns").update({ rewards: next }).eq("id", c.campaign_id);
    if (error) toast.error("The amount could not be saved.");
    else toast.success("Training amount saved for the campaign.");
    await queryClient.invalidateQueries({ queryKey: ["campaign", c.campaign_id] });
  };

  const decide = async (form: HTMLFormElement | null, byAi: boolean) => {
    if (!form) return;
    const f = new FormData(form);
    const what = String(f.get("what") ?? "").trim().slice(0, 70);
    const amount = Math.min(MAX_AWARD, Math.floor(Number(f.get("amount")) || 0));
    if (!what) {
      toast.error("Say what was trained.");
      return;
    }
    if (!byAi && amount < 1) {
      toast.error("Type an amount, or let the AI decide.");
      return;
    }
    setBusy(true);
    try {
      if (byAi) {
        const res = await judge({ data: { characterId: c.id, what } });
        if (!res.ok) toast.error(res.error);
        else toast.success(res.amount > 0 ? `The AI gave +${res.amount.toLocaleString("en-US")} ${unit}` : "The AI gave nothing for that", { description: res.reason });
      } else {
        const res = await award({ data: { characterId: c.id, what: `Training: ${what}`, amount } });
        if (!res.ok) toast.error(res.error);
        else toast.success(`Training: +${amount.toLocaleString("en-US")} ${unit}`);
      }
      form.reset();
      await refresh();
    } catch {
      toast.error("That could not be saved. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mb-4 space-y-3 rounded-md border border-gold/40 bg-background/50 p-3" data-testid="training-judge">
      <p className="text-xs uppercase tracking-wider text-muted-foreground">Dungeon Master: what training is worth</p>
      <form onSubmit={(e) => void setRate(e)} className="grid grid-cols-[minmax(0,1fr)_6rem_auto] items-end gap-2">
        <label className="min-w-0 text-sm" htmlFor={`rate-${c.id}`}>
          Each training session gives ({unit}), for everyone in the campaign
        </label>
        <input id={`rate-${c.id}`} key={rewards.actions.practice} name="rate" type="number" min={0} max={MAX_AWARD} defaultValue={rewards.actions.practice} className="field tabular-nums" />
        <Button type="submit" variant="secondary">
          Set
        </Button>
      </form>
      <form onSubmit={(e) => e.preventDefault()} className="grid gap-2 border-t border-border pt-3 sm:grid-cols-[minmax(0,1fr)_6rem_auto_auto]">
        <input name="what" maxLength={70} aria-label="What was trained" placeholder="What was trained, e.g. A week of sword drills" className="field" />
        <input name="amount" type="number" min={1} max={MAX_AWARD} aria-label={`Own amount of ${unit} for this training`} placeholder="Amount" className="field tabular-nums" />
        <Button type="button" disabled={busy} onClick={(e) => void decide(e.currentTarget.form, false)}>
          Give
        </Button>
        <Button type="button" variant="secondary" disabled={busy} onClick={(e) => void decide(e.currentTarget.form, true)}>
          Let the AI decide
        </Button>
      </form>
    </div>
  );
}
