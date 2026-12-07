import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import type { Activity, Character, DiceRoll } from "@/lib/data";

const CAMPAIGN_TABLES = ["characters", "missions", "locations", "combatants", "dice_rolls", "campaign_members", "campaign_maps", "map_tokens", "npcs", "map_secrets", "secret_discoveries", "campaign_activity", "story_entries", "npc_fates"];

/** Keeps every view of one campaign in step for all players and the Dungeon Master. */
export function useCampaignRealtime(campaignId: string) {
  const queryClient = useQueryClient();

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        void queryClient.invalidateQueries({ queryKey: ["campaign", campaignId] });
        void queryClient.invalidateQueries({ queryKey: ["campaign-characters", campaignId] });
        void queryClient.invalidateQueries({ queryKey: ["characters", "mine"] });
      }, 200);
    };

    let channel = supabase.channel(`campaign-${campaignId}-${Math.random().toString(36).slice(2)}`);
    for (const table of CAMPAIGN_TABLES) {
      channel = channel
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table, filter: `campaign_id=eq.${campaignId}` },
          refresh,
        )
        // Deletions (and characters leaving the campaign) carry no campaign filter.
        .on("postgres_changes", { event: "DELETE", schema: "public", table }, refresh);
    }
    channel = channel.on(
      "postgres_changes",
      { event: "UPDATE", schema: "public", table: "campaigns", filter: `id=eq.${campaignId}` },
      refresh,
    );
    channel.subscribe();

    return () => {
      clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [campaignId, queryClient]);
}

/** Shows a Dungeon Master's edits on the player's open character sheet as they happen. */
export function useCharacterRealtime(characterId: string) {
  const queryClient = useQueryClient();

  useEffect(() => {
    const channel = supabase
      .channel(`character-${characterId}-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "characters", filter: `id=eq.${characterId}` },
        (payload) => {
          queryClient.setQueryData(["character", characterId], payload.new as Character);
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [characterId, queryClient]);
}

/** The Dungeon Master's screen: every player roll and every thing a player adds pops up as it happens. */
export function useDmPopups(campaignId: string, userId: string) {
  useEffect(() => {
    const channel = supabase
      .channel(`dm-popups-${campaignId}-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "dice_rolls", filter: `campaign_id=eq.${campaignId}` },
        (payload) => {
          const r = payload.new as DiceRoll;
          if (r.user_id === userId) return;
          toast(`${r.roller || "A player"} rolled ${r.total}`, {
            description: `${r.label ? `${r.label} · ` : ""}${r.expression} ${r.detail}`,
          });
        },
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "campaign_activity", filter: `campaign_id=eq.${campaignId}` },
        (payload) => {
          const a = payload.new as Activity;
          toast(`${a.character_name || "A character"} ${a.summary}`);
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [campaignId, userId]);
}
