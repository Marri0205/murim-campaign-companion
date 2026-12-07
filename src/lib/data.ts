// Browser-side data access. Every read and write goes through the signed-in user's
// session, so the database's access rules decide what is allowed.
import { getPaddleEnvironment } from "@/lib/paddle";
import { SOLO_PASS_PRICE, soloPassActive, toSoloMessages } from "@/lib/solo";
import { queryOptions } from "@tanstack/react-query";
import { notFound } from "@tanstack/react-router";

import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import type { Bond, FactionRep, Item, Shadow, Technique } from "@/lib/game";
import type { Growth } from "@/lib/growth";
import type { Bio, Condition } from "@/lib/profile";
import type { HiddenThing } from "@/lib/world";

type CharacterRow = Tables<"characters">;
export type Character = Omit<
  CharacterRow,
  "techniques" | "shadows" | "inventory" | "relationships" | "factions" | "custom_stats" | "growth" | "bio" | "condition"
> & {
  /** Read them through `toBio()` and `toCondition()`: an untouched character has empty records. */
  bio: Bio | Record<string, never>;
  condition: Condition | Record<string, never>;
  /** Read it through `toGrowth()`: an untouched character has an empty record. */
  growth: Growth | Record<string, never>;
  custom_stats: Record<string, number>;
  techniques: Technique[];
  shadows: Shadow[];
  inventory: Item[];
  relationships: Bond[];
  factions: FactionRep[];
};
export type CharacterPatch = Partial<Omit<Character, "id" | "owner_id" | "created_at" | "updated_at">>;
export type Campaign = Tables<"campaigns">;
export type Mission = Tables<"missions">;
export type Location = Tables<"locations">;
export type Combatant = Tables<"combatants">;
export type DiceRoll = Tables<"dice_rolls">;
export type CampaignMap = Tables<"campaign_maps">;
export type MapToken = Tables<"map_tokens">;
export type Npc = Omit<Tables<"npcs">, "items"> & { items: Item[] };
export type MapSecret = Tables<"map_secrets">;
export type Discovery = Tables<"secret_discoveries">;
export type SavedMap = Omit<Tables<"saved_maps">, "secrets"> & { secrets: HiddenThing[] };
export type Activity = Tables<"campaign_activity">;
export type StoryEntry = Tables<"story_entries">;
export type GameSystem = Omit<Tables<"game_systems">, "stats" | "tiers"> & {
  stats: { key: string; label: string }[];
  tiers: string[];
};
export type Member = { user_id: string; display_name: string };

const asCharacter = (row: CharacterRow) => row as unknown as Character;

function fail(error: { message: string } | null): asserts error is null {
  if (error) throw new Error(error.message);
}

export const myCharactersQuery = (userId: string) =>
  queryOptions({
    queryKey: ["characters", "mine", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("characters")
        .select("*")
        .eq("owner_id", userId)
        .order("created_at", { ascending: true });
      fail(error);
      return (data ?? []).map(asCharacter);
    },
  });

export const characterQuery = (id: string) =>
  queryOptions({
    queryKey: ["character", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("characters").select("*").eq("id", id).maybeSingle();
      if (error || !data) throw notFound();
      return asCharacter(data);
    },
  });

/** The saved conversation with the AI Dungeon Master for one character. */
export const soloQuery = (characterId: string) =>
  queryOptions({
    queryKey: ["solo", characterId],
    queryFn: async () => {
      const { data, error } = await supabase.from("solo_adventures").select("messages").eq("character_id", characterId).maybeSingle();
      fail(error);
      return toSoloMessages(data?.messages);
    },
  });

/** The signed-in player's solo pass: the newest one that still lets them play, else the newest of any kind. */
export const soloPassQuery = (userId: string) =>
  queryOptions({
    queryKey: ["solo-pass", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("subscriptions")
        .select("status, current_period_end, cancel_at_period_end")
        .eq("user_id", userId)
        .eq("price_id", SOLO_PASS_PRICE)
        .eq("environment", getPaddleEnvironment())
        .order("created_at", { ascending: false })
        .limit(10);
      fail(error);
      const rows = data ?? [];
      const pass = rows.find((r) => soloPassActive(r)) ?? rows[0] ?? null;
      return pass ? { ...pass, active: soloPassActive(pass) } : null;
    },
  });

export const campaignsQuery = () =>
  queryOptions({
    queryKey: ["campaigns"],
    queryFn: async () => {
      const { data, error } = await supabase.from("campaigns").select("*").order("created_at");
      fail(error);
      return data ?? [];
    },
  });

export const campaignQuery = (id: string) =>
  queryOptions({
    queryKey: ["campaign", id, "info"],
    queryFn: async () => {
      const { data, error } = await supabase.from("campaigns").select("*").eq("id", id).maybeSingle();
      if (error || !data) throw notFound();
      return data;
    },
  });

export const campaignCharactersQuery = (campaignId: string) =>
  queryOptions({
    queryKey: ["campaign-characters", campaignId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("characters")
        .select("*")
        .eq("campaign_id", campaignId)
        .order("name");
      fail(error);
      return (data ?? []).map(asCharacter);
    },
  });

export const membersQuery = (campaignId: string) =>
  queryOptions({
    queryKey: ["campaign", campaignId, "members"],
    queryFn: async (): Promise<Member[]> => {
      const { data, error } = await supabase
        .from("campaign_members")
        .select("user_id")
        .eq("campaign_id", campaignId);
      fail(error);
      const ids = (data ?? []).map((m) => m.user_id);
      if (ids.length === 0) return [];
      const profiles = await supabase.from("profiles").select("id, display_name").in("id", ids);
      fail(profiles.error);
      return (profiles.data ?? []).map((p) => ({ user_id: p.id, display_name: p.display_name }));
    },
  });

export const missionsQuery = (campaignId: string) =>
  queryOptions({
    queryKey: ["campaign", campaignId, "missions"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("missions")
        .select("*")
        .eq("campaign_id", campaignId)
        .order("created_at", { ascending: false });
      fail(error);
      return data ?? [];
    },
  });

export const locationsQuery = (campaignId: string) =>
  queryOptions({
    queryKey: ["campaign", campaignId, "locations"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("locations")
        .select("*")
        .eq("campaign_id", campaignId)
        .order("region")
        .order("name");
      fail(error);
      return data ?? [];
    },
  });

export const combatantsQuery = (campaignId: string) =>
  queryOptions({
    queryKey: ["campaign", campaignId, "combatants"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("combatants")
        .select("*")
        .eq("campaign_id", campaignId)
        .order("initiative", { ascending: false })
        .order("created_at");
      fail(error);
      return data ?? [];
    },
  });

export const rollsQuery = (scope: { campaignId: string } | { userId: string }) =>
  queryOptions({
    queryKey: "campaignId" in scope ? ["campaign", scope.campaignId, "rolls"] : ["rolls", scope.userId],
    queryFn: async () => {
      const base = supabase.from("dice_rolls").select("*");
      const filtered =
        "campaignId" in scope
          ? base.eq("campaign_id", scope.campaignId)
          : base.eq("user_id", scope.userId).is("campaign_id", null);
      const { data, error } = await filtered.order("created_at", { ascending: false }).limit(25);
      fail(error);
      return data ?? [];
    },
  });

export const mapQuery = (campaignId: string) =>
  queryOptions({
    queryKey: ["campaign", campaignId, "map"],
    queryFn: async () => {
      const { data, error } = await supabase.from("campaign_maps").select("*").eq("campaign_id", campaignId).maybeSingle();
      fail(error);
      return data;
    },
  });

export const tokensQuery = (campaignId: string) =>
  queryOptions({
    queryKey: ["campaign", campaignId, "tokens"],
    queryFn: async () => {
      const { data, error } = await supabase.from("map_tokens").select("*").eq("campaign_id", campaignId).order("created_at");
      fail(error);
      return data ?? [];
    },
  });

export type NpcFate = Tables<"npc_fates">;

/** Every NPC killed or knocked out in the campaign, newest first. */
export const npcFatesQuery = (campaignId: string) =>
  queryOptions({
    queryKey: ["campaign", campaignId, "npc-fates"],
    queryFn: async () => {
      const { data, error } = await supabase.from("npc_fates").select("*").eq("campaign_id", campaignId).order("created_at", { ascending: false }).limit(100);
      fail(error);
      return data ?? [];
    },
  });

export const npcsQuery = (campaignId: string) =>
  queryOptions({
    queryKey: ["campaign", campaignId, "npcs"],
    queryFn: async () => {
      const { data, error } = await supabase.from("npcs").select("*").eq("campaign_id", campaignId).order("created_at");
      fail(error);
      return (data ?? []) as unknown as Npc[];
    },
  });

/** Hidden things on the map. Only the Dungeon Master can read them. */
export const secretsQuery = (campaignId: string) =>
  queryOptions({
    queryKey: ["campaign", campaignId, "secrets"],
    queryFn: async () => {
      const { data, error } = await supabase.from("map_secrets").select("*").eq("campaign_id", campaignId).order("created_at");
      fail(error);
      return data ?? [];
    },
  });

/** What characters have found: all of them for the Dungeon Master, a player's own otherwise. */
export const discoveriesQuery = (campaignId: string) =>
  queryOptions({
    queryKey: ["campaign", campaignId, "discoveries"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("secret_discoveries")
        .select("*")
        .eq("campaign_id", campaignId)
        .order("created_at", { ascending: false });
      fail(error);
      return data ?? [];
    },
  });

export const savedMapsQuery = (campaignId: string) =>
  queryOptions({
    queryKey: ["campaign", campaignId, "saved-maps"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("saved_maps")
        .select("*")
        .eq("campaign_id", campaignId)
        .order("created_at", { ascending: false });
      fail(error);
      return (data ?? []) as unknown as SavedMap[];
    },
  });

export const activityQuery = (campaignId: string) =>
  queryOptions({
    queryKey: ["campaign", campaignId, "activity"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("campaign_activity")
        .select("*")
        .eq("campaign_id", campaignId)
        .order("created_at", { ascending: false })
        .limit(60);
      fail(error);
      return data ?? [];
    },
  });

/** Story chapters: every one for the Dungeon Master, only revealed ones for players. */
export const storyQuery = (campaignId: string) =>
  queryOptions({
    queryKey: ["campaign", campaignId, "story"],
    queryFn: async () => {
      const { data, error } = await supabase.from("story_entries").select("*").eq("campaign_id", campaignId).order("created_at");
      fail(error);
      return data ?? [];
    },
  });

export const systemsQuery = () =>
  queryOptions({
    queryKey: ["systems"],
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("game_systems").select("*").order("name");
      fail(error);
      return (data ?? []) as unknown as GameSystem[];
    },
  });

export const isAdminQuery = (userId: string) =>
  queryOptions({
    queryKey: ["is-admin", userId],
    queryFn: async () => {
      const { data, error } = await supabase.from("user_roles").select("role").eq("user_id", userId).eq("role", "admin");
      fail(error);
      return (data ?? []).length > 0;
    },
  });

/** The signed-in person's own roles ("admin", "owner"). */
export const myRolesQuery = (userId: string) =>
  queryOptions({
    queryKey: ["my-roles", userId],
    queryFn: async () => {
      const { data, error } = await supabase.from("user_roles").select("role").eq("user_id", userId);
      fail(error);
      return (data ?? []).map((r) => r.role as string);
    },
  });

/** Whether the owner has let this person play solo for free. */
export const soloGrantQuery = (userId: string) =>
  queryOptions({
    queryKey: ["solo-grant", userId],
    queryFn: async () => {
      const { data, error } = await supabase.from("solo_grants").select("user_id").eq("user_id", userId);
      fail(error);
      return (data ?? []).length > 0;
    },
  });

/** Owner only (the database returns nothing to anyone else): everyone with free solo play. */
export const soloGrantsQuery = () =>
  queryOptions({
    queryKey: ["solo-grants"],
    queryFn: async () => {
      const { data, error } = await supabase.from("solo_grants").select("user_id, source");
      fail(error);
      return data ?? [];
    },
  });

export type Contact = {
  user_id: string;
  display_name: string;
  relation: "friend" | "incoming" | "outgoing" | "none";
  friendship_id: string | null;
  online: boolean;
  is_owner: boolean;
  is_creator: boolean;
  can_message: boolean;
  unread: number;
  last_at: string | null;
};

/** Friends, requests, creators, the owner (for admins) and anyone already in a conversation. */
export const contactsQuery = () =>
  queryOptions({
    queryKey: ["contacts"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("my_contacts");
      fail(error);
      return (data ?? []) as Contact[];
    },
  });

export type Message = Tables<"messages">;
export const threadQuery = (me: string, other: string) =>
  queryOptions({
    queryKey: ["thread", other],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("messages")
        .select("*")
        .or(`and(sender_id.eq.${me},recipient_id.eq.${other}),and(sender_id.eq.${other},recipient_id.eq.${me})`)
        .order("created_at", { ascending: false })
        .limit(200);
      fail(error);
      return (data ?? []).reverse();
    },
  });

/** The signed-in person's own privacy settings and friend code. */
export const socialSettingsQuery = (userId: string) =>
  queryOptions({
    queryKey: ["social-settings", userId],
    queryFn: async () => {
      await supabase.rpc("touch_presence");
      const { data, error } = await supabase.from("social_settings").select("friend_code, show_online, ghost_mode").eq("user_id", userId).maybeSingle();
      fail(error);
      return data;
    },
  });

export async function updateCharacter(id: string, patch: CharacterPatch) {
  const { error } = await supabase
    .from("characters")
    .update(patch as never)
    .eq("id", id);
  fail(error);
}

export async function logRoll(roll: {
  user_id: string;
  campaign_id: string | null;
  roller: string;
  label: string;
  expression: string;
  total: number;
  detail: string;
}) {
  const { error } = await supabase.from("dice_rolls").insert(roll);
  fail(error);
}

export type ProgressClaim = Tables<"progress_claims">;
/** A character's latest progress requests, for its player: waiting, approved, refused or gone back. */
export const characterClaimsQuery = (characterId: string) =>
  queryOptions({
    queryKey: ["claims", "character", characterId],
    queryFn: async () => {
      const { data, error } = await supabase.from("progress_claims").select("*").eq("character_id", characterId).order("created_at", { ascending: false }).limit(8);
      fail(error);
      return data ?? [];
    },
  });

/** Everything still waiting for this Dungeon Master's approval, oldest first, across their campaigns. */
export const dmClaimsQuery = (userId: string) =>
  queryOptions({
    queryKey: ["claims", "dm", userId],
    queryFn: async () => {
      const { data, error } = await supabase.from("progress_claims").select("*").eq("dm_id", userId).eq("status", "pending").gt("expires_at", new Date().toISOString()).order("created_at");
      fail(error);
      return data ?? [];
    },
  });

export type Notice = Tables<"notifications">;
/** Notices sent to the signed-in person, newest first. */
export const noticesQuery = () =>
  queryOptions({
    queryKey: ["notices"],
    queryFn: async () => {
      const { data, error } = await supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(20);
      fail(error);
      return data ?? [];
    },
  });

export async function dismissNotice(id: string) {
  const { error } = await supabase.from("notifications").delete().eq("id", id);
  fail(error);
}

/** Deletes a campaign for good; the database tells everyone in it and releases their characters. */
export async function deleteCampaign(id: string) {
  const { error } = await supabase.rpc("delete_campaign", { _campaign_id: id });
  fail(error);
}

export type Strike = Tables<"moderation_strikes">;
/** The signed-in player's running ban, if any: the strike whose ban ends last. */
export const myBanQuery = (userId: string) =>
  queryOptions({
    queryKey: ["my-ban", userId],
    staleTime: 60_000,
    queryFn: async (): Promise<Strike | null> => {
      const { data, error } = await supabase
        .from("moderation_strikes")
        .select("*")
        .eq("user_id", userId)
        .or(`permanent.eq.true,banned_until.gt.${new Date().toISOString()}`)
        .order("permanent", { ascending: false })
        .order("banned_until", { ascending: false })
        .limit(1);
      fail(error);
      return data?.[0] ?? null;
    },
  });
