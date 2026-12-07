import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Skull, Trash2, Upload } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { EditableText, EmptyNote, Panel } from "@/components/murim/bits";
import { Button } from "@/components/ui/button";
import type { SheetRules } from "@/hooks/use-systems";
import type { Character, CharacterPatch } from "@/lib/data";
import { portraitUrl, removePortrait, savePortrait } from "@/lib/portrait.functions";
import { toGrowth } from "@/lib/growth";
import { useRoller } from "@/components/murim/dice-roller";
import { EFFECT_KINDS, MAX_LIST, deathSave, deathSaveState, toBio, toCondition, type Bio, type Condition, type EffectKind } from "@/lib/profile";
import { raceTraits } from "@/lib/race-traits";
import { cn } from "@/lib/utils";

type Save = (patch: CharacterPatch) => Promise<void>;
type Props = { c: Character; save: Save; canEdit: boolean; canEditCore: boolean; rules: SheetRules };
const newId = () => crypto.randomUUID();
const LABEL = "block text-xs uppercase tracking-wider text-muted-foreground";

/** The character's picture, or the game's badge until one is uploaded. */
export function Portrait({ c, fallback, className }: { c: Character; fallback: string; className?: string }) {
  const link = useServerFn(portraitUrl);
  // The link is made by the site for people who may see this character, and lasts an hour.
  const url = useQuery({
    queryKey: ["portrait", c.id, c.portrait_path],
    enabled: c.portrait_path !== "",
    staleTime: 50 * 60 * 1000,
    queryFn: async () => (await link({ data: { characterId: c.id } })).url,
  }).data;
  return url && c.portrait_path ? (
    <img src={url} alt={`Portrait of ${c.name}`} width={256} height={256} className={cn("shrink-0 rounded-md border border-gold/40 object-cover", className)} />
  ) : (
    <div aria-hidden="true" className={cn("flex shrink-0 items-center justify-center rounded-md border border-gold/40 bg-primary font-hanzi text-primary-foreground shadow-(--shadow-ember)", className)}>
      {fallback}
    </div>
  );
}

/** Shrinks a chosen picture to a small JPEG in the browser and returns it as base64, so uploads stay light. */
async function shrink(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.85));
  if (!blob) throw new Error("That picture could not be read");
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let raw = "";
  for (let i = 0; i < bytes.length; i += 0x8000) raw += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(raw);
}

/** Portrait with upload and remove; only the character's owner keeps the file, so only they can change it. */
function PortraitEditor({ c, rules, userId, canEdit }: Pick<Props, "c" | "rules" | "canEdit"> & { userId: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const queryClient = useQueryClient();
  const upload = useServerFn(savePortrait);
  const remove = useServerFn(removePortrait);
  const mine = canEdit && c.owner_id === userId;
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["character", c.id] }),
      queryClient.invalidateQueries({ queryKey: ["campaign-characters"] }),
      queryClient.invalidateQueries({ queryKey: ["notices"] }),
      queryClient.invalidateQueries({ queryKey: ["my-ban"] }),
    ]);
  const pick = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const res = await upload({ data: { characterId: c.id, image: await shrink(file) } });
      if (res.ok) toast.success("Portrait saved");
      else toast.error(res.error, { duration: res.flagged ? 15_000 : 6_000 });
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error && error.message ? "Could not save that picture. Try again." : "Could not save that picture");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  const clear = async () => {
    setBusy(true);
    try {
      await remove({ data: { characterId: c.id } });
      await refresh();
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3">
      <Portrait c={c} fallback={rules.badge} className="size-24 text-5xl" />
      <div className="min-w-0 space-y-2">
        <p className={LABEL}>Portrait</p>
        {mine ? (
          <div className="flex flex-wrap gap-2">
            <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" aria-label="Portrait picture" onChange={(e) => void pick(e.currentTarget.files?.[0])} />
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => input.current?.click()}>
              <Upload className="size-4" /> {busy ? "Saving…" : c.portrait_path ? "Change picture" : "Upload picture"}
            </Button>
            {c.portrait_path ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => void clear()}
              >
                Remove
              </Button>
            ) : null}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">{c.portrait_path ? "Chosen by the player." : "No picture yet."}</p>
        )}
        {mine ? <p className="text-xs text-muted-foreground">Every picture is checked before it is shown. Inappropriate pictures are refused and lead to a ban.</p> : null}
      </div>
    </div>
  );
}

/** A list of short names (titles, achievements) with add and remove. */
function NameList({ label, items, placeholder, canEdit, onChange }: { label: string; items: string[]; placeholder: string; canEdit: boolean; onChange: (next: string[]) => void }) {
  const add = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const field = e.currentTarget.elements.namedItem("name") as HTMLInputElement;
    const name = field.value.trim().slice(0, 80);
    if (!name || items.length >= MAX_LIST) return;
    onChange([...items, name]);
    field.value = "";
  };
  return (
    <div>
      <p className={LABEL}>{label}</p>
      {items.length === 0 ? <p className="mt-1 text-sm text-muted-foreground">None yet.</p> : null}
      <ul aria-label={label} className="mt-1 flex flex-wrap gap-1.5">
        {items.map((name, i) => (
          <li key={`${name}-${i}`} className="flex items-center gap-1 rounded-sm border border-gold/40 bg-background/50 py-0.5 pl-2 pr-1 text-sm">
            <span className="min-w-0 break-words">{name}</span>
            {canEdit ? (
              <button type="button" aria-label={`Remove ${name}`} className="rounded-sm p-1 text-muted-foreground hover:text-crimson" onClick={() => onChange(items.filter((_, j) => j !== i))}>
                <Trash2 className="size-3.5" />
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      {canEdit ? (
        <form onSubmit={add} className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
          <input name="name" maxLength={80} aria-label={`New ${label.toLowerCase()}`} placeholder={placeholder} className="field" />
          <Button type="submit" size="sm" variant="outline">Add</Button>
        </form>
      ) : null}
    </div>
  );
}

/** Core tab: picture, age, birthday, gender, titles earned and achievements. */
export function PersonalPanel({ c, save, canEdit, rules, userId }: Props & { userId: string }) {
  const bio = toBio(c.bio);
  const write = (next: Partial<Bio>) => void save({ bio: { ...bio, ...next } });
  const traits = raceTraits(rules.system ? (rules.system.is_builtin ? rules.system.theme : "custom") : "murim", c.race);
  const small: [keyof Pick<Bio, "age" | "birthday" | "gender">, string, string][] = [
    ["age", "Age", "e.g. 19"],
    ["birthday", "Birthday", "e.g. 3rd day of spring"],
    ["gender", "Gender", ""],
  ];
  return (
    <Panel title="Portrait and details" hanzi="貌">
      <div className="space-y-4">
        <PortraitEditor c={c} rules={rules} userId={userId} canEdit={canEdit} />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {small.map(([key, label, placeholder]) => (
            <label key={key} className={LABEL}>
              {label}
              <EditableText label={label} value={bio[key]} disabled={!canEdit} onCommit={(v) => write({ [key]: v.slice(0, 40) })} className="mt-1" placeholder={placeholder} />
            </label>
          ))}
        </div>
        <div>
          <p className={LABEL}>Racial traits{c.race ? ` · ${c.race}` : ""}</p>
          {traits.length === 0 ? (
            <p className="mt-1 text-sm text-muted-foreground">{c.race ? "No traits are listed for this race; your Dungeon Master decides what it can do." : "Choose a race to see its traits."}</p>
          ) : (
            <ul aria-label="Racial traits" className="mt-1 list-disc space-y-0.5 pl-5 text-sm">
              {traits.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          )}
        </div>
        <NameList label="Titles earned" items={bio.titles} placeholder="A name earned in play" canEdit={canEdit} onChange={(titles) => write({ titles })} />
        <NameList label="Achievements" items={bio.achievements} placeholder="Something worth remembering" canEdit={canEdit} onChange={(achievements) => write({ achievements })} />
      </div>
    </Panel>
  );
}

function LongText({ label, value, placeholder, disabled, onCommit }: { label: string; value: string; placeholder: string; disabled: boolean; onCommit: (v: string) => void }) {
  return (
    <Panel title={label}>
      <textarea
        key={value}
        aria-label={label}
        defaultValue={value}
        disabled={disabled}
        rows={5}
        maxLength={2000}
        placeholder={placeholder}
        className="field h-auto py-2"
        onBlur={(e) => {
          if (e.currentTarget.value !== value) onCommit(e.currentTarget.value);
        }}
      />
    </Panel>
  );
}

/** Biography tab: backstory, personality, ideals, flaws and motivations. */
export function BiographyTab({ c, save, canEdit }: Props) {
  const bio = toBio(c.bio);
  const g = toGrowth(c.growth);
  const write = (next: Partial<Bio>) => void save({ bio: { ...bio, ...next } });
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="lg:col-span-2">
        <LongText label="Backstory" value={c.backstory} disabled={!canEdit} placeholder="Where this character comes from." onCommit={(backstory) => void save({ backstory })} />
      </div>
      <LongText label="Personality" value={bio.personality} disabled={!canEdit} placeholder="How they speak, act and treat others." onCommit={(personality) => write({ personality })} />
      <LongText label="Ideals" value={g.ideals} disabled={!canEdit} placeholder="What they have come to believe in. Written as they live." onCommit={(ideals) => void save({ growth: { ...g, ideals: ideals.slice(0, 2000) } })} />
      <LongText label="Flaws" value={bio.flaws} disabled={!canEdit} placeholder="Weaknesses, fears and bad habits." onCommit={(flaws) => write({ flaws })} />
      <LongText label="Motivations" value={bio.motivations} disabled={!canEdit} placeholder="What drives them forward." onCommit={(motivations) => write({ motivations })} />
    </div>
  );
}

const KIND_TONE: Record<EffectKind, string> = { buff: "border-ki/60 text-ki", debuff: "border-crimson/60 text-crimson", status: "border-gold/50 text-gold" };

/** Health tab: death, permanent injuries and scars, and the effects on the character right now. */
export function HealthTab({ c, save, canEdit, canEditCore, rules, userId }: Props & { userId: string }) {
  const cond = toCondition(c.condition);
  const roll = useRoller({ userId, campaignId: c.campaign_id, roller: c.name });
  const state = deathSaveState(cond.saves);
  const dying = c.hp <= 0 && !cond.dead;
  const rollSave = async () => {
    const r = await roll({ count: 1, sides: 20, modifier: 0 }, "Death save");
    const d20 = r.rolls[0] ?? r.total;
    const next = deathSave(cond.saves, d20);
    if (next.outcome === "back-up") {
      void save({ condition: { ...cond, saves: next.saves }, hp: 1 });
      toast.success(`Natural 20: ${c.name} is back up with 1 ${rules.hpLabel}.`);
      return;
    }
    void save({ condition: { ...cond, saves: next.saves } });
    const said = { success: "a success", failure: "a failure", "two-failures": "a natural 1: two failures" }[next.outcome];
    const end = deathSaveState(next.saves);
    toast[next.outcome === "success" ? "success" : "error"](`Death save ${d20}: ${said}.`, {
      description: end === "stable" ? "Three successes: stable." : end === "failed" ? "Three failures: the Dungeon Master decides their fate." : undefined,
    });
  };
  const write = (next: Partial<Condition>) => void save({ condition: { ...cond, ...next } });
  const addInjury = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const name = String(form.get("name") ?? "").trim().slice(0, 80);
    if (!name || cond.injuries.length >= MAX_LIST) return;
    write({ injuries: [...cond.injuries, { id: newId(), name, note: String(form.get("note") ?? "").trim().slice(0, 300) }] });
    e.currentTarget.reset();
  };
  const addEffect = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const name = String(form.get("name") ?? "").trim().slice(0, 80);
    const kind = EFFECT_KINDS.find((k) => k.key === form.get("kind"))?.key ?? "status";
    if (!name || cond.effects.length >= MAX_LIST) return;
    write({ effects: [...cond.effects, { id: newId(), name, kind, note: String(form.get("note") ?? "").trim().slice(0, 300) }] });
    e.currentTarget.reset();
  };
  const who = c.campaign_id ? "Only the Dungeon Master decides whether a character has died." : "";
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Life and death" className="lg:col-span-2">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <div className="min-w-0">
            <p data-testid="life-state" className={cn("font-display text-xl", cond.dead ? "text-crimson" : "text-gold")}>
              {cond.dead ? "Dead" : "Alive"}
            </p>
            <p className="text-sm text-muted-foreground">
              {cond.dead ? cond.death_note || "No cause recorded." : `${rules.hpLabel} ${c.hp} / ${c.max_hp}`}
              {!canEditCore && who ? ` ${who}` : ""}
            </p>
          </div>
          {canEditCore ? (
            cond.dead ? (
              <Button type="button" variant="outline" onClick={() => write({ dead: false, death_note: "" })}>
                Bring back to life
              </Button>
            ) : (
              <Button type="button" variant="destructive" onClick={() => void save({ condition: { ...cond, dead: true }, hp: 0 })}>
                <Skull className="size-4" /> Mark as dead
              </Button>
            )
          ) : null}
        </div>
        {dying || cond.saves.successes + cond.saves.failures > 0 ? (
          <div className="mt-4 border-t border-border pt-3">
            <p className={LABEL}>Death saves</p>
            <div className="mt-1 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
              <p data-testid="death-saves" className="text-sm tabular-nums">
                Successes <span className="text-ki">{cond.saves.successes} / 3</span> · Failures <span className="text-crimson">{cond.saves.failures} / 3</span>
                <span className="block text-xs text-muted-foreground">
                  {state === "stable"
                    ? "Stable: unconscious but no longer dying."
                    : state === "failed"
                      ? "Three failures: the Dungeon Master decides their fate."
                      : dying
                        ? "At 0 health, roll a d20 each turn: 10 or more is a success, a 1 is two failures, a 20 gets them back up."
                        : "No longer at 0 health."}
                </span>
              </p>
              {canEdit ? (
                <div className="flex flex-wrap justify-end gap-2">
                  {dying && state === "rolling" ? (
                    <Button type="button" onClick={() => void rollSave()}>Roll death save</Button>
                  ) : null}
                  <Button type="button" variant="ghost" onClick={() => write({ saves: { successes: 0, failures: 0 } })}>Clear</Button>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
        {canEditCore && cond.dead ? (
          <label className={cn(LABEL, "mt-3")}>
            How they died
            <EditableText label="How they died" value={cond.death_note} onCommit={(v) => write({ death_note: v.slice(0, 300) })} className="mt-1" placeholder="e.g. Fell defending the sect gate" />
          </label>
        ) : null}
      </Panel>

      <Panel title="Injuries and scars">
        {cond.injuries.length === 0 ? <EmptyNote>No permanent injuries or scars.</EmptyNote> : null}
        <ul aria-label="Injuries and scars" className="space-y-2">
          {cond.injuries.map((x) => (
            <li key={x.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-md border border-border bg-background/50 p-2.5">
              <div className="min-w-0">
                <p className="break-words text-sm font-medium">{x.name}</p>
                {x.note ? <p className="break-words text-xs text-muted-foreground">{x.note}</p> : null}
              </div>
              {canEdit ? (
                <Button type="button" size="icon" variant="ghost" aria-label={`Remove ${x.name}`} onClick={() => write({ injuries: cond.injuries.filter((i) => i.id !== x.id) })}>
                  <Trash2 className="size-4" />
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
        {canEdit ? (
          <form onSubmit={addInjury} className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
            <input name="name" required maxLength={80} aria-label="Injury or scar" placeholder="e.g. Lost left eye" className="field" />
            <input name="note" maxLength={300} aria-label="Injury note" placeholder="What it changes (optional)" className="field" />
            <Button type="submit" variant="outline">Add</Button>
          </form>
        ) : null}
      </Panel>

      <Panel title="Status effects, buffs and debuffs">
        {cond.effects.length === 0 ? <EmptyNote>Nothing is affecting this character.</EmptyNote> : null}
        <ul aria-label="Effects" className="space-y-2">
          {cond.effects.map((x) => (
            <li key={x.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-md border border-border bg-background/50 p-2.5">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  <span className="break-words">{x.name}</span>
                  <span className={cn("rounded-sm border px-1.5 py-0.5 text-[0.65rem] uppercase tracking-wider", KIND_TONE[x.kind])}>
                    {EFFECT_KINDS.find((k) => k.key === x.kind)?.label}
                  </span>
                </p>
                {x.note ? <p className="break-words text-xs text-muted-foreground">{x.note}</p> : null}
              </div>
              {canEdit ? (
                <Button type="button" size="icon" variant="ghost" aria-label={`Remove ${x.name}`} onClick={() => write({ effects: cond.effects.filter((i) => i.id !== x.id) })}>
                  <Trash2 className="size-4" />
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
        {canEdit ? (
          <form onSubmit={addEffect} className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_9rem]">
            <input name="name" required maxLength={80} aria-label="Effect" placeholder="e.g. Poisoned" className="field" />
            <select name="kind" aria-label="Kind of effect" defaultValue="status" className="field">
              {EFFECT_KINDS.map((k) => (
                <option key={k.key} value={k.key}>{k.label}</option>
              ))}
            </select>
            <input name="note" maxLength={300} aria-label="Effect note" placeholder="What it does and for how long (optional)" className="field" />
            <Button type="submit" variant="outline">Add</Button>
          </form>
        ) : null}
      </Panel>
    </div>
  );
}
