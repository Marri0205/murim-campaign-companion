import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Hourglass } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { ALERT_MINUTES, CLAIM_MINUTES, alertDue, claimState, minutesLeft } from "@/lib/claims";
import { characterClaimsQuery, dmClaimsQuery, type Character, type ProgressClaim } from "@/lib/data";
import { claimProgress, resolveClaim } from "@/lib/leveling.functions";
import { MAX_AWARD } from "@/lib/rewards";

const fmt = (n: number) => n.toLocaleString("en-US");

/** The time now, refreshed every half minute so countdowns and reminders move by themselves. */
export function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

/**
 * Shown to a Dungeon Master on every page: what players added that still waits for approval, with the time left.
 * A reminder pops up when a request arrives and again every five minutes until it is answered or goes back.
 */
export function ApprovalAlerts({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const answer = useServerFn(resolveClaim);
  const now = useNow();
  const waiting = useQuery({ ...dmClaimsQuery(userId), refetchInterval: 30_000 });
  const [busy, setBusy] = useState<string | null>(null);
  const list = (waiting.data ?? []).filter((c) => claimState(c, now) === "waiting");
  const seen = useRef(new Set<string>());
  const lastAlert = useRef<number | null>(null);

  useEffect(() => {
    const unseen = list.filter((c) => !seen.current.has(c.id));
    if (!alertDue(lastAlert.current, now, unseen.length > 0, list.length)) return;
    for (const c of list) seen.current.add(c.id);
    lastAlert.current = now;
    const first = list[0];
    toast.warning(list.length === 1 ? "1 request is waiting for your approval" : `${list.length} requests are waiting for your approval`, {
      description: first ? `${first.character_name}: +${fmt(first.amount)} ${first.unit} · ${minutesLeft(first, now)} min before it goes back` : undefined,
      duration: 15_000,
    });
  });

  const decide = async (claim: ProgressClaim, approve: boolean) => {
    setBusy(claim.id);
    try {
      const res = await answer({ data: { claimId: claim.id, approve } });
      if (res.ok) toast.success(approve ? `Approved: +${fmt(claim.amount)} ${claim.unit} for ${claim.character_name}` : `Refused: it went back for ${claim.character_name}`);
      else toast.error(res.error);
    } catch {
      toast.error("That could not be saved. Try again.");
    } finally {
      setBusy(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["claims"] }),
        queryClient.invalidateQueries({ queryKey: ["character", claim.character_id] }),
        queryClient.invalidateQueries({ queryKey: ["campaign-characters"] }),
        queryClient.invalidateQueries({ queryKey: ["notices"] }),
      ]);
    }
  };

  if (list.length === 0) return null;
  return (
    <section aria-label="Waiting for your approval" className="mb-4 rounded-md border border-gold/60 bg-card p-3" data-testid="approvals">
      <h2 className="flex items-center gap-2 text-xs uppercase tracking-wider text-gold">
        <Hourglass aria-hidden="true" className="size-4" /> Waiting for your approval
      </h2>
      <ul className="mt-2 space-y-2">
        {list.map((c) => (
          <li key={c.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 text-sm">
            <p className="min-w-0">
              <span className="text-foreground">{c.character_name}</span> added <span className="tabular-nums text-gold">+{fmt(c.amount)} {c.unit}</span>
              <span className="text-muted-foreground"> · {c.what} · goes back in {minutesLeft(c, now)} min</span>
            </p>
            <span className="flex shrink-0 gap-1">
              <Button size="sm" disabled={busy === c.id} aria-label={`Approve ${c.character_name}'s ${c.what}`} onClick={() => void decide(c, true)}>
                Approve
              </Button>
              <Button size="sm" variant="outline" disabled={busy === c.id} aria-label={`Refuse ${c.character_name}'s ${c.what}`} onClick={() => void decide(c, false)}>
                Refuse
              </Button>
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted-foreground">
        You are reminded every {ALERT_MINUTES} minutes while this page is open. Anything not answered within {CLAIM_MINUTES} minutes goes back by itself.
      </p>
    </section>
  );
}

const STATE_TEXT = { waiting: "Waiting", approved: "Approved", refused: "Not approved: went back", expired: "Not answered in time: went back" } as const;

/** A player inside a campaign adds progress here; it shows at once and waits for the Dungeon Master. */
export function ClaimBox({ c, unit }: { c: Character; unit: string }) {
  const queryClient = useQueryClient();
  const claim = useServerFn(claimProgress);
  const now = useNow();
  const mine = useQuery({ ...characterClaimsQuery(c.id), refetchInterval: 30_000 });
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const amount = Math.min(MAX_AWARD, Math.floor(Number(f.get("amount")) || 0));
    const what = String(f.get("what") ?? "").trim().slice(0, 80);
    if (amount < 1 || !what) return;
    setBusy(true);
    try {
      const res = await claim({ data: { characterId: c.id, what, amount } });
      if (res.ok) {
        toast.success(`+${fmt(amount)} ${unit} added`, { description: `Your Dungeon Master has ${CLAIM_MINUTES} minutes to approve it, or it goes back.` });
        form.reset();
      } else toast.error(res.error);
    } catch {
      toast.error("That could not be sent. Try again.");
    } finally {
      setBusy(false);
      await queryClient.invalidateQueries({ queryKey: ["claims", "character", c.id] });
    }
  };

  return (
    <div data-testid="claim-box">
      <form onSubmit={(e) => void submit(e)} className="mt-2 grid grid-cols-[minmax(0,1fr)_7rem_auto] gap-2">
        <input name="what" required maxLength={80} aria-label="What it is for" placeholder="What it is for, e.g. Finished the escort quest" className="field" />
        <input name="amount" type="number" min={1} max={MAX_AWARD} required aria-label={`${unit} to add`} placeholder="Amount" className="field tabular-nums" />
        <Button type="submit" disabled={busy}>
          Add
        </Button>
      </form>
      <p className="mt-2 text-xs text-muted-foreground">
        Put in the amount your Dungeon Master told you. It counts at once, and your Dungeon Master is alerted every {ALERT_MINUTES} minutes; if it is not approved within {CLAIM_MINUTES} minutes it goes back.
      </p>
      {(mine.data ?? []).length > 0 ? (
        <ul className="mt-2 divide-y divide-border text-sm" data-testid="claims">
          {(mine.data ?? []).map((x) => {
            const state = claimState(x, now);
            return (
              <li key={x.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3 py-1.5">
                <span className="min-w-0 truncate">
                  <span className="tabular-nums text-gold">+{fmt(x.amount)} {x.unit}</span> <span className="text-muted-foreground">· {x.what}</span>
                </span>
                <span className={state === "waiting" ? "shrink-0 text-xs text-gold" : state === "approved" ? "shrink-0 text-xs text-foreground" : "shrink-0 text-xs text-crimson"}>
                  {STATE_TEXT[state]}
                  {state === "waiting" ? ` · ${minutesLeft(x, now)} min left` : ""}
                </span>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
