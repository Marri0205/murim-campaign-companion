import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Check, Ghost, Send, UserPlus, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { EmptyNote, Panel, RouteError, RouteNotFound } from "@/components/murim/bits";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useUser } from "@/hooks/use-user";
import { supabase } from "@/integrations/supabase/client";
import { contactsQuery, myRolesQuery, socialSettingsQuery, soloGrantsQuery, threadQuery, type Contact } from "@/lib/data";
import { createSoloCode, setSoloGrant } from "@/lib/solo-access.functions";

export const Route = createFileRoute("/_authenticated/messages")({
  head: () => ({
    meta: [
      { title: "Messages — DND Plus" },
      { name: "description", content: "Message your friends, game creators and the owner." },
      { property: "og:title", content: "Messages — DND Plus" },
      { property: "og:description", content: "Message your friends, game creators and the owner." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  validateSearch: (search: Record<string, unknown>): { with?: string } => (typeof search["with"] === "string" ? { with: search["with"] } : {}),
  component: MessagesPage,
  errorComponent: RouteError,
  notFoundComponent: () => <RouteNotFound what="Page" />,
});

const FRIEND_RESULT: Record<string, string> = {
  requested: "Friend request sent",
  accepted: "You are now friends",
  already: "You are already friends",
  pending: "You already sent this person a request",
  self: "That is your own code",
  not_found: "No one has that friend code",
};

function tag(c: Contact) {
  if (c.is_owner) return "Owner";
  if (c.relation === "friend") return c.online ? "Online" : "Friend";
  if (c.is_creator) return "Creator";
  if (c.relation === "outgoing") return "Request sent";
  return "";
}

function Privacy() {
  const user = useUser();
  const queryClient = useQueryClient();
  const settings = useQuery(socialSettingsQuery(user.id));
  const s = settings.data;

  const set = async (patch: { show_online?: boolean; ghost_mode?: boolean }) => {
    const { error } = await supabase.from("social_settings").update(patch).eq("user_id", user.id);
    if (error) toast.error(error.message);
    await queryClient.invalidateQueries({ queryKey: ["social-settings"] });
  };

  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const { data, error } = await supabase.rpc("request_friend", { _code: String(new FormData(form).get("code") ?? "") });
    if (error) {
      toast.error(error.message);
      return;
    }
    form.reset();
    const message = FRIEND_RESULT[data] ?? "Done";
    if (data === "requested" || data === "accepted") toast.success(message);
    else toast.error(message);
    await queryClient.invalidateQueries({ queryKey: ["contacts"] });
  };

  return (
    <Panel title="Friends and privacy" hanzi="友">
      <form onSubmit={add} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        <input name="code" required maxLength={12} aria-label="Friend code" placeholder="A friend's code" autoComplete="off" className="field uppercase" />
        <Button type="submit" variant="secondary">
          <UserPlus /> Add
        </Button>
      </form>
      <p className="mt-2 text-xs text-muted-foreground">
        Your friend code: <span className="font-display tracking-widest text-gold" data-testid="friend-code">{s?.friend_code ?? "…"}</span>. Share it with
        people you want as friends.
      </p>
      <div className="mt-4 space-y-3 border-t border-border pt-4">
        <label className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 text-sm">
          <span className="min-w-0">
            Friends can see when I'm online
            <span className="block text-xs text-muted-foreground">Only accepted friends ever see this. Nobody else does.</span>
          </span>
          <Switch checked={s?.show_online ?? true} disabled={!s} onCheckedChange={(v) => void set({ show_online: v })} aria-label="Friends can see when I'm online" />
        </label>
        <label className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 text-sm">
          <span className="min-w-0">
            <Ghost aria-hidden="true" className="mr-1 inline size-4 text-violet" />
            Ghost mode
            <span className="block text-xs text-muted-foreground">You look offline to everyone. Messages still arrive quietly for when you want to talk.</span>
          </span>
          <Switch checked={s?.ghost_mode ?? false} disabled={!s} onCheckedChange={(v) => void set({ ghost_mode: v })} aria-label="Ghost mode" />
        </label>
      </div>
    </Panel>
  );
}

function OwnerTools() {
  const make = useServerFn(createSoloCode);
  const [code, setCode] = useState<string | null>(null);
  const create = async () => {
    const result = await make();
    if (result.ok) setCode(result.code);
    else toast.error(result.error);
  };
  return (
    <Panel title="Owner: free solo play" hanzi="主">
      <p className="text-sm text-muted-foreground">
        Admins pay for solo play like everyone else unless you say otherwise. Give an admin a one-time solo code, or open their conversation and
        approve them yourself.
      </p>
      <Button className="mt-3" variant="secondary" onClick={() => void create()}>
        Create a one-time solo code
      </Button>
      {code ? (
        <p className="mt-3 text-sm">
          New code: <span className="select-all font-display tracking-widest text-gold" data-testid="new-solo-code">{code}</span>
          <span className="block text-xs text-muted-foreground">Copy it now. It is shown only once and works for one admin.</span>
        </p>
      ) : null}
    </Panel>
  );
}

function Thread({ other, isOwner }: { other: Contact; isOwner: boolean }) {
  const user = useUser();
  const queryClient = useQueryClient();
  const thread = useQuery({ ...threadQuery(user.id, other.user_id), refetchInterval: 5000 });
  const grants = useQuery({ ...soloGrantsQuery(), enabled: isOwner });
  const grant = useServerFn(setSoloGrant);
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const messages = thread.data ?? [];
  const unread = messages.filter((m) => m.recipient_id === user.id && !m.read_at).length;
  const free = (grants.data ?? []).some((g) => g.user_id === other.user_id);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);
  useEffect(() => {
    if (unread === 0) return;
    void supabase.rpc("mark_messages_read", { _from: other.user_id }).then(() => queryClient.invalidateQueries({ queryKey: ["contacts"] }));
  }, [unread, other.user_id, queryClient]);

  const send = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    setText("");
    const { error } = await supabase.from("messages").insert({ sender_id: user.id, recipient_id: other.user_id, body });
    if (error) {
      setText(body);
      toast.error("That message could not be sent.");
      return;
    }
    await Promise.all([queryClient.invalidateQueries({ queryKey: ["thread", other.user_id] }), queryClient.invalidateQueries({ queryKey: ["contacts"] })]);
  };

  const approve = async (allowed: boolean) => {
    const result = await grant({ data: { userId: other.user_id, allowed } });
    if (!result.ok) toast.error(result.error ?? "That could not be saved.");
    else toast.success(allowed ? `${other.display_name} can now play solo for free` : `Free solo play removed for ${other.display_name}`);
    await queryClient.invalidateQueries({ queryKey: ["solo-grants"] });
  };

  return (
    <section className="panel flex min-h-[60vh] flex-col p-3 sm:p-4" aria-label={`Conversation with ${other.display_name}`}>
      <header className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 border-b border-border pb-3">
        <Button asChild size="icon" variant="ghost" className="lg:hidden">
          <Link to="/messages" aria-label="Back to all conversations">
            <ArrowLeft />
          </Link>
        </Button>
        <div className="min-w-0 lg:col-span-2">
          <h2 className="truncate text-lg">{other.display_name}</h2>
          <p className="truncate text-xs text-muted-foreground">{tag(other) || "Conversation"}</p>
        </div>
        {isOwner ? (
          <Button size="sm" variant={free ? "outline" : "secondary"} className="col-span-3 lg:col-span-3" onClick={() => void approve(!free)}>
            {free ? "Remove free solo play" : "Approve free solo play"}
          </Button>
        ) : null}
      </header>
      <div className="flex-1 space-y-2 overflow-y-auto py-3" role="log" aria-live="polite">
        {messages.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">No messages yet. Say hello.</p> : null}
        {messages.map((m) => (
          <div key={m.id} className={m.sender_id === user.id ? "flex justify-end" : "flex justify-start"}>
            <p className={`max-w-[85%] whitespace-pre-wrap break-words rounded-lg px-3 py-2 text-sm ${m.sender_id === user.id ? "bg-primary text-primary-foreground" : "border border-border bg-background/60"}`}>
              {m.body}
            </p>
          </div>
        ))}
        <div ref={end} />
      </div>
      {other.can_message ? (
        <form onSubmit={send} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 border-t border-border pt-3">
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} aria-label="Message" placeholder={`Message ${other.display_name}`} className="field" />
          <Button type="submit" disabled={!text.trim()} aria-label="Send">
            <Send />
          </Button>
        </form>
      ) : (
        <p className="border-t border-border pt-3 text-sm text-muted-foreground">You can message this person once you are friends.</p>
      )}
    </section>
  );
}

function MessagesPage() {
  const user = useUser();
  const queryClient = useQueryClient();
  const search = Route.useSearch();
  const contacts = useQuery({ ...contactsQuery(), refetchInterval: 15_000 });
  const roles = useQuery(myRolesQuery(user.id));
  const isOwner = roles.data?.includes("owner") === true;
  const isAdmin = roles.data?.includes("admin") === true;
  const all = [...(contacts.data ?? [])].sort((a, b) => (b.last_at ?? "").localeCompare(a.last_at ?? "") || a.display_name.localeCompare(b.display_name));
  const incoming = all.filter((c) => c.relation === "incoming");
  const listed = all.filter((c) => c.relation !== "incoming");
  const open = all.find((c) => c.user_id === search.with);

  const answer = async (c: Contact, accept: boolean) => {
    if (!c.friendship_id) return;
    const { error } = accept
      ? await supabase.rpc("accept_friend", { _id: c.friendship_id })
      : await supabase.from("friendships").delete().eq("id", c.friendship_id);
    if (error) toast.error(error.message);
    await queryClient.invalidateQueries({ queryKey: ["contacts"] });
  };

  return (
    <div className="space-y-4">
      <div className={open ? "hidden lg:block" : ""}>
        <h1 className="text-2xl text-gilded sm:text-3xl">Messages</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Talk privately with your friends and with the makers of public games.{" "}
          {isOwner ? "Admins can write to you here." : isAdmin ? "As an admin you can also write to the owner." : "Only admins can write to the owner."}
        </p>
      </div>
      <div className="grid gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <div className={`space-y-4 ${open ? "hidden lg:block" : ""}`}>
          {incoming.length > 0 ? (
            <Panel title="Friend requests" hanzi="請">
              <ul className="space-y-2">
                {incoming.map((c) => (
                  <li key={c.user_id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                    <span className="truncate text-sm">{c.display_name}</span>
                    <span className="flex gap-1">
                      <Button size="icon" variant="secondary" aria-label={`Accept ${c.display_name}`} onClick={() => void answer(c, true)}>
                        <Check />
                      </Button>
                      <Button size="icon" variant="ghost" aria-label={`Decline ${c.display_name}`} onClick={() => void answer(c, false)}>
                        <X />
                      </Button>
                    </span>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}
          <Panel title="People" hanzi="信">
            {listed.length === 0 ? (
              <EmptyNote>No one here yet. Add a friend with their friend code below.</EmptyNote>
            ) : (
              <ul className="-mx-1 space-y-1">
                {listed.map((c) => (
                  <li key={c.user_id}>
                    <Link
                      to="/messages"
                      search={{ with: c.user_id }}
                      className={`grid min-h-12 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-md px-2 py-2 transition-colors hover:bg-accent/60 ${open?.user_id === c.user_id ? "bg-accent" : ""}`}
                    >
                      <span
                        aria-hidden="true"
                        className={`size-2.5 shrink-0 rounded-full ${c.online ? "bg-gold" : "border border-border"}`}
                      />
                      <span className="min-w-0">
                        <span className="block truncate text-sm">{c.display_name}</span>
                        <span className="block truncate text-xs text-muted-foreground">{tag(c)}</span>
                      </span>
                      {c.unread > 0 ? (
                        <span className="rounded-full bg-primary px-1.5 text-xs font-semibold text-primary-foreground" aria-label={`${c.unread} new`}>
                          {c.unread}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Privacy />
          {isOwner ? <OwnerTools /> : null}
        </div>
        {open ? (
          <Thread key={open.user_id} other={open} isOwner={isOwner} />
        ) : (
          <div className="hidden lg:block">
            <EmptyNote>Pick someone on the left to read or write messages.</EmptyNote>
          </div>
        )}
      </div>
    </div>
  );
}
