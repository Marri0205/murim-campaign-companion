import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

import { gatewayFetch, getPaddleClient } from "./paddle.server";

/** Turns one of our price names into the payment provider's own ID for it. */
export const resolvePaddlePrice = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ priceId: z.string().max(80), environment: z.enum(["sandbox", "live"]) }).parse(d))
  .handler(async ({ data }) => {
    const response = await gatewayFetch(data.environment, `/prices?external_id=${encodeURIComponent(data.priceId)}`);
    const result = (await response.json()) as { data?: { id: string }[] };
    const id = result.data?.[0]?.id;
    if (!id) throw new Error("Price not found");
    return id;
  });

/** A fresh link to the page where the signed-in person manages or cancels the monthly plan for one of their games. */
export const billingPortalUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ systemId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }): Promise<{ url: string | null }> => {
    const { data: sub } = await context.supabase
      .from("subscriptions")
      .select("paddle_subscription_id, paddle_customer_id, environment")
      .eq("user_id", context.userId)
      .eq("system_id", data.systemId)
      .neq("status", "canceled")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!sub) return { url: null };
    try {
      const paddle = getPaddleClient(sub.environment === "live" ? "live" : "sandbox");
      const session = await paddle.customerPortalSessions.create(sub.paddle_customer_id, [sub.paddle_subscription_id]);
      return { url: session.urls.general.overview };
    } catch (e) {
      console.error("Billing portal failed", e);
      return { url: null };
    }
  });
