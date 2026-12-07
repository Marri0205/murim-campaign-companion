import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Dices, Send } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { RouteError, RouteNotFound } from "@/components/murim/bits";
import { SoloPassCard, useSoloAccess } from "@/components/murim/solo-pass";
import { Button } from "@/components/ui/button";
import { useGameTheme } from "@/hooks/use-game-theme";
import { rulesFor, useSystems } from "@/hooks/use-systems";
import { useUser } from "@/hooks/use-user";
import { supabase } from "@/integrations/supabase/client";
import { characterQuery, soloQuery } from "@/lib/data";
import { getPaddleEnvironment } from "@/lib/paddle";
import { soloTurn } from "@/lib/solo.functions";
import type { SoloMessage } from "@/lib/solo";

export const Route = createFileRoute("/_authenticated/solo/$id")({
  head: () => ({
    meta: [
      { title: "Solo adventure — DND Plus" },
      { name: "description", content: "Your adventure with the AI Dungeon Master." },
      { property: "og:title", content: "Solo adventure — DND Plus" },
      { property: "og:description", content: "Your adventure with the AI Dungeon Master." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  loader: async ({ context, params }) => {
    await Promise.all([context.queryClient.ensureQueryData(characterQuery(params.id)), context.queryClient.ensureQueryData(soloQuery(params.id))]);
  },
  component: SoloAdventure,
  errorComponent: RouteError,
  notFoundComponent: () => <RouteNotFound what="Character" />,
});

function SoloAdventure() {
  const { id } = Route.useParams();
  const user = useUser();
  const queryClient = useQueryClient();
  const { data: character } = useSuspenseQuery(characterQuery(id));
  const { data: saved } = useSuspenseQuery(soloQuery(id));
  const systems = useSystems();
  const rules = rulesFor(character, systems);
  useGameTheme(rules.system ? (rules.system.is_builtin ? rules.system.theme : "custom") : "murim");
  const turn = useServerFn(soloTurn);
  const access = useSoloAccess();
  const locked = !access.loading && !access.allowed;
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [proficient, setProficient] = useState(false);
  const [turnsLeft, setTurnsLeft] = useState<number | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const isOwner = character.owner_id === user.id;

  const messages: SoloMessage[] = pending ? [...saved, { role: "player", text: pending }] : saved;
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages.length, busy]);

  const send = async (payload: { text?: string; stat?: string }, shown: string | null) => {
    if (busy) return;
    setBusy(true);
    setPending(shown);
    try {
      const result = await turn({ data: { characterId: id, text: payload.text ?? "", proficient, environment: getPaddleEnvironment(), ...(payload.stat ? { stat: payload.stat } : {}) } });
      if (!result.ok) {
        toast.error(result.error);
        if (result.needsPass) await queryClient.invalidateQueries({ queryKey: ["solo-pass"] });
        if (payload.text) setText(payload.text);
        return;
      }
      queryClient.setQueryData(soloQuery(id).queryKey, result.messages);
      setTurnsLeft(result.turnsLeft);
    } catch {
      toast.error("The AI Dungeon Master could not be reached. Try again.");
      if (payload.text) setText(payload.text);
    } finally {
      setPending(null);
      setBusy(false);
    }
  };

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const said = text.trim();
    if (!said) return;
    setText("");
    void send({ text: said }, said);
  };

  const startOver = async () => {
    if (!window.confirm("Start a new adventure? This one will be erased.")) return;
    const { error } = await supabase.from("solo_adventures").delete().eq("character_id", id);
    if (error) toast.error(error.message);
    await queryClient.invalidateQueries({ queryKey: ["solo", id] });
  };

  if (!isOwner) return <RouteNotFound what="Character" />;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-3">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <div className="min-w-0">
          <Link to="/solo" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-3" /> Solo play
          </Link>
          <h1 className="truncate text-xl text-gilded sm:text-2xl">{character.name}'s adventure</h1>
          <p className="truncate text-xs text-muted-foreground">
            {rules.pathName} · {rules.hpLabel} {character.hp}/{character.max_hp} · {rules.energyLabel} {character.ki}/{character.max_ki}
            {turnsLeft === null ? "" : ` · ${turnsLeft} turns left today`}
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button asChild size="sm" variant="outline">
            <Link to="/characters/$id" params={{ id }}>
              Sheet
            </Link>
          </Button>
          {saved.length > 0 ? (
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => void startOver()}>
              Start over
            </Button>
          ) : null}
        </div>
      </div>

      <div className={`panel space-y-3 p-3 sm:p-4 ${locked && messages.length === 0 ? "hidden" : "min-h-[40vh]"}`} role="log" aria-label="Adventure" aria-live="polite">
        {messages.length === 0 && !busy && !locked ? (
          <div className="py-10 text-center">
            <p className="mx-auto max-w-sm text-sm text-muted-foreground">
              The AI Dungeon Master will set the scene for {character.name}. Say what you do in your own words, and roll when it asks.
            </p>
            <Button className="mt-4" onClick={() => void send({}, null)}>
              Begin the adventure
            </Button>
          </div>
        ) : null}
        {messages.map((m, i) => (
          <div key={i} className={m.role === "player" ? "flex justify-end" : "flex justify-start"}>
            <p
              data-role={m.role}
              className={`max-w-[88%] whitespace-pre-wrap rounded-lg px-3 py-2 text-sm leading-relaxed ${m.role === "player" ? "bg-primary text-primary-foreground" : "border border-border bg-background/60"}`}
            >
              {m.text}
            </p>
          </div>
        ))}
        {busy ? <p className="text-sm italic text-muted-foreground">The Dungeon Master is thinking…</p> : null}
        <div ref={end} />
      </div>

      {locked ? (
        <SoloPassCard />
      ) : saved.length > 0 || busy ? (
        <div className="sticky bottom-16 space-y-2 rounded-lg border border-border bg-background/95 p-3 backdrop-blur-md sm:bottom-2">
          <div className="flex items-center gap-2 overflow-x-auto pb-1" role="group" aria-label="Roll a check">
            <Dices aria-hidden="true" className="size-4 shrink-0 text-gold" />
            {rules.stats.map((s) => (
              <Button key={s.key} size="sm" variant="outline" className="shrink-0" disabled={busy} onClick={() => void send({ stat: s.key }, `Rolling ${s.label}…`)}>
                {s.label}
              </Button>
            ))}
            <label className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
              <input type="checkbox" checked={proficient} onChange={(e) => setProficient(e.target.checked)} /> Proficient
            </label>
          </div>
          <form onSubmit={submit} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <input
              aria-label="What do you do?"
              placeholder="What do you do?"
              className="field"
              maxLength={1000}
              value={text}
              disabled={busy}
              onChange={(e) => setText(e.target.value)}
            />
            <Button type="submit" disabled={busy || text.trim() === ""} aria-label="Send">
              <Send />
            </Button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
