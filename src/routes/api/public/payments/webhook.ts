import { createFileRoute } from "@tanstack/react-router";

import { PUBLIC_RULE_SET_PRICE, RULE_SET_UNLOCK_PRICE } from "@/lib/game";
import { EventName, verifyWebhook, type PaddleEnv } from "@/lib/paddle.server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Called by the payment provider, not by signed-in users: every request must carry a valid
// signature. This is the only place that records purchases.
export const Route = createFileRoute("/api/public/payments/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const env: PaddleEnv = new URL(request.url).searchParams.get("env") === "live" ? "live" : "sandbox";
        try {
          const event = await verifyWebhook(request, env);
          if (event.eventType === EventName.TransactionCompleted) {
            const data = event.data;
            const custom = data.customData as { userId?: unknown; systemId?: unknown } | null;
            const userId = custom?.userId;
            const prices = data.items.map((i) => i.price?.importMeta?.externalId);
            const priceId = [RULE_SET_UNLOCK_PRICE, PUBLIC_RULE_SET_PRICE].find((p) => prices.includes(p));
            const systemId =
              priceId === PUBLIC_RULE_SET_PRICE && typeof custom?.systemId === "string" && UUID.test(custom.systemId)
                ? custom.systemId
                : null;
            if (priceId && typeof userId === "string" && UUID.test(userId) && (priceId === RULE_SET_UNLOCK_PRICE || systemId)) {
              const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
              const { error } = await supabaseAdmin
                .from("purchases")
                .upsert(
                  { user_id: userId, price_id: priceId, paddle_transaction_id: data.id, environment: env, system_id: systemId },
                  { onConflict: "paddle_transaction_id", ignoreDuplicates: true },
                );
              if (error) throw new Error(error.message);
              if (systemId) {
                // Only the rule set's own maker can have paid to publish it.
                const published = await supabaseAdmin
                  .from("game_systems")
                  .update({ is_public: true })
                  .eq("id", systemId)
                  .eq("owner_id", userId)
                  .eq("is_builtin", false);
                if (published.error) throw new Error(published.error.message);
              }
            } else {
              console.warn("Completed payment not recorded", { transaction: data.id, priceId });
            }
          }
          return Response.json({ received: true });
        } catch (e) {
          console.error("Webhook error:", e);
          return new Response("Webhook error", { status: 400 });
        }
      },
    },
  },
});
