import { createFileRoute } from "@tanstack/react-router";

import { PUBLIC_RULE_SET_PRICE, keepsGamePublic } from "@/lib/game";
import { EventName, verifyWebhook, type PaddleEnv } from "@/lib/paddle.server";
import { SOLO_PASS_PRICE } from "@/lib/solo";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid = (value: unknown) => (typeof value === "string" && UUID.test(value) ? value : null);
const admin = async () => (await import("@/integrations/supabase/client.server")).supabaseAdmin;

function check(result: { error: { message: string } | null }) {
  if (result.error) throw new Error(result.error.message);
}

/** A game goes private again when the monthly plan behind it stops. */
async function syncPlan(subscriptionId: string, env: PaddleEnv, patch: { status: string; current_period_end?: string | null; cancel_at_period_end?: boolean }) {
  const db = await admin();
  const updated = await db
    .from("subscriptions")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("paddle_subscription_id", subscriptionId)
    .eq("environment", env)
    .select("system_id")
    .maybeSingle();
  check(updated);
  const systemId = updated.data?.system_id;
  if (systemId && !keepsGamePublic(patch.status)) {
    check(await db.from("game_systems").update({ is_public: false }).eq("id", systemId).eq("is_builtin", false));
  }
}

// Called by the payment provider, not by signed-in users: every request must carry a valid
// signature. This is the only place that records monthly plans.
export const Route = createFileRoute("/api/public/payments/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const env: PaddleEnv = new URL(request.url).searchParams.get("env") === "live" ? "live" : "sandbox";
        try {
          const event = await verifyWebhook(request, env);
          if (event.eventType === EventName.SubscriptionCreated) {
            const data = event.data;
            const custom = data.customData as { userId?: unknown; systemId?: unknown } | null;
            const userId = uuid(custom?.userId);
            const systemId = uuid(custom?.systemId);
            const isPublicPlan = data.items.some((i) => i.price?.importMeta?.externalId === PUBLIC_RULE_SET_PRICE);
            if (isPublicPlan && userId && systemId) {
              const db = await admin();
              // Only the game's own maker can have paid to publish it.
              const owned = await db.from("game_systems").select("id").eq("id", systemId).eq("owner_id", userId).eq("is_builtin", false).maybeSingle();
              check(owned);
              check(
                await db.from("subscriptions").upsert(
                  {
                    user_id: userId,
                    system_id: owned.data ? systemId : null,
                    paddle_subscription_id: data.id,
                    paddle_customer_id: data.customerId,
                    price_id: PUBLIC_RULE_SET_PRICE,
                    status: data.status,
                    current_period_end: data.currentBillingPeriod?.endsAt ?? null,
                    environment: env,
                  },
                  { onConflict: "paddle_subscription_id" },
                ),
              );
              if (owned.data && keepsGamePublic(data.status)) {
                check(await db.from("game_systems").update({ is_public: true }).eq("id", systemId));
              }
            } else if (userId && data.items.some((i) => i.price?.importMeta?.externalId === SOLO_PASS_PRICE)) {
              // The solo pass belongs to the person, not to a game.
              const db = await admin();
              check(
                await db.from("subscriptions").upsert(
                  {
                    user_id: userId,
                    system_id: null,
                    paddle_subscription_id: data.id,
                    paddle_customer_id: data.customerId,
                    price_id: SOLO_PASS_PRICE,
                    status: data.status,
                    current_period_end: data.currentBillingPeriod?.endsAt ?? null,
                    environment: env,
                  },
                  { onConflict: "paddle_subscription_id" },
                ),
              );
            } else {
              console.warn("Monthly plan not recorded", { subscription: data.id });
            }
          } else if (event.eventType === EventName.SubscriptionUpdated) {
            const data = event.data;
            await syncPlan(data.id, env, {
              status: data.status,
              current_period_end: data.currentBillingPeriod?.endsAt ?? null,
              cancel_at_period_end: data.scheduledChange?.action === "cancel",
            });
          } else if (event.eventType === EventName.SubscriptionCanceled) {
            await syncPlan(event.data.id, env, { status: "canceled" });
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
