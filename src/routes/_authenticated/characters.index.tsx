import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Minus, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { EmptyNote, Meter, RouteError, RouteNotFound } from "@/components/murim/bits";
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
import { rulesFor, useSystems } from "@/hooks/use-systems";
import { useUser } from "@/hooks/use-user";

export const Route = createFileRoute("/_authenticated/characters/")({
  head: () => ({
    meta: [
      { title: "My characters — Murim: King of Assassins" },
      { name: "description", content: "Your saved characters." },
      { property: "og:title", content: "My characters — Murim: King of Assassins" },
      { property: "og:description", content: "Your saved characters." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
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

function CreateCharacter() {
  const user = useUser();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [path, setPath] = useState<string>("shadow");
  const [scores, setScores] = useState(BASE);
  const [busy, setBusy] = useState(false);
  const [systemId, setSystemId] = useState("");
  const systems = useSystems() ?? [];
  const system = systems.find((s) => s.id === systemId);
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
    const name = String(f.get("name") ?? "").trim();
    if (!name) return;
    setBusy(true);
    const starter = pathInfo(path).starter;
    const { data, error } = await supabase
      .from("characters")
      .insert({
        owner_id: user.id,
        name,
        title: String(f.get("title") ?? "").trim(),
        ...(system
          ? {
              system_id: system.id,
              custom_stats: Object.fromEntries(system.stats.map((s) => [s.key, 10])),
            }
          : {
              martial_path: path,
              ...scores,
              techniques: [{ id: crypto.randomUUID(), ...starter }],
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
        <Button>
          <Plus /> New character
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Forge a new character</DialogTitle>
          <DialogDescription>
            Every character begins with {START_HP} HP and {START_KI} Ki as a {realmLabel(1, 1)}.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              Name
              <input name="name" required maxLength={60} className="field mt-1" />
            </label>
            <label className="text-sm">
              Title (optional)
              <input
                name="title"
                maxLength={80}
                placeholder="The Midnight Blade"
                className="field mt-1"
              />
            </label>
          </div>

          <label className="block text-sm">
            Rule set
            <select
              aria-label="Rule set"
              className="field mt-1"
              value={systemId}
              onChange={(e) => setSystemId(e.target.value)}
            >
              <option value="">Murim: King of Assassins</option>
              {systems.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>

          {system ? (
            <p className="rounded-md border border-border bg-background/50 p-3 text-sm text-muted-foreground">
              {system.description || "A custom rule set."} Stats start at 10:{" "}
              {system.stats.map((s) => s.label).join(", ")}.
            </p>
          ) : null}

          <fieldset className={system ? "hidden" : undefined}>
            <legend className="mb-2 text-sm">Martial path</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {MARTIAL_PATHS.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  aria-pressed={path === p.key}
                  onClick={() => setPath(p.key)}
                  className={`rounded-md border p-3 text-left transition-colors ${path === p.key ? "border-gold bg-accent/50" : "border-border bg-background/50 hover:bg-accent/30"}`}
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

          <fieldset className={system ? "hidden" : undefined}>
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

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <h1 className="truncate text-2xl text-gilded sm:text-3xl">My characters</h1>
        <CreateCharacter />
      </div>
      {characters.length === 0 ? (
        <EmptyNote>You have no characters yet. Forge your first assassin.</EmptyNote>
      ) : null}
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {characters.map((c) => {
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
                  </div>
                </div>
                <div className="mt-4 space-y-2">
                  <Meter value={c.hp} max={c.max_hp} tone="hp" label="HP" />
                  <Meter value={c.ki} max={c.max_ki} tone="ki" label="Ki" />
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
