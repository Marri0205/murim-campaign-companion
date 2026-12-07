import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";

import { EmptyNote, Panel, RouteError, RouteNotFound } from "@/components/murim/bits";
import { AtlasPanel, CombatPanel, MissionsPanel, PartyList } from "@/components/murim/campaign-panels";
import { RollFeed } from "@/components/murim/dice-roller";
import { MapPanel } from "@/components/murim/map-panel";
import { StoryPanel } from "@/components/murim/story-panel";
import { Button } from "@/components/ui/button";
import { useGameTheme } from "@/hooks/use-game-theme";
import { useCampaignRealtime } from "@/hooks/use-realtime";
import { useSystems } from "@/hooks/use-systems";
import { useUser } from "@/hooks/use-user";
import { supabase } from "@/integrations/supabase/client";
import { campaignCharactersQuery, campaignQuery, myCharactersQuery, rollsQuery, updateCharacter } from "@/lib/data";
import { fitsCampaign, gameOf } from "@/lib/games";

export const Route = createFileRoute("/_authenticated/campaigns/$id")({
  head: () => ({
    meta: [
      { title: "Campaign room — DND Plus" },
      { name: "description", content: "Campaign room." },
      { property: "og:title", content: "Campaign room — DND Plus" },
      { property: "og:description", content: "Campaign room." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  loader: ({ context, params }) => context.queryClient.ensureQueryData(campaignQuery(params.id)),
  component: CampaignRoom,
  errorComponent: RouteError,
  notFoundComponent: () => <RouteNotFound what="Campaign" />,
});

function CampaignRoom() {
  const { id } = Route.useParams();
  const user = useUser();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: campaign } = useSuspenseQuery(campaignQuery(id));
  const characters = useQuery(campaignCharactersQuery(id));
  const mine = useQuery(myCharactersQuery(user.id));
  const rolls = useQuery(rollsQuery({ campaignId: id }));
  useCampaignRealtime(id);
  const game = gameOf(campaign.system_id, useSystems());
  useGameTheme(game.theme);

  const isDm = campaign.dm_id === user.id;
  const party = characters.data ?? [];
  const myHere = party.filter((c) => c.owner_id === user.id);
  const myFree = (mine.data ?? []).filter((c) => !c.campaign_id && fitsCampaign(c, campaign));

  const enter = async (characterId: string) => {
    try {
      await updateCharacter(characterId, { campaign_id: id });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not enter the campaign");
    }
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["campaign-characters", id] }),
      queryClient.invalidateQueries({ queryKey: ["characters", "mine"] }),
      queryClient.invalidateQueries({ queryKey: ["character", characterId] }),
    ]);
  };

  const leave = async () => {
    const { error } = await supabase.rpc("remove_campaign_member", { _campaign_id: id, _user_id: user.id });
    if (error) {
      toast.error(error.message);
      return;
    }
    await queryClient.invalidateQueries();
    await navigate({ to: "/campaigns", replace: true });
  };

  return (
    <div className="space-y-4">
      <header className="panel grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:p-5">
        <div className="min-w-0">
          <h1 className="truncate text-2xl text-gilded sm:text-3xl">{campaign.name}</h1>
          <p className="text-xs uppercase tracking-wider text-gold">{game.label} campaign</p>
          {campaign.description ? <p className="text-sm text-muted-foreground">{campaign.description}</p> : null}
          <p className="mt-1 text-xs text-muted-foreground">
            Invite code <span className="font-display tracking-widest text-gold">{campaign.invite_code}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {isDm ? (
            <Button asChild>
              <Link to="/dm/$id" params={{ id }}>
                Dungeon Master dashboard
              </Link>
            </Button>
          ) : (
            <Button variant="outline" onClick={() => void leave()}>
              Leave campaign
            </Button>
          )}
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="The party" hanzi="眾">
          <PartyList characters={party} />
          {myHere.length > 0 ? (
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4">
              <span className="text-xs uppercase tracking-wider text-muted-foreground">Open my sheet</span>
              {myHere.map((c) => (
                <Button key={c.id} asChild size="sm" variant="secondary">
                  <Link to="/characters/$id" params={{ id: c.id }}>
                    {c.name}
                  </Link>
                </Button>
              ))}
            </div>
          ) : null}
          {myFree.length > 0 ? (
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4">
              <span className="text-xs uppercase tracking-wider text-muted-foreground">Enter with</span>
              {myFree.map((c) => (
                <Button key={c.id} size="sm" variant="outline" onClick={() => void enter(c.id)}>
                  {c.name}
                </Button>
              ))}
              <p className="w-full text-xs text-muted-foreground">
                What a character gains in one campaign stays there. A character that grew in another campaign enters this one with the stats, abilities and belongings it had before its first
                campaign, and gets its growth back when it returns to the campaign it grew in.
              </p>
            </div>
          ) : null}
          {myHere.length === 0 && myFree.length === 0 && !isDm ? (
            <div className="mt-4">
              <EmptyNote>
                This is a {game.label} campaign, and you have no free {game.label} character to bring. Characters made for other games cannot enter.{" "}
                <Link to="/characters" className="text-gold underline">
                  Forge one
                </Link>
                .
              </EmptyNote>
            </div>
          ) : null}
        </Panel>
        <CombatPanel campaign={campaign} characters={party} isDm={false} userId={user.id} />
        <StoryPanel campaignId={id} isDm={false} />
        <MapPanel campaignId={id} characters={party} userId={user.id} isDm={false} theme={game.theme} />
        <MissionsPanel campaignId={id} isDm={false} />
        <AtlasPanel campaignId={id} isDm={false} />
        <Panel title="Roll log" hanzi="骰" className="lg:col-span-2">
          <RollFeed rolls={rolls.data ?? []} />
        </Panel>
      </div>
    </div>
  );
}
