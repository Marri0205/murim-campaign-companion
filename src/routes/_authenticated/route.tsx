import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, Outlet, redirect, useNavigate } from "@tanstack/react-router";
import { Bell, Bot, CircleHelp, Dices, LogOut, MessageCircle, Swords, Users, X } from "lucide-react";
import { useEffect } from "react";

import { ApprovalAlerts } from "@/components/murim/approvals";
import { Seal } from "@/components/murim/brand";
import { PaymentTestModeBanner } from "@/components/payment-test-banner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { contactsQuery, dismissNotice, myBanQuery, noticesQuery } from "@/lib/data";

// The session lives in the browser, so this gate runs client-side only.
export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
    return { user: { id: data.user.id, email: data.user.email ?? "" } };
  },
  component: AuthenticatedLayout,
});

const NAV = [
  { to: "/characters", label: "Characters", short: "Characters", icon: Users },
  { to: "/campaigns", label: "Campaigns", short: "Campaigns", icon: Swords },
  { to: "/solo", label: "Solo play", short: "Solo", icon: Bot },
  { to: "/systems", label: "Custom games", short: "Games", icon: Dices },
] as const;

function AuthenticatedLayout() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  // Unread messages and friend requests, shown on the Messages button.
  const contacts = useQuery({ ...contactsQuery(), refetchInterval: 30_000 });
  const waiting = (contacts.data ?? []).reduce((n, c) => n + c.unread + (c.relation === "incoming" ? 1 : 0), 0);

  // Notices sent by the site, such as a campaign being deleted by its Dungeon Master.
  const notices = useQuery({ ...noticesQuery(), refetchInterval: 30_000 });
  const dismiss = async (id: string) => {
    queryClient.setQueryData(noticesQuery().queryKey, (list) => list?.filter((n) => n.id !== id));
    await dismissNotice(id).catch(() => undefined);
    await queryClient.invalidateQueries({ queryKey: ["notices"] });
  };

  // Tells friends this person is here. What friends actually see is decided in the database (privacy, ghost mode).
  useEffect(() => {
    const beat = () => {
      if (document.visibilityState === "visible") void supabase.rpc("touch_presence");
    };
    beat();
    const timer = window.setInterval(beat, 120_000);
    return () => window.clearInterval(timer);
  }, []);

  const { user } = Route.useRouteContext();
  const ban = useQuery({ ...myBanQuery(user.id), refetchInterval: 60_000 });

  const signOut = async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/auth", replace: true });
  };

  // A ban for a flagged picture. The database refuses a banned player's reads and writes; this screen says why.
  if (ban.data) {
    const until = ban.data.permanent ? "for life" : `until ${new Date(ban.data.banned_until ?? "").toLocaleString()}`;
    return (
      <main className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center gap-4 px-4 text-center">
        <h1 className="text-2xl text-gilded">Your account is banned {until}</h1>
        <p className="text-sm text-muted-foreground">
          A picture you uploaded was flagged as {ban.data.kind === "pornography" ? "pornography" : "inappropriate"} and taken down.
          {ban.data.reason ? ` ${ban.data.reason}` : ""} Each further flagged picture brings a longer ban.
        </p>
        <Button variant="outline" onClick={() => void signOut()}>
          <LogOut /> Sign out
        </Button>
      </main>
    );
  }

  return (
    <div className="min-h-screen">
      <PaymentTestModeBanner />
      <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur-md">
        <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3 py-2 sm:px-6 sm:py-3">
          <div className="flex min-w-0 items-center gap-4">
            <Link to="/" className="flex shrink-0 items-center gap-2" aria-label="DND Plus home">
              <Seal className="size-8 text-xl" />
              <span className="font-display text-sm text-gilded sm:hidden md:inline">DND Plus</span>
            </Link>
            <nav className="hidden min-w-0 items-center gap-1 sm:flex" aria-label="Main">
              {NAV.map((n) => (
                <Link
                  key={n.to}
                  to={n.to}
                  className="rounded-md px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground data-[status=active]:bg-accent data-[status=active]:text-gold"
                >
                  {n.label}
                </Link>
              ))}
            </nav>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Link
              to="/messages"
              aria-label={waiting > 0 ? `Messages, ${waiting} new` : "Messages"}
              className="relative inline-flex h-9 items-center gap-2 rounded-md px-2.5 text-sm text-muted-foreground transition-colors hover:text-foreground data-[status=active]:bg-accent data-[status=active]:text-gold"
            >
              <MessageCircle aria-hidden="true" className="size-5" />
              <span className="hidden md:inline">Messages</span>
              {waiting > 0 ? (
                <span className="absolute -right-0.5 -top-0.5 flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-4 text-primary-foreground">
                  {waiting > 9 ? "9+" : waiting}
                </span>
              ) : null}
            </Link>
            <Link
              to="/help"
              aria-label="Help"
              className="inline-flex h-9 items-center gap-2 rounded-md px-2.5 text-sm text-muted-foreground transition-colors hover:text-foreground data-[status=active]:bg-accent data-[status=active]:text-gold"
            >
              <CircleHelp aria-hidden="true" className="size-5" />
              <span className="hidden md:inline">Help</span>
            </Link>
            <Button variant="ghost" size="sm" aria-label="Sign out" onClick={() => void signOut()}>
              <LogOut /> <span className="hidden sm:inline">Sign out</span>
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-3 pb-[calc(5.5rem_+_env(safe-area-inset-bottom))] pt-4 sm:px-6 sm:py-6">
        {(notices.data ?? []).length > 0 ? (
          <ul className="mb-4 space-y-2" aria-label="Notices">
            {(notices.data ?? []).map((n) => (
              <li key={n.id} role="status" className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3 rounded-md border border-gold/50 bg-card p-3 text-sm">
                <Bell aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-gold" />
                <p className="min-w-0">{n.body}</p>
                <Button size="icon" variant="ghost" className="-my-1.5 shrink-0" aria-label="Dismiss notice" onClick={() => void dismiss(n.id)}>
                  <X />
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
        <ApprovalAlerts userId={user.id} />
        <Outlet />
      </main>
      {/* Phones get a thumb-reach tab bar, like the D&D app; larger screens use the links in the header. */}
      <nav aria-label="Main, phone" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md sm:hidden">
        {NAV.map((n) => (
          <Link
            key={n.to}
            to={n.to}
            className="flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 border-t-2 border-transparent px-1 py-1.5 text-[11px] text-muted-foreground active:bg-accent/60 data-[status=active]:border-gold data-[status=active]:text-gold"
          >
            <n.icon aria-hidden="true" className="size-5" />
            <span className="truncate">{n.short}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
