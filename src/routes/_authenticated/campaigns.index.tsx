import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import type { FormEvent } from "react";
import { toast } from "sonner";

import { EmptyNote, Panel, RouteError, RouteNotFound } from "@/components/murim/bits";
import { Button } from "@/components/ui/button";
import { useSystems } from "@/hooks/use-systems";
import { useUser } from "@/hooks/use-user";
import { supabase } from "@/integrations/supabase/client";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { campaignsQuery, deleteCampaign } from "@/lib/data";
import { campaignGameChoices, gameOf } from "@/lib/games";

export const Route = createFileRoute("/_authenticated/campaigns/")({
  head: () => ({
    meta: [
      { title: "Campaigns — DND Plus" },
      { name: "description", content: "Your campaign rooms." },
      { property: "og:title", content: "Campaigns — DND Plus" },
      { property: "og:description", content: "Your campaign rooms." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(campaignsQuery()),
  component: CampaignsPage,
  errorComponent: RouteError,
  notFoundComponent: () => <RouteNotFound what="Page" />,
});

function CampaignsPage() {
  const user = useUser();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: campaigns } = useSuspenseQuery(campaignsQuery());
  const systems = useSystems();
  const games = campaignGameChoices(systems, user.id);

  const join = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const code = String(new FormData(e.currentTarget).get("code") ?? "").trim();
    if (!code) return;
    const { data, error } = await supabase.rpc("join_campaign", { _code: code });
    if (error) {
      toast.error(error.message);
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["campaigns"] });
    await navigate({ to: "/campaigns/$id", params: { id: data } });
  };

  const remove = async (id: string, name: string) => {
    try {
      await deleteCampaign(id);
      toast.success(`${name} was deleted`, { description: "Everyone in it has been told." });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The campaign could not be deleted");
    }
    await Promise.all([queryClient.invalidateQueries({ queryKey: ["campaigns"] }), queryClient.invalidateQueries({ queryKey: ["characters"] })]);
  };

  const create = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const name = String(f.get("name") ?? "").trim();
    if (!name) return;
    const { data, error } = await supabase
      .from("campaigns")
      .insert({ dm_id: user.id, name, description: String(f.get("description") ?? "").trim(), system_id: String(f.get("game") ?? "") || null })
      .select("id")
      .single();
    if (error) {
      toast.error(error.message);
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["campaigns"] });
    await navigate({ to: "/dm/$id", params: { id: data.id } });
  };

  return (
    <div className="space-y-5">
      <h1 className="text-2xl text-gilded sm:text-3xl">Campaigns</h1>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Join with an invite code" hanzi="入">
          <form onSubmit={join} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <input name="code" required aria-label="Invite code" placeholder="Invite code" className="field uppercase tracking-widest" />
            <Button type="submit">Join</Button>
          </form>
        </Panel>
        <Panel title="Start a campaign as Dungeon Master" hanzi="主">
          <form onSubmit={create} className="grid gap-2 sm:grid-cols-2">
            <label className="grid gap-1 text-xs uppercase tracking-wider text-muted-foreground sm:col-span-2">
              Game
              <select name="game" aria-label="Game" defaultValue="" className="field text-sm normal-case tracking-normal text-foreground">
                {games.map((g) => (
                  <option key={g.value} value={g.value}>
                    {g.label}
                  </option>
                ))}
              </select>
            </label>
            <input name="name" required maxLength={80} aria-label="Campaign name" placeholder="Campaign name" className="field" />
            <input name="description" maxLength={200} aria-label="Campaign description" placeholder="Short description" className="field" />
            <p className="text-xs text-muted-foreground sm:col-span-2">
              Only characters made for the game you pick can enter this campaign.
            </p>
            <Button type="submit" variant="secondary" className="sm:col-span-2 sm:justify-self-start">
              Create
            </Button>
          </form>
        </Panel>
      </div>

      {campaigns.length === 0 ? <EmptyNote>You are not part of any campaign yet.</EmptyNote> : null}
      <ul className="grid gap-4 sm:grid-cols-2">
        {campaigns.map((c) => {
          const isDm = c.dm_id === user.id;
          return (
            <li key={c.id} className="panel p-4">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                <div className="min-w-0">
                  <h2 className="truncate text-lg">{c.name}</h2>
                  <p className="text-xs uppercase tracking-wider text-gold">{gameOf(c.system_id, systems).label}</p>
                  {c.description ? <p className="text-sm text-muted-foreground">{c.description}</p> : null}
                </div>
                <span className={`shrink-0 rounded-sm px-2 py-0.5 text-xs ${isDm ? "bg-gold text-background" : "bg-secondary text-secondary-foreground"}`}>
                  {isDm ? "Dungeon Master" : "Player"}
                </span>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button asChild>
                  <Link to="/campaigns/$id" params={{ id: c.id }}>
                    Enter room
                  </Link>
                </Button>
                {isDm ? (
                  <Button asChild variant="outline">
                    <Link to="/dm/$id" params={{ id: c.id }}>
                      Dungeon Master dashboard
                    </Link>
                  </Button>
                ) : null}
                {isDm ? (
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="ghost" className="text-crimson hover:text-crimson">
                        Delete campaign
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Delete {c.name}?</AlertDialogTitle>
                        <AlertDialogDescription>
                          Its map, story, missions, characters met and rolls are removed for good. Everyone in the campaign gets a notice, and their characters are released and kept.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Keep</AlertDialogCancel>
                        <AlertDialogAction onClick={() => void remove(c.id, c.name)}>Delete campaign</AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
