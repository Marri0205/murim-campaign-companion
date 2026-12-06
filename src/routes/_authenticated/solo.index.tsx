import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Bot } from "lucide-react";

import { EmptyNote, RouteError, RouteNotFound } from "@/components/murim/bits";
import { SoloPassCard } from "@/components/murim/solo-pass";
import { Button } from "@/components/ui/button";
import { rulesFor, useSystems } from "@/hooks/use-systems";
import { useUser } from "@/hooks/use-user";
import { myCharactersQuery } from "@/lib/data";
import { SOLO_DAILY_TURNS } from "@/lib/solo";

export const Route = createFileRoute("/_authenticated/solo/")({
  head: () => ({
    meta: [
      { title: "Solo play — DND Plus" },
      { name: "description", content: "Play alone with an AI Dungeon Master." },
      { property: "og:title", content: "Solo play — DND Plus" },
      { property: "og:description", content: "Play alone with an AI Dungeon Master." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  validateSearch: (search: Record<string, unknown>): { checkout?: string } =>
    typeof search["checkout"] === "string" ? { checkout: search["checkout"] } : {},
  loader: ({ context }) => context.queryClient.ensureQueryData(myCharactersQuery(context.user.id)),
  component: SoloIndex,
  errorComponent: RouteError,
  notFoundComponent: () => <RouteNotFound what="Page" />,
});

function SoloIndex() {
  const user = useUser();
  const { data: characters } = useSuspenseQuery(myCharactersQuery(user.id));
  const systems = useSystems();
  const { checkout } = Route.useSearch();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl text-gilded sm:text-3xl">Solo play</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          No group tonight? An AI Dungeon Master runs an adventure just for you, in your character's own game. It describes the world, plays everyone
          you meet and asks for your rolls. Solo play needs a solo pass, which gives you {SOLO_DAILY_TURNS} turns a day.
        </p>
      </div>
      <SoloPassCard waitingForPayment={checkout === "pass"} />
      {characters.length === 0 ? (
        <EmptyNote>
          You need a character first.{" "}
          <Link to="/characters" className="text-gold underline">
            Create one
          </Link>
          .
        </EmptyNote>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {characters.map((c) => {
            const rules = rulesFor(c, systems);
            return (
              <li key={c.id} className="panel grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-4">
                <div className="min-w-0">
                  <h2 className="truncate font-display text-lg">{c.name}</h2>
                  <p className="truncate text-xs text-muted-foreground">
                    {c.race ? `${c.race} · ` : ""}
                    {rules.pathName}
                  </p>
                </div>
                <Button asChild size="sm">
                  <Link to="/solo/$id" params={{ id: c.id }}>
                    <Bot /> Play
                  </Link>
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
