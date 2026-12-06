import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { supabase } from "@/integrations/supabase/client";
import type { Character } from "@/lib/data";

const CAMPAIGN_TABLES = ["characters", "missions", "locations", "combatants", "dice_rolls", "campaign_members", "campaign_maps", "map_tokens", "npcs"];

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
