import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";

import { getPaddleEnvironment, initializePaddle } from "@/lib/paddle";
import { resolvePaddlePrice } from "@/lib/payments.functions";

export function usePaddleCheckout() {
  const [loading, setLoading] = useState(false);
  const resolve = useServerFn(resolvePaddlePrice);

  const openCheckout = async (options: { priceId: string; userId: string; email: string; successPath: string; systemId?: string }) => {
    setLoading(true);
    try {
      const paddle = await initializePaddle();
      const priceId = await resolve({ data: { priceId: options.priceId, environment: getPaddleEnvironment() } });
      paddle.Checkout.open({
        items: [{ priceId, quantity: 1 }],
        ...(options.email ? { customer: { email: options.email } } : {}),
        customData: { userId: options.userId, ...(options.systemId ? { systemId: options.systemId } : {}) },
        settings: {
          displayMode: "overlay",
          successUrl: `${window.location.origin}${options.successPath}`,
          allowLogout: false,
          variant: "one-page",
        },
      });
    } finally {
      setLoading(false);
    }
  };

  return { openCheckout, loading };
}
