import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { EmptyNote, Panel, RouteError, RouteNotFound } from "@/components/murim/bits";
import { GroupTraining } from "@/components/murim/group-training";
import { AtlasPanel, CombatPanel, MissionsPanel, PartyList } from "@/components/murim/campaign-panels";
import { CharacterSheet } from "@/components/murim/character-sheet";
import { DiceRoller } from "@/components/murim/dice-roller";
import { MapPanel } from "@/components/murim/map-panel";
import { NpcPanel } from "@/components/murim/npc-panel";
import { ActivityPanel, StoryPanel } from "@/components/murim/story-panel";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useGameTheme } from "@/hooks/use-game-theme";
import { useSystems } from "@/hooks/use-systems";
import { campaignGameChoices, currenciesFor, gameOf, treasureLabel } from "@/lib/games";
import { useCampaignRealtime, useDmPopups } from "@/hooks/use-realtime";
import { useUser } from "@/hooks/use-user";
import { supabase } from "@/integrations/supabase/client";
import { campaignCharactersQuery, campaignQuery, membersQuery, updateCharacter, type Character } from "@/lib/data";
import { ITEM_KINDS, clamp, type ItemKind } from "@/lib/game";
import { gainUnit } from "@/lib/leveling";
import { toRewards } from "@/lib/rewards";
import { RewardsEditor } from "@/components/murim/rewards-editor";

export const Route = createFileRoute("/_authenticated/dm/$id")({
  head: () => ({
    meta: [
      { title: "Dungeon Master dashboard — DND Plus" },
      { name: "description", content: "Dungeon Master dashboard." },
      { property: "og:title", content: "Dungeon Master dashboard — DND Plus" },
      { property: "og:description", content: "Dungeon Master dashboard." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  loader: ({ context, params }) => context.queryClient.ensureQueryData(campaignQuery(params.id)),
  component: DmDashboard,
  errorComponent: RouteError,
  notFoundComponent: () => <RouteNotFound what="Campaign" />,
});

function Rewards({ campaignId, party, theme }: { campaignId: string; party: Character[]; theme: string }) {
  const queryClient = useQueryClient();
  const money = currenciesFor(theme);

  const grant = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const n = (key: string) => clamp(Number(f.get(key)), 0, 1_000_000_000);
    const target = String(f.get("target"));
    const itemName = String(f.get("item") ?? "").trim();
    const kind = ITEM_KINDS.find((k) => k === f.get("kind")) ?? ("item" satisfies ItemKind);
    const targets = target === "all" ? party : party.filter((c) => c.id === target);
    if (targets.length === 0) return;
    try {
      await Promise.all(
        targets.map((c) =>
          updateCharacter(c.id, {
            ...Object.fromEntries(money.map(([key]) => [key, c[key] + n(key)])),
            ...(itemName
              ? { inventory: [...c.inventory, { id: crypto.randomUUID(), name: itemName, kind, qty: 1, equipped: false, description: "Granted by the Dungeon Master", weight: Math.min(2000, Math.max(0, Number(f.get("weight")) || 0)) }] }
              : {}),
          }),
        ),
      );
      toast.success(`Reward granted to ${targets.map((c) => c.name).join(", ")}`);
      form.reset();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The reward could not be granted");
    }
    await queryClient.invalidateQueries({ queryKey: ["campaign-characters", campaignId] });
  };

  if (party.length === 0) return <EmptyNote>Rewards can be granted once a character enters the campaign.</EmptyNote>;
  return (
    <form onSubmit={grant} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <label className="text-xs uppercase tracking-wider text-muted-foreground sm:col-span-2 lg:col-span-3">
        Recipient
        <select name="target" className="field mt-1" defaultValue="all">
          <option value="all">The whole party</option>
          {party.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      {money.map(([key, label]) => (
        <label key={key} className="text-xs uppercase tracking-wider text-muted-foreground">
          {label}
          <input name={key} type="number" min={0} defaultValue={0} className="field mt-1 tabular-nums" />
        </label>
      ))}
      <label className="text-xs uppercase tracking-wider text-muted-foreground sm:col-span-2">
        Item (optional)
        <input name="item" placeholder="Name of the item" className="field mt-1" />
      </label>
      <label className="text-xs uppercase tracking-wider text-muted-foreground">
        Item kind
        <select name="kind" className="field mt-1">
          <option value="item">Item</option>
          <option value="equipment">Equipment</option>
          <option value="treasure">{treasureLabel(theme)}</option>
          <option value="weapon">Weapon</option>
          <option value="armor">Armor</option>
          <option value="tool">Tool</option>
        </select>
      </label>
      <label className="text-xs uppercase tracking-wider text-muted-foreground">
        Item weight (lb)
        <input name="weight" type="number" min={0} step="0.1" defaultValue={0} className="field mt-1 tabular-nums" />
      </label>
      <Button type="submit" className="sm:col-span-2 lg:col-span-3">
        Grant reward
      </Button>
    </form>
  );
}

function DmDashboard() {
  const { id } = Route.useParams();
  const user = useUser();
  const queryClient = useQueryClient();
  const { data: campaign } = useSuspenseQuery(campaignQuery(id));
  const characters = useQuery(campaignCharactersQuery(id));
  const members = useQuery(membersQuery(id));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  useCampaignRealtime(id);
  const systems = useSystems();
  const game = gameOf(campaign.system_id, systems);
  useGameTheme(game.theme);
  useDmPopups(id, campaign.dm_id === user.id ? user.id : "");

  if (campaign.dm_id !== user.id) {
    return (
      <div className="panel mx-auto mt-10 max-w-md p-6 text-center">
        <h1 className="text-lg text-gold">Dungeon Master only</h1>
        <p className="mt-2 text-sm text-muted-foreground">Only this campaign's Dungeon Master can open its dashboard.</p>
        <Button asChild className="mt-4">
          <Link to="/campaigns/$id" params={{ id }}>
            Back to the room
          </Link>
        </Button>
      </div>
    );
  }

  const party = characters.data ?? [];
  const selected = party.find((c) => c.id === selectedId) ?? party[0];

  const changeGame = async (value: string) => {
    const { error } = await supabase.from("campaigns").update({ system_id: value || null }).eq("id", id);
    if (error) toast.error(error.message);
    await queryClient.invalidateQueries({ queryKey: ["campaign", id] });
    await queryClient.invalidateQueries({ queryKey: ["campaigns"] });
  };

  const removeMember = async (userId: string) => {
    const { error } = await supabase.rpc("remove_campaign_member", { _campaign_id: id, _user_id: userId });
    if (error) toast.error(error.message);
    await queryClient.invalidateQueries({ queryKey: ["campaign", id] });
    await queryClient.invalidateQueries({ queryKey: ["campaign-characters", id] });
  };

  return (
    <div className="space-y-4">
      <Link to="/campaigns/$id" params={{ id }} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-gold">
        <ArrowLeft className="size-4" /> Player room
      </Link>
      <header className="panel grid gap-2 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:p-5">
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-[0.25em] text-gold">Dungeon Master dashboard</p>
          <h1 className="truncate text-2xl text-gilded sm:text-3xl">{campaign.name}</h1>
          {party.length === 0 ? (
            <label className="mt-2 grid max-w-xs gap-1 text-xs text-muted-foreground">
              Game (can be changed until the first character enters)
              <select aria-label="Campaign game" className="field text-sm text-foreground" value={game.value} onChange={(e) => void changeGame(e.target.value)}>
                {campaignGameChoices(systems, user.id).map((g) => (
                  <option key={g.value} value={g.value}>
                    {g.label}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <p className="mt-1 text-xs uppercase tracking-wider text-gold">{game.label} campaign</p>
          )}
        </div>
        <p className="text-sm text-muted-foreground">
          Invite code{" "}
          <span data-testid="invite-code" className="font-display text-lg tracking-widest text-gold">
            {campaign.invite_code}
          </span>
        </p>
      </header>

      <Tabs defaultValue="party">
        <TabsList className="h-auto w-full flex-wrap justify-start">
          <TabsTrigger value="party">Party</TabsTrigger>
          <TabsTrigger value="map">Map</TabsTrigger>
          <TabsTrigger value="npcs">NPCs</TabsTrigger>
          <TabsTrigger value="training">Training</TabsTrigger>
          <TabsTrigger value="story">Story</TabsTrigger>
          <TabsTrigger value="activity">Activity</TabsTrigger>
          <TabsTrigger value="rewards">Rewards</TabsTrigger>
          <TabsTrigger value="missions">Missions</TabsTrigger>
          <TabsTrigger value="atlas">Atlas</TabsTrigger>
          <TabsTrigger value="combat">Combat</TabsTrigger>
          <TabsTrigger value="dice">Dice</TabsTrigger>
          <TabsTrigger value="players">Players</TabsTrigger>
        </TabsList>

        <TabsContent value="party" className="space-y-4">
          <Panel title="Characters in this campaign" hanzi="眾">
            <PartyList characters={party} selectedId={selected?.id ?? null} onSelect={setSelectedId} />
          </Panel>
          {selected ? <CharacterSheet key={selected.id} character={selected} userId={user.id} canEdit canEditCore /> : null}
        </TabsContent>
        <TabsContent value="map">
          <MapPanel campaignId={id} characters={party} userId={user.id} isDm theme={game.theme} />
        </TabsContent>
        <TabsContent value="npcs">
          <NpcPanel campaignId={id} characters={party} system={systems?.find((x) => x.id === campaign.system_id) ?? null} />
        </TabsContent>
        <TabsContent value="training">
          <GroupTraining campaign={campaign} characters={party} theme={game.theme} />
        </TabsContent>
        <TabsContent value="story">
          <StoryPanel campaignId={id} isDm />
        </TabsContent>
        <TabsContent value="activity">
          <ActivityPanel campaignId={id} />
        </TabsContent>
        <TabsContent value="rewards">
          <Panel title="Grant rewards" hanzi="賞">
            <Rewards campaignId={id} party={party} theme={game.theme} />
          </Panel>
          <Panel title="Basic amounts" hanzi="定" className="mt-4">
            <p className="mb-3 text-sm text-muted-foreground">
              What each kind of fight, action and deed gives every character in this campaign. Nothing is fixed: change any of it, leave a fight empty to keep the usual amount, and give your own
              amount for a single fight when ending combat or from a character's Fighting tab.
            </p>
            <RewardsEditor
              key={JSON.stringify(campaign.rewards)}
              value={toRewards(campaign.rewards)}
              unit={gainUnit(game.theme)}
              theme={game.theme}
              onSave={async (next) => {
                const { error } = await supabase.from("campaigns").update({ rewards: next }).eq("id", id);
                if (error) toast.error("The amounts could not be saved.");
                else toast.success("Amounts saved.");
                await queryClient.invalidateQueries({ queryKey: ["campaign", id] });
              }}
            />
          </Panel>
        </TabsContent>
        <TabsContent value="missions">
          <MissionsPanel campaignId={id} isDm />
        </TabsContent>
        <TabsContent value="atlas">
          <AtlasPanel campaignId={id} isDm />
        </TabsContent>
        <TabsContent value="combat">
          <CombatPanel campaign={campaign} characters={party} isDm userId={user.id} />
        </TabsContent>
        <TabsContent value="dice">
          <Panel title="Dungeon Master dice" hanzi="骰">
            <label className="mb-3 flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                aria-label="Players can see my rolls"
                checked={campaign.dm_rolls_visible}
                onChange={async (e) => {
                  const { error } = await supabase.from("campaigns").update({ dm_rolls_visible: e.target.checked }).eq("id", id);
                  if (error) toast.error("That could not be saved.");
                  await queryClient.invalidateQueries({ queryKey: ["campaign", id] });
                }}
              />
              Players can see my rolls
            </label>
            <p className="mb-3 text-xs text-muted-foreground">
              While this is off, everything you roll in this campaign stays hidden from the players. Press Show on a single roll to reveal just that one.
            </p>
            <DiceRoller
              userId={user.id}
              campaignId={id}
              roller="Dungeon Master"
              onShowRoll={async (roll, hidden) => {
                const { error } = await supabase.from("dice_rolls").update({ hidden }).eq("id", roll.id);
                if (error) toast.error("That could not be saved.");
                await queryClient.invalidateQueries({ queryKey: ["campaign", id, "rolls"] });
              }}
            />
          </Panel>
        </TabsContent>
        <TabsContent value="players">
          <Panel title="Players" hanzi="客">
            {members.data?.length === 0 ? <EmptyNote>No players yet. Share the invite code above.</EmptyNote> : null}
            <ul className="space-y-2">
              {(members.data ?? []).map((m) => (
                <li key={m.user_id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-md border border-border bg-background/50 p-3">
                  <div className="min-w-0">
                    <p className="truncate">{m.display_name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {party.filter((c) => c.owner_id === m.user_id).map((c) => c.name).join(", ") || "No character entered"}
                    </p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => void removeMember(m.user_id)}>
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          </Panel>
        </TabsContent>
      </Tabs>
    </div>
  );
}
