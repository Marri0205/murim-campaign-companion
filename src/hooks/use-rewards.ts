import { useQuery } from "@tanstack/react-query";

import { campaignQuery, type Character } from "@/lib/data";
import { toGrowth } from "@/lib/growth";
import { toRewards, type Rewards } from "@/lib/rewards";

/** The basic amounts that apply to a character: its campaign's (set by the Dungeon Master), or its own outside one. */
export function useRewards(c: Character): Rewards {
  const campaign = useQuery({ ...campaignQuery(c.campaign_id ?? ""), enabled: c.campaign_id !== null });
  return c.campaign_id ? toRewards(campaign.data?.rewards) : toGrowth(c.growth).rewards;
}
