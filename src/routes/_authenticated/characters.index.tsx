import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Dices, Minus, Plus, SlidersHorizontal } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { EmptyNote, Meter, RouteError, RouteNotFound } from "@/components/murim/bits";
import { progressLine } from "@/components/murim/fight-panels";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { myCharactersQuery } from "@/lib/data";
import { randomName } from "@/lib/names";
import {
  ATTRIBUTES,
  MARTIAL_PATHS,
  POINT_BUY_BUDGET,
  START_HP,
  START_KI,
  abilityMod,
  formatMod,
  pathInfo,
  pointBuyTotal,
  realmLabel,
  type AttributeKey,
} from "@/lib/game";
import {
  DEFAULT_HEIGHT,
  findRace,
  raceIsOpen,
  racesFor,
  randomBuild,
  randomPath,
  randomPointBuy,
  randomStat,
  typicalBuild,
} from "@/lib/races";
import { useGameTheme } from "@/hooks/use-game-theme";
import { rulesFor, useSystems } from "@/hooks/use-systems";
import { GAMES } from "@/lib/games";
import { useUser } from "@/hooks/use-user";

export const Route = createFileRoute("/_authenticated/characters/")({
  head: () => ({
    meta: [
      { title: "My characters — DND Plus" },
      { name: "description", content: "Your saved characters." },
      { property: "og:title", content: "My characters — DND Plus" },
      { property: "og:description", content: "Your saved characters." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  validateSearch: (search: Record<string, unknown>): { game?: string } =>
    typeof search["game"] === "string" ? { game: search["game"] } : {},
  loader: ({ context }) => context.queryClient.ensureQueryData(myCharactersQuery(context.user.id)),
  component: CharactersPage,
  errorComponent: RouteError,
  notFoundComponent: () => <RouteNotFound what="Page" />,
});

const BASE: Record<AttributeKey, number> = {
  strength: 8,
  dexterity: 8,
  constitution: 8,
  intelligence: 8,
  wisdom: 8,
  charisma: 8,
};

function CreateCharacter({ defaultSystemId }: { defaultSystemId: string }) {
  const user = useUser();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [paths, setPaths] = useState<string[]>(["shadow"]);
  const togglePath = (key: string) => setPaths((now) => (now.includes(key) ? (now.length > 1 ? now.filter((k) => k !== key) : now) : [...now, key]));
  const [scores, setScores] = useState(BASE);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [systemId, setSystemId] = useState(defaultSystemId);
  const systems = useSystems() ?? [];
  const system = systems.find((s) => s.id === systemId);
  const theme = system ? system.theme : "murim";
  const races = racesFor(theme);
  const [mode, setMode] = useState<"random" | "custom">("custom");
  const [race, setRace] = useState("");
  const [height, setHeight] = useState(DEFAULT_HEIGHT);
  const [weight, setWeight] = useState(150);
  const pickRace = (name: string) => {
    setRace(name);
    const known = findRace(theme, name);
    if (known) {
      const build = typicalBuild(known);
      setHeight(build.height);
      setWeight(build.weight);
    }
  };
  const spent = pointBuyTotal(Object.values(scores));
  const left = POINT_BUY_BUDGET - spent;

  const bump = (key: AttributeKey, delta: number) => {
    const next = { ...scores, [key]: scores[key] + delta };
    if (next[key] < 8 || next[key] > 15 || pointBuyTotal(Object.values(next)) > POINT_BUY_BUDGET)
      return;
    setScores(next);
  };

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (!name.trim()) return;
    setBusy(true);
    const random = mode === "random";
    const build = random ? randomBuild(theme) : { race: race.trim().slice(0, 60), height, weight };
    const chosen = random ? [randomPath()] : paths;
    const chosenPath = chosen[0] ?? "shadow";
    const { data, error } = await supabase
      .from("characters")
      .insert({
        owner_id: user.id,
        name: name.trim(),
        title: String(f.get("title") ?? "").trim(),
        race: build.race,
        height: Math.min(100_000, Math.max(1, build.height)),
        body_weight: Math.min(100_000, Math.max(1, build.weight)),
        ...(system
          ? {
              system_id: system.id,
              custom_stats: Object.fromEntries(system.stats.map((s) => [s.key, random ? randomStat() : 10])),
            }
          : {
              martial_path: chosenPath,
              classes: chosen,
              ...(random ? randomPointBuy() : scores),
              techniques: chosen.map((k) => ({ id: crypto.randomUUID(), ...pathInfo(k).starter })),
            }),
      })
      .select("id")
      .single();
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["characters", "mine"] });
    setOpen(false);
    await navigate({ to: "/characters/$id", params: { id: data.id } });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="w-full sm:w-auto">
          <Plus /> New character
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Forge a new character</DialogTitle>
          <DialogDescription>
            Every character begins with {START_HP} {system?.hp_label ?? "HP"} and {START_KI} {system?.energy_label ?? "Ki"}{system ? "." : ` as a ${realmLabel(1, 1)}.`}{theme === "onepiece" ? " Haki and a Devil Fruit are gained during play." : ""}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="text-sm">
              <label htmlFor="new-character-name">Name</label>
              <div className="mt-1 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                <input id="new-character-name" name="name" required maxLength={60} className="field" value={name} onChange={(e) => setName(e.target.value)} />
                <Button type="button" variant="outline" title={system && !system.is_builtin ? "Suggest a name" : `Suggest a ${system?.name ?? "Murim"} name`} onClick={() => setName(randomName(theme))}>
                  <Dices /> Generate
                </Button>
              </div>
            </div>
            <label className="text-sm">
              Title (optional)
              <input
                name="title"
                maxLength={80}
                placeholder={system ? "Earned in play" : "Nameless Warrior until you earn one"}
                className="field mt-1"
              />
            </label>
          </div>

          <label className="block text-sm">
            Game
            <select
              aria-label="Game"
              className="field mt-1"
              value={systemId}
              onChange={(e) => {
                setSystemId(e.target.value);
                setRace("");
              }}
            >
              <option value="">Murim: King of Assassins</option>
              {systems.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>

          <fieldset>
            <legend className="mb-2 text-sm">How do you want to make this character?</legend>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ["random", "Random", "We roll the race, height, weight and stats for you.", Dices],
                  ["custom", "Customise your own", "You choose the race, height, weight and stats.", SlidersHorizontal],
                ] as const
              ).map(([key, label, hint, Icon]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={mode === key}
                  onClick={() => setMode(key)}
                  className={`rounded-md border p-3 text-left transition-colors ${mode === key ? "border-gold bg-accent/50" : "border-border bg-background/50 hover:bg-accent/30"}`}
                >
                  <Icon aria-hidden="true" className="size-5 text-gold" />
                  <span className="mt-1 block font-display text-sm">{label}</span>
                  <span className="block text-xs text-muted-foreground">{hint}</span>
                </button>
              ))}
            </div>
          </fieldset>

          {mode === "random" ? (
            <p data-testid="random-note" className="rounded-md border border-border bg-background/50 p-3 text-sm text-muted-foreground">
              {races.length > 0
                ? `Your race is rolled from: ${races.map((x) => x.name).join(", ")}.`
                : "This game has no race list, so only height, weight and stats are rolled."}{" "}
              You can still change everything on the character sheet afterwards.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <label className="col-span-2 text-sm">
                Race
                {raceIsOpen(theme) ? (
                  <input
                    aria-label="Race"
                    list="race-options"
                    value={race}
                    maxLength={60}
                    placeholder={races.length > 0 ? "Pick one or type your own" : "Type your own"}
                    onChange={(e) => pickRace(e.target.value)}
                    className="field mt-1"
                  />
                ) : (
                  <select aria-label="Race" value={race} onChange={(e) => pickRace(e.target.value)} className="field mt-1">
                    <option value="">Choose a race</option>
                    {races.map((x) => (
                      <option key={x.name} value={x.name}>
                        {x.name}
                      </option>
                    ))}
                  </select>
                )}
                <datalist id="race-options">
                  {races.map((x) => (
                    <option key={x.name} value={x.name} />
                  ))}
                </datalist>
              </label>
              <div className="text-sm">
                Height
                <div className="mt-1 grid grid-cols-2 gap-1">
                  <input
                    aria-label="Height, feet"
                    type="number"
                    min={0}
                    max={8000}
                    value={Math.floor(height / 12)}
                    onChange={(e) => setHeight(Math.max(0, Math.round(Number(e.target.value) || 0)) * 12 + (height % 12))}
                    className="field tabular-nums"
                  />
                  <input
                    aria-label="Height, inches"
                    type="number"
                    min={0}
                    max={11}
                    value={height % 12}
                    onChange={(e) => setHeight(Math.floor(height / 12) * 12 + Math.min(11, Math.max(0, Math.round(Number(e.target.value) || 0))))}
                    className="field tabular-nums"
                  />
                </div>
                <span className="text-xs text-muted-foreground">ft / in</span>
              </div>
              <label className="text-sm">
                Weight (lb)
                <input
                  aria-label="Weight in pounds"
                  type="number"
                  min={1}
                  max={100000}
                  value={weight}
                  onChange={(e) => setWeight(Math.max(1, Math.round(Number(e.target.value) || 1)))}
                  className="field mt-1 tabular-nums"
                />
              </label>
            </div>
          )}

          {system && mode === "custom" ? (
            <p className="rounded-md border border-border bg-background/50 p-3 text-sm text-muted-foreground">
              {system.description || "A custom game."} Stats start at 10:{" "}
              {system.stats.map((s) => s.label).join(", ")}.
            </p>
          ) : null}

          <fieldset className={system || mode === "random" ? "hidden" : undefined}>
            <legend className="mb-2 text-sm">Classes (pick one or more)</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {MARTIAL_PATHS.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  aria-pressed={paths.includes(p.key)}
                  onClick={() => togglePath(p.key)}
                  className={`rounded-md border p-3 text-left transition-colors ${paths.includes(p.key) ? "border-gold bg-accent/50" : "border-border bg-background/50 hover:bg-accent/30"}`}
                >
                  <span aria-hidden="true" className="font-hanzi text-2xl text-crimson">
                    {p.hanzi}
                  </span>
                  <span className="block font-display text-sm">{p.name}</span>
                  <span className="block text-xs text-muted-foreground">{p.description}</span>
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className={system || mode === "random" ? "hidden" : undefined}>
            <legend className="mb-2 flex w-full items-center justify-between text-sm">
              <span>Attributes</span>
              <span className="tabular-nums text-gold" data-testid="points-left">
                {left} points left
              </span>
            </legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {ATTRIBUTES.map((a) => (
                <div key={a.key} className="rounded-md border border-border bg-background/50 p-2">
                  <p className="text-xs uppercase tracking-wider text-muted-foreground">
                    {a.label}
                  </p>
                  <div className="mt-1 flex items-center justify-between gap-1">
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      aria-label={`Lower ${a.label}`}
                      onClick={() => bump(a.key, -1)}
                    >
                      <Minus />
                    </Button>
                    <span className="font-display text-lg tabular-nums">
                      {scores[a.key]}{" "}
                      <span className="text-sm text-gold">
                        ({formatMod(abilityMod(scores[a.key]))})
                      </span>
                    </span>
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      aria-label={`Raise ${a.label}`}
                      onClick={() => bump(a.key, 1)}
                    >
                      <Plus />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </fieldset>

          <Button type="submit" className="w-full" disabled={busy}>
            Create character
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CharactersPage() {
  const user = useUser();
  const { data: characters } = useSuspenseQuery(myCharactersQuery(user.id));
  const systems = useSystems();
  const { game } = Route.useSearch();

  const all = systems ?? [];
  const custom = all.filter((s) => !s.is_builtin);
  const murim = { theme: "murim", label: "Murim", tagline: GAMES[0].tagline, systemId: "" };
  const tabs = [
    murim,
    ...GAMES.slice(1).flatMap((g) => {
      const s = all.find((x) => x.is_builtin && x.theme === g.theme);
      return s ? [{ theme: g.theme as string, label: g.label as string, tagline: g.tagline as string, systemId: s.id }] : [];
    }),
    ...(custom[0] ? [{ theme: "custom", label: "Custom", tagline: "Games made by you and your tables.", systemId: custom[0].id }] : []),
  ];
  const active = tabs.find((t) => t.theme === game) ?? murim;
  useGameTheme(active.theme);
  const shown = characters.filter((c) =>
    active.theme === "murim"
      ? !c.system_id
      : active.theme === "custom"
        ? custom.some((s) => s.id === c.system_id)
        : c.system_id === active.systemId,
  );

  return (
    <div className="space-y-5">
      <nav aria-label="Games" className="no-scrollbar -mx-3 flex snap-x gap-1 overflow-x-auto border-b border-border px-3 pb-px sm:mx-0 sm:px-0">
        {tabs.map((t) => (
          <Link
            key={t.theme}
            to="/characters"
            search={{ game: t.theme }}
            {...(t.theme === active.theme ? { "aria-current": "page" as const } : {})}
            className={`shrink-0 snap-start rounded-t-md border-b-2 px-3 py-2.5 font-display text-sm transition-colors ${t.theme === active.theme ? "border-gold bg-accent/50 text-gold" : "border-transparent text-muted-foreground hover:text-foreground"}`}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <div className="min-w-0">
          <h1 className="text-2xl text-gilded sm:truncate sm:text-3xl">{active.label} characters</h1>
          <p className="mt-1 text-sm text-muted-foreground">{active.tagline}</p>
        </div>
        <CreateCharacter key={active.theme} defaultSystemId={active.systemId} />
      </div>
      {shown.length === 0 ? <EmptyNote>You have no {active.label} characters yet. Forge your first one.</EmptyNote> : null}
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((c) => {
          // Wait for the games to load, so a character never shows under another game's rules.
          if (c.system_id && !systems) return null;
          const rules = rulesFor(c, systems);
          return (
            <li key={c.id}>
              <Link
                to="/characters/$id"
                params={{ id: c.id }}
                className="panel block p-4 transition-colors hover:border-gold/60"
              >
                <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="flex size-12 shrink-0 items-center justify-center rounded-md bg-primary font-hanzi text-3xl text-primary-foreground"
                  >
                    {rules.badge}
                  </span>
                  <div className="min-w-0">
                    <h2 className="truncate text-lg">{c.name}</h2>
                    <p className="truncate text-xs text-muted-foreground">
                      {rules.pathName} · {rules.rank}
                    </p>
                    <p className="truncate text-xs tabular-nums text-gold" data-testid="card-progress">
                      {progressLine(c, rules)}
                    </p>
                  </div>
                </div>
                <div className="mt-4 space-y-2">
                  <Meter value={c.hp} max={c.max_hp} tone="hp" label={rules.hpLabel} />
                  <Meter value={c.ki} max={c.max_ki} tone="ki" label={rules.energyLabel} />
                  <p className="flex justify-between text-xs tabular-nums text-muted-foreground">
                    <span>
                      {rules.hpLabel} {c.hp.toLocaleString()}/{c.max_hp.toLocaleString()}
                    </span>
                    <span>
                      {rules.energyLabel} {c.ki.toLocaleString()}/{c.max_ki.toLocaleString()}
                    </span>
                  </p>
                </div>
                <p className="mt-2 text-xs text-gold">
                  {c.campaign_id ? "In a campaign" : "Wandering alone"}
                </p>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
