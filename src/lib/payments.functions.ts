import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { gatewayFetch } from "./paddle.server";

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
