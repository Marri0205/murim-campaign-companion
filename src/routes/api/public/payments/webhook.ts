import { createFileRoute } from "@tanstack/react-router";

import { RULE_SET_UNLOCK_PRICE } from "@/lib/game";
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
            const userId = (data.customData as { userId?: unknown } | null)?.userId;
            const bought = data.items.some((i) => i.price?.importMeta?.externalId === RULE_SET_UNLOCK_PRICE);
            if (bought && typeof userId === "string" && UUID.test(userId)) {
              const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
              const { error } = await supabaseAdmin
                .from("purchases")
                .upsert(
                  { user_id: userId, price_id: RULE_SET_UNLOCK_PRICE, paddle_transaction_id: data.id, environment: env },
                  { onConflict: "paddle_transaction_id", ignoreDuplicates: true },
                );
              if (error) throw new Error(error.message);
            } else {
              console.warn("Completed payment not recorded", { transaction: data.id, bought });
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
