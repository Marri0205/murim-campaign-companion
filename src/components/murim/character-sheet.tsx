import { Lock, Minus, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";

import { EditableText, EmptyNote, Meter, NumField, Panel } from "@/components/murim/bits";
import { DiceRoller, attackToast, useAttack } from "@/components/murim/dice-roller";
import { FightingTab, PowerStrip } from "@/components/murim/fight-panels";
import { ClassEditor, MasteryGroup, SpellHeader, TrainedList, TrainingTab } from "@/components/murim/growth-panels";
import { BiographyTab, HealthTab, PersonalPanel, Portrait } from "@/components/murim/profile-panels";
import { frozenByDeath, toCondition } from "@/lib/profile";
import { logGain, toGrowth, touchMastery } from "@/lib/growth";
import { gainUnit } from "@/lib/leveling";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { formatHeight, raceIsOpen, racesFor } from "@/lib/races";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { currenciesFor, treasureLabel } from "@/lib/games";
import { useCharacterUpdate } from "@/hooks/use-character-update";
import { useRewards } from "@/hooks/use-rewards";
import { rulesFor, themeOf, useSystems, type SheetRules } from "@/hooks/use-systems";
import { DEVIL_FRUITS, withDevilFruit } from "@/lib/devil-fruits";
import { HAKI_TYPES, VEHICLE_SPEED, allowsTempAc, altModeName, combatNumbers, roleScore, spellNumbers, toPirateTraits, type PirateTraits } from "@/lib/power";
import type { Character, CharacterPatch } from "@/lib/data";
import {
  MAX_HP_CAP,
  MAX_ITEM_AC,
  MAX_KI_CAP,
  MAX_TEMP_AC,
  armorBonus,
  MAX_PRESTIGE,
  prestigeLabel,
  NAMELESS_TITLE,
  REALMS,
  STAGES,
  SKILLS,
  abilityMod,
  abilityStat,
  affinityLabel,
  autoProficiencies,
  checkSpec,
  passiveScore,
  proficiencyLevels,
  saveKey,
  skillProfKey,
  toProficiencies,
  trainedBonus,
  type ProfLevel,
  applyDelta,
  DEFAULT_BODY_WEIGHT,
  MAX_BODY_WEIGHT,
  carriedWeight,
  carryCapacity,
  clamp,
  encumbrance,
  formatMod,
  parseDice,
  proficiencyBonus,
  spendKi,
  type Bond,
  type FactionRep,
  type Item,
  type ItemKind,
  type Technique,
} from "@/lib/game";

type Save = (patch: CharacterPatch) => Promise<void>;
type TabProps = { c: Character; save: Save; canEdit: boolean; canEditCore: boolean; rules: SheetRules };

const newId = () => crypto.randomUUID();
const num = (form: FormData, key: string, fallback = 0) => {
  const v = Number(form.get(key));
  return Number.isFinite(v) ? v : fallback;
};
const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

function Vital({
  label,
  tone,
  value,
  max,
  cap,
  minMax,
  down,
  up,
  canEdit,
  canEditCore,
  onChange,
  onMax,
}: {
  label: string;
  tone: "hp" | "ki";
  value: number;
  max: number;
  cap: number;
  minMax: number;
  down: string;
  up: string;
  canEdit: boolean;
  canEditCore: boolean;
  onChange: (value: number) => void;
  onMax: (max: number) => void;
}) {
  const [amount, setAmount] = useState(5);
  const step = (delta: number) => onChange(applyDelta(value, delta, max));
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
        <p className="font-display text-sm uppercase tracking-[0.2em] text-gold">{label}</p>
        <p className="font-display tabular-nums">
          <span data-testid={`${tone}-value`} className="text-2xl">
            {value.toLocaleString()}
          </span>
          <span className="text-muted-foreground"> / {max.toLocaleString()}</span>
        </p>
      </div>
      <Meter value={value} max={max} tone={tone} label={label} />
      {canEdit ? (
        <div className="grid grid-cols-3 gap-2 pt-1 sm:flex sm:flex-wrap sm:items-center">
          <div className="col-span-3 grid grid-cols-[auto_auto_minmax(0,1fr)] gap-2 sm:contents">
          <Button size="icon" variant="outline" aria-label={`${label} minus 1`} onClick={() => step(-1)}>
            <Minus />
          </Button>
          <Button size="icon" variant="outline" aria-label={`${label} plus 1`} onClick={() => step(1)}>
            <Plus />
          </Button>
          <input
            type="number"
            min={1}
            aria-label={`${label} amount`}
            value={amount}
            onChange={(e) => setAmount(Math.max(1, Number(e.target.value) || 1))}
            className="field w-full tabular-nums sm:w-24"
          />
          </div>
          <Button variant="destructive" onClick={() => step(-amount)}>
            {down}
          </Button>
          <Button variant="secondary" onClick={() => step(amount)}>
            {up}
          </Button>
          <Button variant="ghost" onClick={() => onChange(max)}>
            Restore
          </Button>
        </div>
      ) : null}
      {canEditCore ? (
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          Maximum {label} (up to {cap.toLocaleString()})
          <NumField label={`Maximum ${label}`} value={max} min={minMax} max={cap} onCommit={onMax} className="w-28" />
        </label>
      ) : null}
    </div>
  );
}

/** One Piece: the Devil Fruit eaten and the Haki awakened. Both start empty and are granted in play. */
function PirateTraitsEditor({ c, save, canEditCore }: Pick<TabProps, "c" | "save" | "canEditCore">) {
  const traits = toPirateTraits(c.traits);
  const write = (next: PirateTraits) => void save({ traits: { devil_fruit: next.devilFruit, haki: next.haki } });
  /** Granting a fruit records it and adds its moves to the character's techniques in the same save. */
  const grant = (name: string) => {
    const fruit = name.trim().slice(0, 80);
    void save({ traits: { devil_fruit: fruit, haki: traits.haki }, techniques: withDevilFruit(c.techniques, fruit, newId) });
    const added = withDevilFruit([], fruit, newId).length;
    if (fruit) toast.success(added > 0 ? `${fruit} granted: ${added} moves added under Techniques` : `${fruit} granted. Add its moves under Techniques.`);
  };
  return (
    <div className="mt-4 space-y-3 border-t border-border pt-4">
      <div>
        <p className="text-xs uppercase tracking-wider text-muted-foreground">Devil Fruit</p>
        {canEditCore ? (
          <div className="mt-1 grid gap-2 sm:grid-cols-2">
            <select aria-label="Grant a Devil Fruit" className="field" value="" onChange={(e) => (e.target.value === "none" ? grant("") : e.target.value ? grant(e.target.value) : undefined)}>
              <option value="">Grant a Devil Fruit…</option>
              {DEVIL_FRUITS.map((f) => (
                <option key={f.name} value={f.name}>
                  {f.name} ({f.kind})
                </option>
              ))}
              <option value="none">Take the fruit away</option>
            </select>
            <EditableText label="Devil Fruit" value={traits.devilFruit} placeholder="None yet, or type another fruit" onCommit={grant} />
          </div>
        ) : (
          <p className="text-sm">{traits.devilFruit || "None yet"}</p>
        )}
      </div>
      <fieldset>
        <legend className="text-xs uppercase tracking-wider text-muted-foreground">Haki</legend>
        {traits.haki.length === 0 && !canEditCore ? <p className="text-sm">Not awakened yet</p> : null}
        <div className="mt-1 grid gap-1">
          {HAKI_TYPES.filter((h) => canEditCore || traits.haki.includes(h.key)).map((h) => (
            <label key={h.key} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={traits.haki.includes(h.key)}
                disabled={!canEditCore}
                onChange={(e) => write({ ...traits, haki: e.target.checked ? [...traits.haki, h.key] : traits.haki.filter((k) => k !== h.key) })}
              />
              {h.label}
            </label>
          ))}
        </div>
      </fieldset>
      <p className="text-xs text-muted-foreground">
        Both are gained during play. A granted fruit's moves appear under Techniques at once, and every move spends Stamina.
      </p>
    </div>
  );
}

/** A dot that is empty, half filled or filled. */
function LevelDot({ level }: { level: ProfLevel }) {
  return (
    <span
      aria-hidden
      className={cn(
        "block size-3.5 rounded-full border border-gold",
        level === 1 ? "bg-gold" : level === 0.5 ? "bg-linear-to-r from-gold from-50% to-transparent to-50%" : "",
      )}
    />
  );
}
const LEVEL_NAME = { 0: "not proficient", 0.5: "half proficient", 1: "proficient" } as const;

/** One save or skill: its training mark (a button for whoever may change it), its name and the number it rolls with. */
function TrainedRow({ name, hint, level, modifier, onCycle }: { name: string; hint?: string; level: ProfLevel; modifier: number; onCycle?: (() => void) | undefined }) {
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 border-b border-border/60 py-1 text-sm">
      {onCycle ? (
        <button
          type="button"
          onClick={onCycle}
          aria-label={`${name}: ${LEVEL_NAME[level]}. Change`}
          className="-my-1 grid size-8 place-items-center rounded-full text-base text-gold hover:bg-accent"
        >
          <LevelDot level={level} />
        </button>
      ) : (
        <span role="img" aria-label={LEVEL_NAME[level]} className="grid size-6 place-items-center text-gold">
          <LevelDot level={level} />
        </span>
      )}
      <span className="min-w-0 truncate">
        {name} {hint ? <span className="text-xs text-muted-foreground">({hint})</span> : null}
      </span>
      <span className="tabular-nums text-gold">{formatMod(modifier)}</span>
    </li>
  );
}

/** Ability scores, saving throws and skills laid out as on a fifth-edition sheet. */
function AbilitiesPanel({ c, save, canEditCore, rules }: TabProps) {
  const load = encumbrance(carriedWeight(c.inventory), rules.system ? 10 : c.strength, Number(c.body_weight), rules.usualWeight);
  const saved = toProficiencies(c.proficiencies);
  const auto = autoProficiencies(rules.stats);
  const levelOf = (key: string): ProfLevel => saved[key] ?? auto[key] ?? 0;
  const bonus = (score: number, statKey: string, key: string) =>
    checkSpec({ score, statKey, proficiency: trainedBonus(levelOf(key), rules.power.proficiency), mode: "normal", load }).modifier;
  const skills = SKILLS.flatMap((k) => {
    const stat = abilityStat(rules.stats, k.ability);
    return stat ? [{ ...k, short: stat.short, statKey: stat.key, modifier: bonus(stat.value, k.ability, skillProfKey(k.key)) }] : [];
  });
  const perception = skills.find((k) => k.key === "perception");
  // None, then half, then proficient; a choice equal to the automatic one is not kept, so it keeps following the stats.
  const cycle = (key: string) => {
    const next: ProfLevel = levelOf(key) === 0 ? 0.5 : levelOf(key) === 0.5 ? 1 : 0;
    const rest = Object.fromEntries(Object.entries(saved).filter(([k]) => k !== key));
    void save({ proficiencies: next === (auto[key] ?? 0) ? rest : { ...rest, [key]: next } });
  };
  const changed = Object.keys(saved).length > 0;
  return (
    <Panel title="Abilities" hanzi="體">
      <div className="grid grid-cols-3 gap-x-3 gap-y-6 pb-3 sm:grid-cols-6 lg:grid-cols-3 xl:grid-cols-6">
        {rules.stats.map((a) => (
          <div key={a.key} className="relative rounded-lg border border-gold/40 bg-background/50 px-2 pt-2 pb-5 text-center">
            <p className="truncate text-[0.65rem] font-semibold uppercase tracking-widest text-muted-foreground" title={a.label}>
              {a.label}
            </p>
            <p className="font-display text-3xl leading-tight text-gold" aria-label={`${a.label} modifier`}>
              {formatMod(abilityMod(a.value))}
            </p>
            <div className="absolute inset-x-0 -bottom-4 flex justify-center">
              {canEditCore ? (
                <NumField
                  label={a.label}
                  value={a.value}
                  min={1}
                  max={rules.system ? 9999 : 30}
                  onCommit={(v) => void save(rules.system ? { custom_stats: { ...c.custom_stats, [a.key]: v } } : { [a.key]: v })}
                  className="h-8 w-16 rounded-full border-gold/40 bg-card px-1 text-center"
                />
              ) : (
                <p className="min-w-12 rounded-full border border-gold/40 bg-card px-3 py-1 text-sm tabular-nums" aria-label={`${a.label} score`}>
                  {a.value}
                </p>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="rounded-md border border-border bg-background/50 p-2 text-center">
          <p className="truncate text-xs tracking-widest text-muted-foreground">Proficiency bonus</p>
          <p className="font-display text-xl text-gold">{formatMod(rules.power.proficiency)}</p>
        </div>
        {perception ? (
          <div className="rounded-md border border-border bg-background/50 p-2 text-center">
            <p className="truncate text-xs tracking-widest text-muted-foreground">Passive Perception</p>
            <p className="font-display text-xl text-gold">{passiveScore(perception.modifier)}</p>
          </div>
        ) : null}
      </div>

      <h3 className="mt-4 text-xs uppercase tracking-wider text-muted-foreground">Saving throws</h3>
      <ul className="mt-1 grid gap-x-4 sm:grid-cols-2" aria-label="Saving throws">
        {rules.stats.map((a) => (
          <TrainedRow
            key={a.key}
            name={a.label}
            level={levelOf(saveKey(a.key))}
            modifier={bonus(a.value, a.key, saveKey(a.key))}
            onCycle={canEditCore ? () => cycle(saveKey(a.key)) : undefined}
          />
        ))}
      </ul>

      {skills.length > 0 ? (
        <>
          <h3 className="mt-4 text-xs uppercase tracking-wider text-muted-foreground">Skills</h3>
          <div className="mt-1 grid gap-3 sm:grid-cols-2" role="group" aria-label="Skills">
            {rules.stats
              .filter((a) => skills.some((k) => k.statKey === a.key))
              .map((a) => (
                <section key={a.key} className="rounded-lg border border-gold/40 bg-background/50 px-2 pb-1 pt-2">
                  <h4 className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 px-1 font-display text-sm">
                    <span className="truncate">{a.label}</span>
                    <span className="tabular-nums text-gold">{formatMod(abilityMod(a.value))}</span>
                  </h4>
                  <ul aria-label={`${a.label} skills`}>
                    {skills
                      .filter((k) => k.statKey === a.key)
                      .map((k) => (
                        <TrainedRow
                          key={k.key}
                          name={k.label}
                          level={levelOf(skillProfKey(k.key))}
                          modifier={k.modifier}
                          onCycle={canEditCore ? () => cycle(skillProfKey(k.key)) : undefined}
                        />
                      ))}
                  </ul>
                </section>
              ))}
          </div>
        </>
      ) : null}
      <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
        <p className="min-w-0 text-xs text-muted-foreground">
          A filled dot is proficient and adds the full bonus, a half-filled dot is half proficient and adds half of it (rounded down), an empty dot adds nothing. They are set from the
          character's own stats: saves of the two highest, skills of the highest in full and of the second highest by half.
          {canEditCore ? " Tap a mark to change it." : ""}
          {load.level !== "light" || load.shift.strength !== 0 || load.shift.dexterity !== 0 ? " Weight is already counted in." : ""}
        </p>
        {canEditCore && changed ? (
          <Button variant="outline" size="sm" onClick={() => void save({ proficiencies: {} })}>
            Back to automatic
          </Button>
        ) : null}
      </div>
    </Panel>
  );
}

/** Numbers that follow from the stat modifiers in every game, plus a Transformer's vehicle mode. */
function CombatPanel({ c, save, canEdit, canEditCore, rules }: TabProps) {
  const isBot = rules.power.kind === "upgrades";
  const n = combatNumbers(rules.stats, rules.power.level, isBot && c.alt_mode);
  const mode = altModeName(c.traits);
  const traits = c.traits && typeof c.traits === "object" && !Array.isArray(c.traits) ? c.traits : {};
  const cond = toCondition(c.condition);
  const worn = armorBonus(c.inventory);
  const tempOpen = allowsTempAc(themeOf(rules));
  const temp = tempOpen ? cond.tempAc : 0;
  const cells: [string, string][] = [
    ["Armor Class", String(n.armorClass + worn + temp)],
    ["Initiative", formatMod(n.initiative)],
    ["Hit dice", `${n.hitDice}${n.hitDieBonus === 0 ? "" : ` ${formatMod(n.hitDieBonus)} each`}`],
    ["Speed", `${n.speed} ft`],
  ];
  return (
    <Panel title="Combat" hanzi="戰">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {cells.map(([label, value]) => (
          <div key={label} className="rounded-md border border-border bg-background/50 p-2 text-center">
            <p className="truncate text-xs tracking-widest text-muted-foreground">{label}</p>
            <p className="font-display text-xl text-gold">{value}</p>
          </div>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2" data-testid="ac-parts">
        <p className="min-w-0 text-sm text-muted-foreground">
          Armor Class: {n.armorClass} from the modifiers, <span className="text-foreground">{formatMod(worn)}</span> from equipped armor
          {tempOpen ? <>, <span className="text-foreground">{formatMod(temp)}</span> temporary</> : null}. Armor is put on in the Weapons &amp; armor tab.
        </p>
        {tempOpen ? (
          <label className="text-xs uppercase tracking-wider text-muted-foreground">
            Temporary AC
            {canEdit ? (
              <NumField label="Temporary Armor Class" value={cond.tempAc} min={0} max={MAX_TEMP_AC} onCommit={(v) => void save({ condition: { ...cond, tempAc: v } })} className="mt-1 w-24" />
            ) : (
              <span className="mt-1 block font-display text-xl normal-case tracking-normal text-gold tabular-nums">{cond.tempAc}</span>
            )}
          </label>
        ) : null}
      </div>
      {tempOpen ? <p className="mt-1 text-xs text-muted-foreground">A {rules.words.one} can raise Armor Class for a while: put the amount here while it lasts and set it back to 0 when it ends.</p> : null}
      <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <p className="min-w-0 text-sm text-muted-foreground">
          {rules.hpLabel} from the modifiers at this level: <span className="text-foreground">{n.maxHp.toLocaleString("en-US")}</span>
        </p>
        {canEditCore && c.max_hp !== n.maxHp ? (
          <Button size="sm" variant="outline" onClick={() => void save({ max_hp: n.maxHp, hp: Math.min(c.hp, n.maxHp) })}>
            Set maximum to {n.maxHp.toLocaleString("en-US")}
          </Button>
        ) : null}
      </div>
      {isBot ? (
        <div className="mt-3 space-y-2 border-t border-border pt-3">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
            <p className="min-w-0 text-sm">
              {c.alt_mode ? `In vehicle mode${mode ? ` (${mode})` : ""}: moving ${VEHICLE_SPEED} times as fast.` : "In robot mode."}
            </p>
            {canEdit ? (
              <Button size="sm" variant={c.alt_mode ? "secondary" : "default"} onClick={() => void save({ alt_mode: !c.alt_mode })}>
                {c.alt_mode ? "Return to robot mode" : "Transform to vehicle"}
              </Button>
            ) : null}
          </div>
          {canEditCore ? (
            <EditableText label="Vehicle mode" value={mode} placeholder="Vehicle mode, e.g. Sports car, Jet" onCommit={(v) => void save({ traits: { ...traits, alt_mode_name: v.slice(0, 60) } })} />
          ) : null}
        </div>
      ) : null}
      <p className="mt-3 text-xs text-muted-foreground">
        These rise with the modifiers: Armor Class, initiative and speed from Dexterity (or the stat that plays it), hit dice and {rules.hpLabel} from Constitution and level.
      </p>
    </Panel>
  );
}

function CoreTab({ c, save, canEdit, canEditCore, rules, userId }: TabProps & { userId: string }) {
  const raceTheme = rules.system ? rules.system.theme : "murim";
  const tiers = rules.system && rules.system.tiers.length > 0 ? rules.system.tiers : REALMS;
  const power = rules.power;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Vitality" hanzi="氣">
        <div className="space-y-6">
          <Vital
            label={rules.hpLabel}
            tone="hp"
            value={c.hp}
            max={c.max_hp}
            cap={MAX_HP_CAP}
            minMax={1}
            down="Damage"
            up="Heal"
            canEdit={canEdit}
            canEditCore={canEditCore}
            onChange={(hp) => {
              const cond = toCondition(c.condition);
              // Back above 0 health: the death saves start over.
              const fresh = c.hp <= 0 && hp > 0 && cond.saves.successes + cond.saves.failures > 0;
              void save(fresh ? { hp, condition: { ...cond, saves: { successes: 0, failures: 0 } } } : { hp });
            }}
            onMax={(max_hp) => void save({ max_hp, hp: Math.min(c.hp, max_hp) })}
          />
          <Vital
            label={rules.energyLabel}
            tone="ki"
            value={c.ki}
            max={c.max_ki}
            cap={MAX_KI_CAP}
            minMax={0}
            down="Spend"
            up="Recover"
            canEdit={canEdit}
            canEditCore={canEditCore}
            onChange={(ki) => void save({ ki })}
            onMax={(max_ki) => void save({ max_ki, ki: Math.min(c.ki, max_ki) })}
          />
        </div>
      </Panel>

      <Panel title={power.title} hanzi={power.kind === "realm" ? "境" : "力"}>
        <p className="mb-3 font-display text-lg text-foreground">{rules.rank}</p>
        {power.kind === "realm" || power.kind === "tiers" ? (
          <div className="grid grid-cols-2 gap-3">
          <label className="text-xs uppercase tracking-wider text-muted-foreground">
            {power.kind === "realm" ? "Realm" : "Rank"}
            <select
              className="field mt-1"
              value={c.realm}
              disabled={!canEditCore}
              onChange={(e) => void save({ realm: Number(e.target.value) })}
            >
              {tiers.map((r, i) => (
                <option key={r} value={i + 1}>
                  {i + 1}. {r}
                </option>
              ))}
            </select>
          </label>
{power.kind === "realm" ? (
          <label className="text-xs uppercase tracking-wider text-muted-foreground">
            Stage
            <select
              className="field mt-1"
              value={c.stage}
              disabled={!canEditCore}
              onChange={(e) => void save({ stage: Number(e.target.value) })}
            >
              {STAGES.map((s, i) => (
                <option key={s} value={i + 1}>
                  {s}
                </option>
              ))}
            </select>
          </label>
            ) : null}
          </div>
        ) : null}
        {power.field ? (
          <div className="space-y-2">
            {power.kind === "upgrades" ? (
              <p className="text-sm tabular-nums text-muted-foreground">
                {rules.energyLabel} reserve <span className="text-foreground">{c.max_ki.toLocaleString("en-US")}</span> + upgrades{" "}
                <span className="text-foreground">{Number(c.power).toLocaleString("en-US")}</span>
              </p>
            ) : null}
            {canEditCore ? (
              <label className="block text-xs uppercase tracking-wider text-muted-foreground">
                {power.field.label}
                <NumField label={power.field.label} value={Math.max(power.field.min, Number(c.power))} min={power.field.min} max={power.field.max} onCommit={(v) => void save({ power: v })} className="mt-1 w-full" />
              </label>
            ) : null}
            <p className="text-xs text-muted-foreground">{power.field.help}</p>
          </div>
        ) : null}
        {power.kind === "bounty" ? <PirateTraitsEditor c={c} save={save} canEditCore={canEditCore} /> : null}
        {power.kind === "realm" ? (
        <div className="mt-5 space-y-4">
          {(
            [
              ["fighting_mastery", "Fighting mastery", "gold"],
            ] as const
          ).map(([key, label, tone]) => (
            <div key={key} className="space-y-1.5">
              <div className="flex items-center justify-between text-sm">
                <span>{label}</span>
                <span className="font-display tabular-nums text-gold">{Number(c[key]).toFixed(1)}%</span>
              </div>
              {canEditCore ? (
                <Slider
                  aria-label={label}
                  key={`${key}-${c[key]}`}
                  defaultValue={[Number(c[key])]}
                  min={0}
                  max={100}
                  step={0.5}
                  onValueCommit={(v) => void save({ [key]: v[0] ?? 0 })}
                />
              ) : (
                <Meter value={Number(c[key])} max={100} tone={tone} label={label} />
              )}
            </div>
          ))}
        </div>
        ) : null}
      </Panel>

      <Panel title="Prestige" hanzi="望">
        <p className="font-display text-3xl tabular-nums text-gold" data-testid="prestige">
          {Number(c.prestige).toLocaleString("en-US")}
        </p>
        <p className="text-sm text-foreground">{prestigeLabel(c.prestige)}</p>
        {canEditCore ? (
          <label className="mt-3 block text-xs uppercase tracking-wider text-muted-foreground">
            Prestige
            <NumField label="Prestige" value={c.prestige} min={0} max={MAX_PRESTIGE} onCommit={(v) => void save({ prestige: v })} className="mt-1 w-full" />
          </label>
        ) : null}
        <p className="mt-2 text-xs text-muted-foreground">
          How widely strangers know, revere and admire this character. It is earned in play and is the same stat in every game.
        </p>
      </Panel>

      <CombatPanel c={c} save={save} canEdit={canEdit} canEditCore={canEditCore} rules={rules} />

      <AbilitiesPanel c={c} save={save} canEdit={canEdit} canEditCore={canEditCore} rules={rules} />

      <Panel title="Identity" hanzi="名">
        <div className="space-y-3">
          <label className="block text-xs uppercase tracking-wider text-muted-foreground">
            Name
            <EditableText label="Name" value={c.name} disabled={!canEdit} onCommit={(name) => name && void save({ name })} className="mt-1" />
          </label>
          <label className="block text-xs uppercase tracking-wider text-muted-foreground">
            Title
            <EditableText label="Title" value={c.title} disabled={!canEdit} onCommit={(title) => void save({ title })} className="mt-1" placeholder={rules.system ? "A name earned in play" : "e.g. The Midnight Blade"} />
          </label>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
            <label className="block min-w-0 text-xs uppercase tracking-wider text-muted-foreground">
              Race
              {raceIsOpen(raceTheme) ? (
                <EditableText label="Race" value={c.race} disabled={!canEditCore} onCommit={(race) => void save({ race: race.slice(0, 60) })} className="mt-1" placeholder="Type your own" />
              ) : (
                <select aria-label="Race" className="field mt-1" value={c.race} disabled={!canEditCore} onChange={(e) => void save({ race: e.target.value })}>
                  <option value="">Choose a race</option>
                  {racesFor(raceTheme).map((x) => (
                    <option key={x.name} value={x.name}>
                      {x.name}
                    </option>
                  ))}
                </select>
              )}
            </label>
            <div className="text-xs uppercase tracking-wider text-muted-foreground">
              Height (ft / in)
              {canEditCore ? (
                <div className="mt-1 grid grid-cols-2 gap-1">
                  <NumField label="Height, feet" value={Math.floor(Number(c.height) / 12)} min={0} max={8000} onCommit={(v) => void save({ height: Math.max(1, v * 12 + (Math.round(Number(c.height)) % 12)) })} className="w-20" />
                  <NumField label="Height, inches" value={Math.round(Number(c.height)) % 12} min={0} max={11} onCommit={(v) => void save({ height: Math.max(1, Math.floor(Number(c.height) / 12) * 12 + v) })} className="w-16" />
                </div>
              ) : (
                <span data-testid="height" className="mt-1 block font-display text-xl normal-case tracking-normal text-gold tabular-nums">{formatHeight(Number(c.height))}</span>
              )}
            </div>
          </div>
          {rules.system ? null : <ClassEditor c={c} save={save} canEditCore={canEditCore} />}
        </div>
      </Panel>

      <PersonalPanel c={c} save={save} canEdit={canEdit} canEditCore={canEditCore} rules={rules} userId={userId} />
    </div>
  );
}

function AddForm({ children, onAdd, label }: { children: ReactNode; onAdd: (form: FormData) => void; label: string }) {
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    onAdd(new FormData(e.currentTarget));
    e.currentTarget.reset();
  };
  return (
    <form onSubmit={submit} className="mt-4 grid gap-2 border-t border-border pt-4 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(8rem,1fr))]">
      {children}
      <Button type="submit" variant="secondary">
        {label}
      </Button>
    </form>
  );
}

function TechniquesTab({ c, save, canEdit, userId, rules }: TabProps & { userId: string }) {
  const energy = rules.energyLabel;
  const rewards = useRewards(c);
  const attack = useAttack({ userId, campaignId: c.campaign_id, roller: c.name });
  const load = encumbrance(carriedWeight(c.inventory), rules.system ? 10 : c.strength, Number(c.body_weight), rules.usualWeight);

  const use = async (t: Technique) => {
    const spent = spendKi(c.ki, t.kiCost);
    if (!spent.ok) {
      toast.error(`Not enough ${energy} for ${t.name}: it needs ${t.kiCost}, you have ${c.ki}.`);
      return;
    }
    const g = toGrowth(c.growth);
    const dice = parseDice(t.damage);
    // Something fully mastered hits a little harder; a critical boosts the mastery of what was used.
    const mastered = (g.masteries.find((m) => m.name.toLowerCase() === t.name.trim().toLowerCase())?.percent ?? 0) >= 100;
    const a = dice
      ? await attack(t.name, { toHit: { count: 1, sides: 20, modifier: spellNumbers(rules.stats, rules.power.proficiency).attack + load.penalty }, damage: dice, critFrom: rewards.combat.critFrom, bonus: mastered ? rewards.combat.masteredDamage : 0 })
      : null;
    const boost = a?.critical ? rewards.combat.critMastery : 0;
    await save({ ki: spent.ki, growth: logGain(touchMastery(g, t.name, 0.5 + boost, rewards.actions.technique, newId), `Used ${t.name}`, rewards.actions.technique, gainUnit(themeOf(rules)), new Date().toISOString()) });
    if (a) attackToast(t.name, a, boost);
    else toast.success(`${t.name} unleashed`, { description: `${t.kiCost} ${energy} spent` });
  };

  return (
    <Panel title={rules.words.title} hanzi="技" action={<span className="text-sm tabular-nums text-ki">{energy} {c.ki.toLocaleString()} / {c.max_ki.toLocaleString()}</span>}>
      <SpellHeader c={c} rules={rules} />
      {c.techniques.length === 0 ? <EmptyNote>No {rules.words.many} learned yet.</EmptyNote> : null}
      <ul className="space-y-2">
        {c.techniques.map((t) => (
          <li key={t.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-md border border-border bg-background/50 p-3">
            <div className="min-w-0">
              <p className="truncate font-display text-base">{t.name}</p>
              <p className="text-sm text-muted-foreground">{t.description}</p>
              <p className="mt-1 text-xs">
                <span className="text-ki">{t.kiCost} {energy}</span>
                {t.damage ? <span className="text-muted-foreground"> · Damage {t.damage}</span> : null}
              </p>
            </div>
            {canEdit ? (
              <div className="flex shrink-0 items-center gap-1">
                <Button onClick={() => void use(t)} disabled={t.kiCost > c.ki}>
                  Use
                </Button>
                <Button size="icon" variant="ghost" aria-label={`Forget ${t.name}`} onClick={() => void save({ techniques: c.techniques.filter((x) => x.id !== t.id) })}>
                  <Trash2 />
                </Button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      {canEdit ? (
        <AddForm
          label="Learn technique"
          onAdd={(f) => {
            const name = text(f, "name");
            if (!name) return;
            void save({
              techniques: [
                ...c.techniques,
                { id: newId(), name, description: text(f, "description"), kiCost: clamp(num(f, "kiCost"), 0, MAX_KI_CAP), damage: text(f, "damage") },
              ],
            });
          }}
        >
          <input name="name" required aria-label="Technique name" placeholder="Technique name" className="field" />
          <input name="description" aria-label="Technique description" placeholder="Description" className="field" />
          <input name="kiCost" type="number" min={0} max={MAX_KI_CAP} defaultValue={2} aria-label={`${energy} cost`} className="field" />
          <input name="damage" aria-label="Damage dice" placeholder="Damage, e.g. 2d6+3" className="field" />
        </AddForm>
      ) : null}
    </Panel>
  );
}

/** The game a sheet belongs to: Murim, a built-in game's theme, or "custom". */

function InventoryTab({ c, save, canEdit, canEditCore, rules }: TabProps) {
  const theme = themeOf(rules);
  const rewards = useRewards(c);
  const treasure = treasureLabel(theme);
  const kindLabel: Record<ItemKind, string> = { item: "Inventory", equipment: "Equipment", treasure: `${treasure}s`, weapon: "Weapons", armor: "Armor", tool: "Tools" };
  const weight = carriedWeight(c.inventory);
  const strength = rules.system ? 10 : c.strength;
  const bodyWeight = Number(c.body_weight);
  const load = encumbrance(weight, strength, bodyWeight, rules.usualWeight);
  const patchItem = (id: string, change: Partial<Item>) =>
    void save({ inventory: c.inventory.map((i) => (i.id === id ? { ...i, ...change } : i)) });

  return (
    <div className="space-y-4">
      <Panel title="Currency" hanzi="財">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {currenciesFor(theme).map(([key, label]) => (
            <label key={key} className="text-xs uppercase tracking-wider text-muted-foreground">
              {label}
              {canEditCore ? (
                <NumField label={label} value={c[key]} min={0} max={2_000_000_000} onCommit={(v) => void save({ [key]: v })} className="mt-1" />
              ) : (
                <span className="mt-1 block font-display text-xl normal-case tracking-normal text-gold tabular-nums">{c[key].toLocaleString()}</span>
              )}
            </label>
          ))}
        </div>
      </Panel>
      <Panel title="Carried weight" hanzi="重">
        <Meter label="Load" tone="gold" value={Math.min(weight, carryCapacity(strength, rules.usualWeight))} max={carryCapacity(strength, rules.usualWeight)} />
        <p data-testid="load-status" className={`mt-2 text-sm ${load.level === "light" ? "text-muted-foreground" : "text-crimson"}`}>
          {weight} lb of {carryCapacity(strength, rules.usualWeight)} lb · {load.label}
          {load.level !== "light" ? ` — ${formatMod(load.penalty)} to every check${load.physicalDisadvantage ? ", disadvantage on Strength, Dexterity and Constitution" : ""}` : ""}
        </p>
        <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3 border-t border-border pt-3">
          <p data-testid="weight-shift" className="min-w-0 text-sm text-muted-foreground">
            Total weight {Math.round((bodyWeight + weight) * 10) / 10} lb (body + gear) ·{" "}
            <span className="text-gold">
              Strength rolls {formatMod(load.shift.strength)}, Dexterity rolls {formatMod(load.shift.dexterity)}
            </span>
            <span className="mt-1 block text-xs">
              {rules.usualWeight
                ? `Weight is judged against this character's kind (usually ${rules.usualWeight[0].toLocaleString("en-US")} to ${rules.usualWeight[1].toLocaleString("en-US")} lb): well over that adds to Strength rolls and takes from Dexterity rolls (up to 3); under it is the other way round.`
                : `Every full 100 lb over ${DEFAULT_BODY_WEIGHT} adds 1 to Strength rolls and takes 1 from Dexterity rolls (up to 3). Under 100 lb it is the other way round.`}
            </span>
          </p>
          <label className="text-xs uppercase tracking-wider text-muted-foreground">
            Body weight (lb)
            {canEditCore ? (
              <NumField label="Body weight in pounds" value={bodyWeight} min={1} max={MAX_BODY_WEIGHT} onCommit={(v) => void save({ body_weight: v })} className="mt-1 w-28" />
            ) : (
              <span className="mt-1 block font-display text-xl normal-case tracking-normal text-gold tabular-nums">{bodyWeight}</span>
            )}
          </label>
        </div>
      </Panel>
      {(["equipment", "treasure", "item"] as const).map((kind) => {
        const items = c.inventory.filter((i) => i.kind === kind);
        return (
          <Panel key={kind} title={kindLabel[kind]}>
            {items.length === 0 ? <EmptyNote>Nothing here yet.</EmptyNote> : null}
            <ul className="space-y-2">
              {items.map((i) => (
                <li key={i.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-md border border-border bg-background/50 p-3">
                  <div className="min-w-0">
                    <p className="truncate">
                      {i.name} {i.qty > 1 ? <span className="text-muted-foreground">×{i.qty}</span> : null}
                      {i.weight ? <span className="ml-2 text-xs text-muted-foreground tabular-nums">{i.weight} lb{i.qty > 1 ? " each" : ""}</span> : null}
                      {i.equipped ? <span className="ml-2 rounded-sm bg-primary px-1.5 py-0.5 text-xs text-primary-foreground">Equipped</span> : null}
                    </p>
                    {i.description ? <p className="text-sm text-muted-foreground">{i.description}</p> : null}
                  </div>
                  {canEdit ? (
                    <div className="flex shrink-0 items-center gap-1">
                      {kind !== "item" ? (
                        <Button variant="outline" onClick={() =>
                            i.equipped
                              ? patchItem(i.id, { equipped: false })
                              : void save({
                                  inventory: c.inventory.map((x) => (x.id === i.id ? { ...x, equipped: true } : x)),
                                  growth: logGain(touchMastery(toGrowth(c.growth), i.name, 1, rewards.actions.equip, newId), `Equipped ${i.name}`, rewards.actions.equip, gainUnit(themeOf(rules)), new Date().toISOString()),
                                })
                          }>
                          {i.equipped ? "Unequip" : "Equip"}
                        </Button>
                      ) : (
                        <>
                          <Button size="icon" variant="outline" aria-label={`One less ${i.name}`} onClick={() => patchItem(i.id, { qty: Math.max(1, i.qty - 1) })}>
                            <Minus />
                          </Button>
                          <Button size="icon" variant="outline" aria-label={`One more ${i.name}`} onClick={() => patchItem(i.id, { qty: i.qty + 1 })}>
                            <Plus />
                          </Button>
                        </>
                      )}
                      {kind === "equipment" ? (
                        <Button variant="ghost" aria-label={`Move ${i.name} to Weapons`} onClick={() => patchItem(i.id, { kind: "weapon" })}>
                          Weapon
                        </Button>
                      ) : null}
                      <Button size="icon" variant="ghost" aria-label={`Discard ${i.name}`} onClick={() => void save({ inventory: c.inventory.filter((x) => x.id !== i.id) })}>
                        <Trash2 />
                      </Button>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          </Panel>
        );
      })}
      {canEdit ? (
        <Panel title="Add to inventory">
          <AddForm
            label="Add"
            onAdd={(f) => {
              const name = text(f, "name");
              if (!name) return;
              const kind = (["item", "equipment", "treasure"] as const).find((k) => k === text(f, "kind")) ?? "item";
              void save({
                inventory: [...c.inventory, { id: newId(), name, kind, qty: clamp(num(f, "qty", 1), 1, 9999), equipped: false, description: text(f, "description"), weight: Math.min(2000, Math.max(0, num(f, "weight"))) }],
              });
            }}
          >
            <input name="name" required aria-label="Item name" placeholder="Name" className="field" />
            <select name="kind" aria-label="Item kind" className="field">
              <option value="item">Item</option>
              <option value="equipment">Equipment</option>
              <option value="treasure">{treasure}</option>
            </select>
            <input name="qty" type="number" min={1} defaultValue={1} aria-label="Quantity" className="field" />
            <input name="weight" type="number" min={0} step="0.1" aria-label="Weight in pounds" placeholder="Weight (lb)" className="field" />
            <input name="description" aria-label="Item description" placeholder="Description" className="field" />
          </AddForm>
        </Panel>
      ) : null}
    </div>
  );
}

function StandingRow({
  name,
  sub,
  value,
  canEdit,
  onChange,
  onRemove,
}: {
  name: string;
  sub: string;
  value: number;
  canEdit: boolean;
  onChange: (v: number) => void;
  onRemove: () => void;
}) {
  return (
    <li className="rounded-md border border-border bg-background/50 p-3">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <div className="min-w-0">
          <p className="truncate">{name}</p>
          <p className="truncate text-xs text-muted-foreground">{sub}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className={`text-sm tabular-nums ${value < 0 ? "text-crimson" : "text-gold"}`}>
            {formatMod(value)} · {affinityLabel(value)}
          </span>
          {canEdit ? (
            <Button size="icon" variant="ghost" aria-label={`Remove ${name}`} onClick={onRemove}>
              <Trash2 />
            </Button>
          ) : null}
        </div>
      </div>
      {canEdit ? (
        <Slider
          aria-label={`${name} standing`}
          key={value}
          className="mt-3"
          defaultValue={[value]}
          min={-100}
          max={100}
          step={5}
          onValueCommit={(v) => onChange(v[0] ?? 0)}
        />
      ) : null}
    </li>
  );
}

/** Armor (worn pieces add to Armor Class) or tools the character carries, listed under the Weapons & armor tab. */
function GearPanel({ c, save, canEdit, kind }: Pick<TabProps, "c" | "save" | "canEdit"> & { kind: "armor" | "tool" }) {
  const isArmor = kind === "armor";
  const items = c.inventory.filter((i) => i.kind === kind);
  const word = isArmor ? "armor" : "tool";
  return (
    <Panel title={isArmor ? "Armor" : "Tools"} hanzi={isArmor ? "甲" : "具"} action={isArmor ? <span className="text-sm tabular-nums text-gold">{formatMod(armorBonus(c.inventory))} AC worn</span> : undefined}>
      {items.length === 0 ? <EmptyNote>{isArmor ? "No armor yet." : "No tools yet."}</EmptyNote> : null}
      <ul className="space-y-2" data-testid={`gear-${kind}`}>
        {items.map((i) => (
          <li key={i.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-md border border-border bg-background/50 p-3">
            <div className="min-w-0">
              <p className="truncate">
                {i.name}
                {isArmor ? <span className="ml-2 text-sm tabular-nums text-gold">{formatMod(Number(i.ac) || 0)} AC</span> : null}
                {i.equipped ? <span className="ml-2 rounded-sm bg-primary px-1.5 py-0.5 text-xs text-primary-foreground">{isArmor ? "Worn" : "In hand"}</span> : null}
              </p>
              <p className="truncate text-xs text-muted-foreground tabular-nums">
                {i.weight ? `${i.weight} lb` : "No weight"}
                {i.description ? ` · ${i.description}` : ""}
              </p>
            </div>
            {canEdit ? (
              <div className="flex shrink-0 items-center gap-1">
                <Button variant="outline" aria-label={`${i.equipped ? "Take off" : "Equip"} ${i.name}`} onClick={() => void save({ inventory: c.inventory.map((x) => (x.id === i.id ? { ...x, equipped: !x.equipped } : x)) })}>
                  {i.equipped ? "Take off" : "Equip"}
                </Button>
                <Button size="icon" variant="ghost" aria-label={`Discard ${i.name}`} onClick={() => void save({ inventory: c.inventory.filter((x) => x.id !== i.id) })}>
                  <Trash2 />
                </Button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      {canEdit ? (
        <div className="mt-4 border-t border-border pt-4">
          <AddForm
            label={`Add ${word}`}
            onAdd={(f) => {
              const name = text(f, "name");
              if (!name) return;
              void save({
                inventory: [
                  ...c.inventory,
                  { id: newId(), name, kind, qty: 1, equipped: false, description: text(f, "description"), weight: Math.min(2000, Math.max(0, num(f, "weight"))), ...(isArmor ? { ac: clamp(Math.floor(num(f, "ac")), 0, MAX_ITEM_AC) } : {}) },
                ],
              });
            }}
          >
            <input name="name" required maxLength={60} aria-label={`Name of the ${word}`} placeholder={isArmor ? "Armor, e.g. Chain shirt" : "Tool, e.g. Smith's hammer"} className="field" />
            {isArmor ? <input name="ac" type="number" min={0} max={MAX_ITEM_AC} defaultValue={1} aria-label="Armor Class it adds" placeholder="AC it adds" className="field" /> : null}
            <input name="weight" type="number" min={0} max={2000} step="0.1" aria-label={`Weight of the ${word} in pounds`} placeholder="Weight (lb)" className="field" />
            <input name="description" maxLength={200} aria-label={`Description of the ${word}`} placeholder="Description" className="field" />
          </AddForm>
        </div>
      ) : null}
      <p className="mt-3 text-xs text-muted-foreground">
        {isArmor
          ? "Every piece of armor that is equipped adds its amount to Armor Class, shown on the Core tab. Its weight counts toward what the character carries."
          : "Tools the character carries and works with. Their weight counts toward what the character carries."}
      </p>
    </Panel>
  );
}

/** Weapons carried (with their damage and how well they are mastered) and the weapons the character has trained with. */
function WeaponsTab({ c, save, canEdit, userId, rules }: TabProps & { userId: string }) {
  const rewards = useRewards(c);
  const attack = useAttack({ userId, campaignId: c.campaign_id, roller: c.name });
  const load = encumbrance(carriedWeight(c.inventory), rules.system ? 10 : c.strength, Number(c.body_weight), rules.usualWeight);
  const g = toGrowth(c.growth);
  const unit = gainUnit(themeOf(rules));
  const weapons = c.inventory.filter((i) => i.kind === "weapon");
  const masteryOf = (name: string) => g.masteries.find((m) => m.name.toLowerCase() === name.trim().toLowerCase())?.percent ?? 0;

  const strike = async (w: Item) => {
    // The attack uses the better of the Strength-like and Dexterity-like stats, with proficiency and the load carried.
    const swing = (["strength", "dexterity"] as const).map((role) => checkSpec({ score: roleScore(rules.stats, role), statKey: role, proficiency: rules.power.proficiency, mode: "normal", load }));
    const toHit = swing.reduce((best, s) => (s.modifier > best.modifier ? s : best));
    const a = await attack(w.name, { toHit, damage: parseDice(w.damage ?? ""), critFrom: rewards.combat.critFrom, bonus: masteryOf(w.name) >= 100 ? rewards.combat.masteredDamage : 0 });
    // Using a weapon builds its mastery, as using an ability does; a critical boosts it greatly.
    const boost = a.critical ? rewards.combat.critMastery : 0;
    await save({ growth: touchMastery(g, w.name, 0.5 + boost, 0, newId, "", 0, "weapon") });
    attackToast(w.name, a, boost);
  };

  const equip = (w: Item) =>
    w.equipped
      ? void save({ inventory: c.inventory.map((x) => (x.id === w.id ? { ...x, equipped: false } : x)) })
      : void save({
          inventory: c.inventory.map((x) => (x.id === w.id ? { ...x, equipped: true } : x)),
          growth: logGain(touchMastery(g, w.name, 1, rewards.actions.equip, newId, "", 0, "weapon"), `Equipped ${w.name}`, rewards.actions.equip, unit, new Date().toISOString()),
        });

  return (
    <div className="space-y-4">
      <Panel title="Weapons" hanzi="刃">
        {weapons.length === 0 ? <EmptyNote>No weapons yet.</EmptyNote> : null}
        <ul className="space-y-2" data-testid="weapons">
          {weapons.map((w) => (
            <li key={w.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-md border border-border bg-background/50 p-3">
              <div className="min-w-0">
                <p className="truncate">
                  {w.name}
                  {w.damage ? <span className="ml-2 text-sm tabular-nums text-gold">{w.damage}</span> : null}
                  {w.equipped ? <span className="ml-2 rounded-sm bg-primary px-1.5 py-0.5 text-xs text-primary-foreground">Equipped</span> : null}
                </p>
                <p className="truncate text-xs text-muted-foreground tabular-nums">
                  Mastery {masteryOf(w.name)}%{w.weight ? ` · ${w.weight} lb` : ""}
                  {w.description ? ` · ${w.description}` : ""}
                </p>
              </div>
              {canEdit ? (
                <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
                  <Button variant="secondary" aria-label={`Strike with ${w.name}`} onClick={() => void strike(w)}>
                    Strike
                  </Button>
                  <Button variant="outline" aria-label={`${w.equipped ? "Unequip" : "Equip"} ${w.name}`} onClick={() => equip(w)}>
                    {w.equipped ? "Unequip" : "Equip"}
                  </Button>
                  <Button size="icon" variant="ghost" aria-label={`Discard ${w.name}`} onClick={() => void save({ inventory: c.inventory.filter((x) => x.id !== w.id) })}>
                    <Trash2 />
                  </Button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
        {canEdit ? (
          <div className="mt-4 border-t border-border pt-4">
            <AddForm
              label="Add weapon"
              onAdd={(f) => {
                const name = text(f, "name");
                if (!name) return;
                const damage = text(f, "damage").slice(0, 20);
                if (damage && !parseDice(damage)) {
                  toast.error("Write the damage as dice, e.g. 1d8+2.");
                  return;
                }
                void save({
                  inventory: [...c.inventory, { id: newId(), name, kind: "weapon", qty: 1, equipped: false, description: text(f, "description"), weight: Math.min(2000, Math.max(0, num(f, "weight"))), damage }],
                });
              }}
            >
              <input name="name" required maxLength={60} aria-label="Weapon name" placeholder="Weapon name" className="field" />
              <input name="damage" maxLength={20} aria-label="Weapon damage dice" placeholder="Damage, e.g. 1d8+2" className="field" />
              <input name="weight" type="number" min={0} max={2000} step="0.1" aria-label="Weapon weight in pounds" placeholder="Weight (lb)" className="field" />
              <input name="description" maxLength={200} aria-label="Weapon description" placeholder="Description" className="field" />
            </AddForm>
          </div>
        ) : null}
        <p className="mt-3 text-xs text-muted-foreground">
          Striking rolls a d20 to hit, then the damage. A natural {rewards.combat.critFrom}{rewards.combat.critFrom < 20 ? " or more" : ""} is a critical: it deals the most the damage dice could show plus the roll, and
          gives the weapon a big boost in mastery (+{rewards.combat.critMastery}%). A weapon at 100% mastery deals +{rewards.combat.masteredDamage} damage on every hit. Equipping a weapon for the first time or striking with it
          builds its mastery, and its weight counts toward what the character carries.
        </p>
      </Panel>
      <Panel title="Mastery of weapons, armor and fighting styles" hanzi="精">
        <div className="grid gap-5 sm:grid-cols-3">
          <MasteryGroup c={c} save={save} canEdit={canEdit} rules={rules} kind="weapon" title="Weapons" />
          <MasteryGroup c={c} save={save} canEdit={canEdit} rules={rules} kind="armor" title="Armor" />
          <MasteryGroup c={c} save={save} canEdit={canEdit} rules={rules} kind="style" title="Fighting styles" />
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Each specific weapon, kind of armor and fighting style has its own mastery, raised by training it here, in the Training tab or in a group session with the Dungeon Master. The suggestions
          belong to this game; anything else that fits its world can be typed. Mastery gets harder at every 25% reached.
        </p>
      </Panel>
      <GearPanel c={c} save={save} canEdit={canEdit} kind="armor" />
      <GearPanel c={c} save={save} canEdit={canEdit} kind="tool" />
      <Panel title="Trained with" hanzi="習">
        <div className="grid gap-4 sm:grid-cols-3">
          <TrainedList kind="weapons" label="Weapons" g={g} write={(growth) => save({ growth })} canEdit={canEdit} />
          <TrainedList kind="armor" label="Armor" g={g} write={(growth) => save({ growth })} canEdit={canEdit} />
          <TrainedList kind="tools" label="Tools" g={g} write={(growth) => save({ growth })} canEdit={canEdit} />
        </div>
        <p className="mt-3 text-xs text-muted-foreground">The kinds of weapon, armor and tool this character has trained long enough to use properly. Nothing is known at the start.</p>
      </Panel>
    </div>
  );
}

function BondsTab({ c, save, canEdit, rules }: TabProps) {
  const setBond = (id: string, change: Partial<Bond>) =>
    void save({ relationships: c.relationships.map((b) => (b.id === id ? { ...b, ...change } : b)) });
  const setFaction = (id: string, change: Partial<FactionRep>) =>
    void save({ factions: c.factions.map((f) => (f.id === id ? { ...f, ...change } : f)) });

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="NPC relationships" hanzi="緣">
        {c.relationships.length === 0 ? <EmptyNote>No bonds recorded.</EmptyNote> : null}
        <ul className="space-y-2">
          {c.relationships.map((b) => (
            <StandingRow
              key={b.id}
              name={b.name}
              sub={b.role}
              value={b.affinity}
              canEdit={canEdit}
              onChange={(affinity) => setBond(b.id, { affinity })}
              onRemove={() => void save({ relationships: c.relationships.filter((x) => x.id !== b.id) })}
            />
          ))}
        </ul>
        {canEdit ? (
          <AddForm
            label="Add NPC"
            onAdd={(f) => {
              const name = text(f, "name");
              if (name) void save({ relationships: [...c.relationships, { id: newId(), name, role: text(f, "role"), affinity: 0 }] });
            }}
          >
            <input name="name" required aria-label="NPC name" placeholder="NPC name" className="field" />
            <input name="role" aria-label="NPC role" placeholder={rules.system ? "Role, e.g. Mentor" : "Role, e.g. Sect elder"} className="field" />
          </AddForm>
        ) : null}
      </Panel>
      <Panel title="Faction reputation" hanzi="派">
        {c.factions.length === 0 ? <EmptyNote>No faction knows your name yet.</EmptyNote> : null}
        <ul className="space-y-2">
          {c.factions.map((f) => (
            <StandingRow
              key={f.id}
              name={f.name}
              sub="Faction"
              value={f.reputation}
              canEdit={canEdit}
              onChange={(reputation) => setFaction(f.id, { reputation })}
              onRemove={() => void save({ factions: c.factions.filter((x) => x.id !== f.id) })}
            />
          ))}
        </ul>
        {canEdit ? (
          <AddForm
            label="Add faction"
            onAdd={(f) => {
              const name = text(f, "name");
              if (name) void save({ factions: [...c.factions, { id: newId(), name, reputation: 0 }] });
            }}
          >
            <input name="name" required aria-label="Faction name" placeholder="Faction name" className="field" />
          </AddForm>
        ) : null}
      </Panel>
    </div>
  );
}

export function CharacterSheet({
  character: c,
  userId,
  canEdit: mayEdit,
  canEditCore,
}: {
  character: Character;
  userId: string;
  /** Owner or the campaign's Dungeon Master. */
  canEdit: boolean;
  /** May change statistics: the Dungeon Master, or the owner while outside any campaign. */
  canEditCore: boolean;
}) {
  const save = useCharacterUpdate(c);
  const rules = rulesFor(c, useSystems());
  const dead = toCondition(c.condition).dead;
  // A dead character is frozen for its player; the Dungeon Master (or the owner outside a campaign) can still change it.
  const canEdit = mayEdit && !frozenByDeath(c.condition, canEditCore);
  const props: TabProps = { c, save, canEdit, canEditCore, rules };
  const rewards = useRewards(c);
  /** A critical on a skill check gives that skill a big boost in mastery. */
  const critSkill = (skill: string) => {
    const boost = rewards.combat.critMastery;
    if (boost <= 0) return;
    void save({ growth: touchMastery(toGrowth(c.growth), skill, boost, 0, newId, "", 0, "skill") });
    toast.success(`Critical! ${skill} mastery boosted (+${boost}%)`);
  };

  return (
    <div className="space-y-4">
      <header className="panel grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 p-3 sm:gap-4 sm:p-5">
        <Portrait c={c} fallback={rules.badge} className="size-12 text-3xl sm:size-16 sm:text-4xl" />
        <div className="min-w-0">
          <h1 className="truncate text-xl text-gilded sm:text-3xl">{c.name}</h1>
          <p className="truncate text-sm text-muted-foreground">
            {c.title ? `${c.title} · ` : rules.system ? "" : `${NAMELESS_TITLE} · `}
            {c.race ? `${c.race} · ` : ""}
            {rules.pathName} · {rules.rank}
          </p>
          <p className="mt-1 flex flex-wrap gap-2 text-xs tabular-nums sm:hidden" data-testid="vitals-chips">
            <span className="rounded-sm border border-hp/60 px-1.5 py-0.5 text-hp">
              {rules.hpLabel} {c.hp}/{c.max_hp}
            </span>
            <span className="rounded-sm border border-ki/60 px-1.5 py-0.5 text-ki">
              {rules.energyLabel} {c.ki}/{c.max_ki}
            </span>
          </p>
          {canEdit && !canEditCore ? (
            <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
              <Lock className="size-3 shrink-0" /> Statistics, rank, Prestige and money are set by your Dungeon Master.
            </p>
          ) : null}
        </div>
      </header>

      {dead ? (
        <p role="status" className="panel border-crimson/60 p-3 text-sm text-crimson">
          This character has died.{canEditCore ? " You can bring them back from the Health tab." : mayEdit ? " Only the Dungeon Master can change the sheet or bring them back." : ""}
        </p>
      ) : null}

      <PowerStrip c={c} rules={rules} />

      <Tabs defaultValue="core">
        <TabsList className="no-scrollbar sticky top-[3.25rem] z-30 -mx-3 h-auto w-[calc(100%_+_1.5rem)] justify-start gap-1 overflow-x-auto rounded-none border-b border-border bg-background/95 px-3 backdrop-blur-md *:px-3.5 *:py-2 sm:static sm:mx-0 sm:w-full sm:flex-wrap sm:rounded-lg sm:border-0 sm:bg-muted sm:px-1 sm:backdrop-blur-none sm:*:px-3 sm:*:py-1 *:data-[state=active]:text-gold">
          <TabsTrigger value="core">Core</TabsTrigger>
          <TabsTrigger value="biography">Biography</TabsTrigger>
          <TabsTrigger value="health">Health</TabsTrigger>
          <TabsTrigger value="techniques">{rules.words.tab}</TabsTrigger>
          <TabsTrigger value="weapons">Weapons &amp; armor</TabsTrigger>
          <TabsTrigger value="training">Training</TabsTrigger>
          <TabsTrigger value="fighting">Fighting</TabsTrigger>
          <TabsTrigger value="inventory">Inventory</TabsTrigger>
          <TabsTrigger value="bonds">Bonds</TabsTrigger>
          <TabsTrigger value="dice">Dice</TabsTrigger>
        </TabsList>
        <TabsContent value="core">
          <CoreTab {...props} userId={userId} />
        </TabsContent>
        <TabsContent value="biography">
          <BiographyTab {...props} />
        </TabsContent>
        <TabsContent value="health">
          <HealthTab {...props} userId={userId} />
        </TabsContent>
        <TabsContent value="techniques">
          <TechniquesTab {...props} userId={userId} />
        </TabsContent>
        <TabsContent value="weapons">
          <WeaponsTab {...props} userId={userId} />
        </TabsContent>
        <TabsContent value="training">
          <TrainingTab {...props} />
        </TabsContent>
        <TabsContent value="fighting">
          <FightingTab c={c} canEdit={canEdit} canEditCore={canEditCore && canEdit} rules={rules} save={save} />
        </TabsContent>
        <TabsContent value="inventory">
          <InventoryTab {...props} />
        </TabsContent>
        <TabsContent value="bonds">
          <BondsTab {...props} />
        </TabsContent>
        <TabsContent value="dice">
          <Panel title="Dice" hanzi="骰">
            <DiceRoller
              userId={userId}
              campaignId={c.campaign_id}
              roller={c.name}
              checks={rules.stats}
              proficiency={rules.power.proficiency}
              load={encumbrance(carriedWeight(c.inventory), rules.system ? 10 : c.strength, Number(c.body_weight), rules.usualWeight)}
              characterId={c.owner_id === userId ? c.id : undefined}
              trained={proficiencyLevels(rules.stats, c.proficiencies)}
              critFrom={rewards.combat.critFrom}
              onCritical={canEdit && c.owner_id === userId ? critSkill : undefined}
            />
          </Panel>
        </TabsContent>
      </Tabs>
    </div>
  );
}
