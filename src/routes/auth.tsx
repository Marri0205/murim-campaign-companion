import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Seal } from "@/components/murim/brand";
import { Button } from "@/components/ui/button";
import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — Murim: King of Assassins" },
      { name: "description", content: "Sign in or register to keep your characters and campaigns." },
      { property: "og:title", content: "Sign in — Murim: King of Assassins" },
      { property: "og:description", content: "Sign in or register to keep your characters and campaigns." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

type Mode = "signin" | "signup" | "forgot";

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("signin");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) void navigate({ to: "/characters", replace: true });
    });
  }, [navigate]);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email") ?? "").trim();
    const password = String(f.get("password") ?? "");
    setBusy(true);
    setNotice(null);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        await navigate({ to: "/characters", replace: true });
      } else if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: { display_name: String(f.get("display_name") ?? "").trim() },
          },
        });
        if (error) throw error;
        if (data.session) await navigate({ to: "/characters", replace: true });
        else setNotice("Check your email and open the confirmation link to finish registering.");
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setNotice("If that email is registered, a reset link is on its way.");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  const google = async () => {
    const result = await lovable.auth.signInWithOAuth("google", { redirect_uri: `${window.location.origin}/auth` });
    if (result.error) {
      toast.error(result.error.message);
      return;
    }
    if (!result.redirected) await navigate({ to: "/characters", replace: true });
  };

  return (
    <main className="shadow-wisps flex min-h-screen items-center justify-center overflow-hidden px-4 py-10">
      <div className="panel relative w-full max-w-md p-6 sm:p-8">
        <Link to="/" className="flex items-center gap-3">
          <Seal />
          <span className="font-display text-lg text-gilded">Murim: King of Assassins</span>
        </Link>
        <h1 className="mt-6 text-2xl">
          {mode === "signin" ? "Return to the shadows" : mode === "signup" ? "Swear your oath" : "Reset your password"}
        </h1>

        <form onSubmit={submit} className="mt-5 space-y-3">
          {mode === "signup" ? (
            <label className="block text-sm">
              Display name
              <input name="display_name" required maxLength={40} autoComplete="nickname" className="field mt-1" />
            </label>
          ) : null}
          <label className="block text-sm">
            Email
            <input name="email" type="email" required autoComplete="email" className="field mt-1" />
          </label>
          {mode !== "forgot" ? (
            <label className="block text-sm">
              Password
              <input
                name="password"
                type="password"
                required
                minLength={8}
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
                className="field mt-1"
              />
            </label>
          ) : null}
          <Button type="submit" className="w-full" disabled={busy}>
            {mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : "Send reset link"}
          </Button>
        </form>

        {notice ? (
          <p role="status" className="mt-3 rounded-md border border-gold/40 bg-accent/40 p-3 text-sm">
            {notice}
          </p>
        ) : null}

        {mode !== "forgot" ? (
          <>
            <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
              <span className="h-px flex-1 bg-border" /> or <span className="h-px flex-1 bg-border" />
            </div>
            <button
              type="button"
              onClick={() => void google()}
              className="flex h-10 w-full items-center justify-center rounded-md border text-sm font-medium"
              style={{ backgroundColor: "#131314", borderColor: "#8E918F", color: "#E3E3E3", gap: 10, padding: "0 12px" }}
            >
              <svg aria-hidden="true" width="18" height="18" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
                <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
                <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
              </svg>
              Continue with Google
            </button>
          </>
        ) : null}

        <div className="mt-5 flex flex-wrap justify-between gap-2 text-sm text-muted-foreground">
          {mode === "signin" ? (
            <>
              <button type="button" className="underline hover:text-gold" onClick={() => setMode("signup")}>
                New here? Register
              </button>
              <button type="button" className="underline hover:text-gold" onClick={() => setMode("forgot")}>
                Forgot password?
              </button>
            </>
          ) : (
            <button type="button" className="underline hover:text-gold" onClick={() => setMode("signin")}>
              Back to sign in
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
