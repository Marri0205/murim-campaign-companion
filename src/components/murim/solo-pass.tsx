import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Bot } from "lucide-react";
import type { FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { usePaddleCheckout } from "@/hooks/use-paddle-checkout";
import { useUser } from "@/hooks/use-user";
import { myRolesQuery, soloGrantQuery, soloPassQuery } from "@/lib/data";
import { getPaddleEnvironment } from "@/lib/paddle";
import { soloPortalUrl } from "@/lib/payments.functions";
import { redeemSoloCode } from "@/lib/solo-access.functions";
import { SOLO_DAILY_TURNS, SOLO_PASS_PRICE, SOLO_PASS_PRICE_LABEL } from "@/lib/solo";

/** Whether this player may use the AI Dungeon Master. Only a hint for the screen: the server checks every turn itself. */
export function useSoloAccess(waitingForPayment = false) {
  const user = useUser();
  const roles = useQuery(myRolesQuery(user.id));
  const grant = useQuery(soloGrantQuery(user.id));
  const pass = useQuery({ ...soloPassQuery(user.id), refetchInterval: (q) => (waitingForPayment && !q.state.data?.active ? 3000 : false) });
  const isOwner = roles.data?.includes("owner") === true;
  return {
    loading: roles.isPending || grant.isPending || pass.isPending,
    isOwner,
    isAdmin: roles.data?.includes("admin") === true,
    granted: grant.data === true,
    pass: pass.data ?? null,
    allowed: isOwner || grant.data === true || pass.data?.active === true,
  };
}

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }) : null);

/** The solo pass: what it costs before anyone pays, or its state once they have. */
export function SoloPassCard({ waitingForPayment = false }: { waitingForPayment?: boolean }) {
  const user = useUser();
  const access = useSoloAccess(waitingForPayment);
  const { openCheckout, loading } = usePaddleCheckout();
  const portal = useServerFn(soloPortalUrl);

  const queryClient = useQueryClient();
  const redeem = useServerFn(redeemSoloCode);

  if (access.loading) return null;
  if (access.isOwner || access.granted) {
    return (
      <p className="rounded-md border border-border bg-card/60 px-3 py-2 text-sm text-gold">
        {access.isOwner ? "You are the owner: solo play is free for you." : "The owner has given you free solo play."}
      </p>
    );
  }

  const useCode = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const result = await redeem({ data: { code: String(new FormData(form).get("code") ?? "") } });
    form.reset();
    if (!result.ok) {
      toast.error(result.error ?? "That code is not right.");
      return;
    }
    toast.success("Free solo play is on");
    await queryClient.invalidateQueries({ queryKey: ["solo-grant"] });
  };

  const manage = async () => {
    const { url } = await portal({ data: { environment: getPaddleEnvironment() } });
    if (url) window.open(url, "_blank", "noopener");
    else toast.error("Your solo pass could not be opened. Try again in a moment.");
  };

  if (access.pass?.active) {
    const until = day(access.pass.current_period_end);
    const ending = access.pass.cancel_at_period_end || access.pass.status === "canceled";
    return (
      <div className="panel grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <div className="min-w-0">
          <h2 className="text-base text-gold">Solo pass active</h2>
          <p className="text-sm text-muted-foreground">
            {ending
              ? `Cancelled. You can keep playing${until ? ` until ${until}` : " until the month you paid for ends"}.`
              : `${SOLO_PASS_PRICE_LABEL} a month${until ? `, next payment on ${until}` : ""}.`}
            {access.pass.status === "past_due" ? " Your last payment did not go through; update your card to keep playing." : ""}
          </p>
        </div>
        {access.pass.status === "canceled" ? null : (
          <Button variant="secondary" size="sm" onClick={() => void manage()}>
            Manage or cancel
          </Button>
        )}
      </div>
    );
  }

  const buy = () =>
    openCheckout({ priceId: SOLO_PASS_PRICE, userId: user.id, email: user.email, successPath: "/solo?checkout=pass" }).catch((e: unknown) =>
      toast.error(e instanceof Error ? e.message : "Checkout could not open."),
    );

  return (
    <div className="panel p-4 sm:p-5" data-testid="solo-paywall">
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3">
        <Bot aria-hidden="true" className="mt-0.5 size-6 shrink-0 text-gold" />
        <div className="min-w-0">
          <h2 className="text-base text-gold">Solo pass: {SOLO_PASS_PRICE_LABEL} a month</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Solo play is the one part of DND Plus that costs money to run, so it needs a pass. The pass gives you the AI Dungeon Master for all your
            characters, up to {SOLO_DAILY_TURNS} turns a day. Everything else, including the built-in games and playing with friends, stays free.
          </p>
        </div>
      </div>
      <Button className="mt-4 w-full sm:w-auto" disabled={loading} onClick={() => void buy()}>
        Get the solo pass for {SOLO_PASS_PRICE_LABEL} a month
      </Button>
      <p className="mt-2 text-xs text-muted-foreground">
        {waitingForPayment
          ? "Thank you! Your pass is being switched on; this takes a few seconds."
          : `You are charged ${SOLO_PASS_PRICE_LABEL} every month until you cancel. Cancel any time and keep playing until the month you paid for ends.`}
      </p>
      {access.isAdmin ? (
        <div className="mt-4 border-t border-border pt-4" data-testid="admin-solo-note">
          <h3 className="text-sm text-gold">Admins</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Your admin code does not cover solo play. The only free way in is a separate solo code from the owner, or the owner's personal
            approval. To ask for either,{" "}
            <Link to="/messages" className="text-gold underline">
              send the owner a message
            </Link>
            .
          </p>
          <form onSubmit={useCode} className="mt-3 grid max-w-md grid-cols-[minmax(0,1fr)_auto] gap-2">
            <input name="code" required maxLength={60} aria-label="Solo code" placeholder="Solo code" autoComplete="off" className="field" />
            <Button type="submit" variant="secondary">
              Use solo code
            </Button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
