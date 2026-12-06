import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, Outlet, redirect, useNavigate } from "@tanstack/react-router";
import { Bot, Dices, LogOut, Swords, Users } from "lucide-react";

import { Seal } from "@/components/murim/brand";
import { PaymentTestModeBanner } from "@/components/payment-test-banner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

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

  const signOut = async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/auth", replace: true });
  };

  return (
    <div className="min-h-screen">
      <PaymentTestModeBanner />
      <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur-md">
        <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 sm:px-6">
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
                  className="rounded-md px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
                  activeProps={{ className: "bg-accent text-gold" }}
                >
                  {n.label}
                </Link>
              ))}
            </nav>
          </div>
          <Button variant="ghost" size="sm" onClick={() => void signOut()}>
            <LogOut /> <span className="hidden sm:inline">Sign out</span>
          </Button>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-3 pb-24 pt-4 sm:px-6 sm:py-6">
        <Outlet />
      </main>
      {/* Phones get a thumb-reach tab bar, like the D&D app; larger screens use the links in the header. */}
      <nav aria-label="Main, phone" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md sm:hidden">
        {NAV.map((n) => (
          <Link
            key={n.to}
            to={n.to}
            className="flex min-w-0 flex-col items-center gap-0.5 px-1 py-2 text-[11px] text-muted-foreground"
            activeProps={{ className: "text-gold" }}
          >
            <n.icon aria-hidden="true" className="size-5" />
            <span className="truncate">{n.short}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
