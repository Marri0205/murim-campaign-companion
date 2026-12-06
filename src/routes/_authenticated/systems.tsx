import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Trash2 } from "lucide-react";
import type { FormEvent } from "react";
import { toast } from "sonner";

import { EmptyNote, Panel, RouteError, RouteNotFound } from "@/components/murim/bits";
import { Button } from "@/components/ui/button";
import { usePaddleCheckout } from "@/hooks/use-paddle-checkout";
import { useUser } from "@/hooks/use-user";
import { supabase } from "@/integrations/supabase/client";
import { redeemAdminCode } from "@/lib/admin.functions";
import { isAdminQuery, ruleSetUnlockQuery, systemsQuery } from "@/lib/data";
import { PUBLIC_RULE_SET_PRICE, RULE_SET_UNLOCK_PRICE, canCreateRuleSets } from "@/lib/game";

export const Route = createFileRoute("/_authenticated/systems")({
  head: () => ({
    meta: [
      { title: "Rule sets — DND Plus" },
      { name: "description", content: "Custom rule sets for your own style of game." },
      { property: "og:title", content: "Rule sets — DND Plus" },
      { property: "og:description", content: "Custom rule sets for your own style of game." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  validateSearch: (search: Record<string, unknown>): { checkout?: string } =>
    typeof search["checkout"] === "string" ? { checkout: search["checkout"] } : {},
  loader: ({ context }) => context.queryClient.ensureQueryData(systemsQuery()),
  component: SystemsPage,
  errorComponent: RouteError,
  notFoundComponent: () => <RouteNotFound what="Page" />,
});

const splitList = (value: FormDataEntryValue | null, max: number) =>
  String(value ?? "")
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, max);

function SystemsPage() {
  const user = useUser();
  const queryClient = useQueryClient();
  const { checkout } = Route.useSearch();
  // After paying to publish, the change arrives a moment later: keep checking for a short while.
  const { data: systems } = useSuspenseQuery({
    ...systemsQuery(),
    refetchInterval: checkout === "published" ? 3000 : false,
  });
  const admin = useQuery(isAdminQuery(user.id));
  const redeem = useServerFn(redeemAdminCode);
  const justPaid = checkout === "success";
  // After paying, the purchase arrives a moment later: keep checking until it shows.
  const unlock = useQuery({
    ...ruleSetUnlockQuery(user.id),
    refetchInterval: (q) => (justPaid && !q.state.data ? 2500 : false),
  });
  const { openCheckout, loading } = usePaddleCheckout();
  const canCreate = canCreateRuleSets({ isAdmin: admin.data === true, hasPaid: unlock.data === true });

  const buy = () =>
    openCheckout({
      priceId: RULE_SET_UNLOCK_PRICE,
      userId: user.id,
      email: user.email,
      successPath: "/systems?checkout=success",
    }).catch((e: unknown) => toast.error(e instanceof Error ? e.message : "Checkout could not open."));

  const create = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const name = String(f.get("name") ?? "").trim();
    const labels = splitList(f.get("stats"), 12);
    if (!name || labels.length === 0) {
      toast.error("Give the rule set a name and at least one stat.");
      return;
    }
    const { error } = await supabase.from("game_systems").insert({
      owner_id: user.id,
      name,
      description: String(f.get("description") ?? "").trim(),
      hp_label: String(f.get("hp_label") ?? "").trim() || "HP",
      energy_label: String(f.get("energy_label") ?? "").trim() || "Energy",
      stats: labels.map((label, i) => ({ key: `s${i}_${label.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`, label })),
      tiers: splitList(f.get("tiers"), 12),
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    form.reset();
    toast.success(`${name} created`);
    await queryClient.invalidateQueries({ queryKey: ["systems"] });
  };

  const publish = (systemId: string) =>
    openCheckout({
      priceId: PUBLIC_RULE_SET_PRICE,
      userId: user.id,
      email: user.email,
      systemId,
      successPath: "/systems?checkout=published",
    }).catch((e: unknown) => toast.error(e instanceof Error ? e.message : "Checkout could not open."));

  const setPublic = async (systemId: string, isPublic: boolean) => {
    const { error } = await supabase.from("game_systems").update({ is_public: isPublic }).eq("id", systemId);
    if (error) toast.error(error.message);
    await queryClient.invalidateQueries({ queryKey: ["systems"] });
  };

  const enterCode = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const code = String(new FormData(form).get("code") ?? "");
    const result = await redeem({ data: { code } });
    form.reset();
    if (!result.ok) {
      toast.error(result.error ?? "That code is not right.");
      return;
    }
    toast.success("Admin access granted");
    await queryClient.invalidateQueries({ queryKey: ["is-admin"] });
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl text-gilded sm:text-3xl">Rule sets</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Make your own universe with its own stats, bars and ranks. A rule set you create is private: only you and
          the players in your campaigns can see it and make characters with it. The built-in games below are free for
          everyone.
        </p>
      </div>

      {canCreate ? (
        <Panel title="Create your own rule set" hanzi="創">
          <form onSubmit={create} className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              Name
              <input name="name" required maxLength={60} placeholder="Grand Line Pirates" className="field mt-1" />
            </label>
            <label className="text-sm">
              Description
              <input name="description" maxLength={200} placeholder="Devil fruits, crews and bounties" className="field mt-1" />
            </label>
            <label className="text-sm">
              Health bar name
              <input name="hp_label" maxLength={20} placeholder="HP" className="field mt-1" />
            </label>
            <label className="text-sm">
              Energy bar name
              <input name="energy_label" maxLength={20} placeholder="Haki" className="field mt-1" />
            </label>
            <label className="text-sm sm:col-span-2">
              Stats, separated by commas (up to 12)
              <input name="stats" required placeholder="Strength, Speed, Willpower, Devil Fruit" className="field mt-1" />
            </label>
            <label className="text-sm sm:col-span-2">
              Ranks from lowest to highest, separated by commas (optional, up to 12)
              <input name="tiers" placeholder="Rookie, Supernova, Warlord, Emperor" className="field mt-1" />
            </label>
            <Button type="submit" className="sm:col-span-2">
              Create rule set
            </Button>
          </form>
        </Panel>
      ) : (
        <Panel title="Create your own rule sets" hanzi="鎖">
          <p className="text-sm">
            Creating your own universe is a paid extra: <span className="text-gold">$9.99, paid once</span>. After
            that you can create as many rule sets as you like, forever, for use in your own campaigns.
          </p>
          {justPaid ? (
            <p className="mt-3 text-sm text-gold" role="status">
              Thank you! Confirming your payment…
            </p>
          ) : (
            <Button className="mt-3" onClick={() => void buy()} disabled={loading}>
              Unlock for $9.99
            </Button>
          )}
          <form onSubmit={enterCode} className="mt-4 grid max-w-md grid-cols-[minmax(0,1fr)_auto] gap-2 border-t border-border pt-4">
            <input name="code" type="password" required aria-label="Admin code" placeholder="Admin code" autoComplete="off" className="field" />
            <Button type="submit" variant="secondary">
              Use admin code
            </Button>
          </form>
          <p className="mt-2 text-xs text-muted-foreground">Admins create rule sets for free.</p>
        </Panel>
      )}

      {systems.every((s) => s.is_builtin) ? <EmptyNote>You have no rule sets of your own yet.</EmptyNote> : null}
      <ul className="grid gap-4 sm:grid-cols-2">
        {systems.map((s) => (
          <li key={s.id} className="panel p-4">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
              <div className="min-w-0">
                <h2 className="truncate text-lg">{s.name}</h2>
                {s.description ? <p className="text-sm text-muted-foreground">{s.description}</p> : null}
              </div>
              {s.is_builtin ? (
                <span className="rounded-sm border border-border px-2 py-0.5 text-xs text-gold">Built-in</span>
              ) : s.owner_id === user.id ? (
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Delete ${s.name}`}
                  onClick={() =>
                    void supabase
                      .from("game_systems")
                      .delete()
                      .eq("id", s.id)
                      .then(() => queryClient.invalidateQueries({ queryKey: ["systems"] }))
                  }
                >
                  <Trash2 />
                </Button>
              ) : null}
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              Bars: <span className="text-foreground">{s.hp_label}</span> and <span className="text-foreground">{s.energy_label}</span>
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Stats: <span className="text-foreground">{s.stats.map((x) => x.label).join(", ")}</span>
            </p>
            {s.tiers.length > 0 ? (
              <p className="mt-1 text-xs text-muted-foreground">
                Ranks: <span className="text-foreground">{s.tiers.join(" → ")}</span>
              </p>
            ) : null}
            {s.is_public && !s.is_builtin ? (
              <p className="mt-3 text-xs text-gold">Public: every player on DND Plus can use this rule set.</p>
            ) : null}
            {s.owner_id === user.id && !s.is_builtin ? (
              <div className="mt-3 border-t border-border pt-3">
                {s.is_public ? (
                  <Button size="sm" variant="secondary" onClick={() => void setPublic(s.id, false)}>
                    Make private again
                  </Button>
                ) : admin.data ? (
                  <Button size="sm" variant="secondary" onClick={() => void setPublic(s.id, true)}>
                    Make public (free for admins)
                  </Button>
                ) : (
                  <Button size="sm" variant="secondary" disabled={loading} onClick={() => void publish(s.id)}>
                    Make public for $25
                  </Button>
                )}
                {s.is_public ? null : (
                  <p className="mt-2 text-xs text-muted-foreground">
                    Please note: this rule set is private to your campaigns. Making it public so every player can use it
                    costs an extra <span className="text-gold">$25, paid once for this rule set</span>, on top of the
                    $9.99 unlock. Taking it private again does not refund the fee.
                  </p>
                )}
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
