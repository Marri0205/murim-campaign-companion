import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";

import { Panel, RouteError, RouteNotFound } from "@/components/murim/bits";
import { CharacterSheet } from "@/components/murim/character-sheet";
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
import { Button } from "@/components/ui/button";
import { useCharacterUpdate } from "@/hooks/use-character-update";
import { fitsCampaign, gameOf } from "@/lib/games";
import { useGameTheme } from "@/hooks/use-game-theme";
import { useSystems } from "@/hooks/use-systems";
import { useCharacterRealtime } from "@/hooks/use-realtime";
import { useUser } from "@/hooks/use-user";
import { supabase } from "@/integrations/supabase/client";
import { campaignsQuery, characterQuery } from "@/lib/data";

export const Route = createFileRoute("/_authenticated/characters/$id")({
  head: () => ({
    meta: [
      { title: "Character sheet — DND Plus" },
      { name: "description", content: "Character sheet." },
      { property: "og:title", content: "Character sheet — DND Plus" },
      { property: "og:description", content: "Character sheet." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  loader: ({ context, params }) => context.queryClient.ensureQueryData(characterQuery(params.id)),
  component: CharacterPage,
  errorComponent: RouteError,
  notFoundComponent: () => <RouteNotFound what="Character" />,
});

function CharacterPage() {
  const { id } = Route.useParams();
  const user = useUser();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: character } = useSuspenseQuery(characterQuery(id));
  const campaigns = useQuery(campaignsQuery());
  const save = useCharacterUpdate(character);
  useCharacterRealtime(id);
  const systems = useSystems();
  useGameTheme(gameOf(character.system_id, systems).theme);

  const isOwner = character.owner_id === user.id;
  const campaign = campaigns.data?.find((c) => c.id === character.campaign_id);
  const isDm = campaign?.dm_id === user.id;
  /** Only campaigns of this character's own game. */
  const joinable = (campaigns.data ?? []).filter((c) => fitsCampaign(character, c));
  const canEdit = isOwner || isDm;
  const canEditCore = isDm || (isOwner && !character.campaign_id);

  const remove = async () => {
    const { error } = await supabase.from("characters").delete().eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["characters", "mine"] });
    await navigate({ to: "/characters", replace: true });
  };

  // Wait for the games to load, so the sheet never shows under another game's rules.
  if (character.system_id && !systems) return <p className="p-6 text-sm text-muted-foreground">Loading…</p>;

  return (
    <div className="space-y-4">
      <Link to="/characters" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-gold">
        <ArrowLeft className="size-4" /> All characters
      </Link>

      <CharacterSheet character={character} userId={user.id} canEdit={canEdit} canEditCore={canEditCore} />

      {isOwner ? (
        <Panel title="Campaign" hanzi="盟">
          {character.campaign_id ? (
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
              <p className="min-w-0 text-sm">
                This character is in <span className="text-gold">{campaign?.name ?? "a campaign"}</span>. Leave the
                campaign from its room to withdraw.
              </p>
              <Button asChild variant="secondary">
                <Link to="/campaigns/$id" params={{ id: character.campaign_id }}>
                  Open room
                </Link>
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">
                Enter a campaign of this character's game that you have joined. From then on its Dungeon Master sets this character's statistics,
                rank, Prestige and money.
              </p>
              <div className="flex flex-wrap gap-2">
                {joinable.map((c) => (
                  <Button key={c.id} variant="outline" onClick={() => void save({ campaign_id: c.id })}>
                    Enter {c.name}
                  </Button>
                ))}
                {joinable.length === 0 ? (
                  <Button asChild variant="outline">
                    <Link to="/campaigns">Find a campaign</Link>
                  </Button>
                ) : null}
              </div>
            </div>
          )}
          <div className="mt-4 border-t border-border pt-4">
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="ghost" className="text-destructive">
                  Delete character
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete {character.name}?</AlertDialogTitle>
                  <AlertDialogDescription>This character and everything they carry will be gone for good.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Keep</AlertDialogCancel>
                  <AlertDialogAction onClick={() => void remove()}>Delete</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </Panel>
      ) : null}
    </div>
  );
}
