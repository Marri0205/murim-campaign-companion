import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { EmptyNote, Panel } from "@/components/murim/bits";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { activityQuery, storyQuery, type StoryEntry } from "@/lib/data";

function Chapter({ entry, isDm, onChange }: { entry: StoryEntry; isDm: boolean; onChange: () => Promise<unknown> }) {
  const [editing, setEditing] = useState(false);

  const update = async (patch: { title?: string; body?: string; published?: boolean }) => {
    const { error } = await supabase
      .from("story_entries")
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq("id", entry.id);
    if (error) toast.error(error.message);
    await onChange();
  };

  if (isDm && editing) {
    return (
      <li className="rounded-md border border-gold/40 bg-background/50 p-3">
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const title = String(f.get("title") ?? "").trim();
            if (!title) return;
            setEditing(false);
            void update({ title, body: String(f.get("body") ?? "") });
          }}
        >
          <input name="title" required maxLength={120} aria-label="Chapter title" defaultValue={entry.title} className="field" />
          <textarea name="body" aria-label="Chapter text" defaultValue={entry.body} rows={10} maxLength={20000} className="field h-auto py-2 leading-relaxed" />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm">
              Save chapter
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </form>
      </li>
    );
  }

  return (
    <li data-testid="chapter" className="rounded-md border border-border bg-background/50 p-4">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
        <h3 className="min-w-0 font-display text-lg text-gilded">{entry.title}</h3>
        {isDm ? (
          <span className={`shrink-0 rounded-sm px-1.5 py-0.5 text-xs ${entry.published ? "bg-primary text-primary-foreground" : "border border-border text-muted-foreground"}`}>
            {entry.published ? "Revealed to players" : "Draft"}
          </span>
        ) : null}
      </div>
      {entry.body ? <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{entry.body}</p> : null}
      {isDm ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button size="sm" variant={entry.published ? "outline" : "default"} onClick={() => void update({ published: !entry.published })}>
            {entry.published ? "Hide from players" : "Reveal to players"}
          </Button>
          <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
            Edit
          </Button>
          <Button
            size="icon"
            variant="ghost"
            aria-label={`Delete chapter ${entry.title}`}
            onClick={() => {
              if (window.confirm(`Delete "${entry.title}"?`)) void supabase.from("story_entries").delete().eq("id", entry.id).then(() => onChange());
            }}
          >
            <Trash2 />
          </Button>
        </div>
      ) : null}
    </li>
  );
}

/** The campaign's story: the Dungeon Master writes chapters and reveals them; players read what is revealed. */
export function StoryPanel({ campaignId, isDm }: { campaignId: string; isDm: boolean }) {
  const queryClient = useQueryClient();
  const story = useQuery(storyQuery(campaignId));
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["campaign", campaignId, "story"] });

  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const title = String(f.get("title") ?? "").trim();
    if (!title) return;
    const { error } = await supabase.from("story_entries").insert({ campaign_id: campaignId, title, body: String(f.get("body") ?? "") });
    if (error) toast.error(error.message);
    else form.reset();
    await refresh();
  };

  return (
    <Panel title={isDm ? "Story" : "The story so far"} hanzi="史" className="lg:col-span-2">
      {isDm ? <p className="mb-3 text-xs text-muted-foreground">Write the tale chapter by chapter. A chapter stays a private draft until you reveal it to the players.</p> : null}
      {story.data?.length === 0 ? <EmptyNote>{isDm ? "No chapters yet." : "Your Dungeon Master has not revealed any of the story yet."}</EmptyNote> : null}
      <ol className="space-y-3">
        {(story.data ?? []).map((entry) => (
          <Chapter key={entry.id} entry={entry} isDm={isDm} onChange={refresh} />
        ))}
      </ol>
      {isDm ? (
        <form onSubmit={add} className="mt-4 space-y-2 border-t border-border pt-4">
          <input name="title" required maxLength={120} aria-label="New chapter title" placeholder="Chapter title, e.g. The Night of Red Lanterns" className="field" />
          <textarea name="body" aria-label="New chapter text" placeholder="Tell what happens…" rows={6} maxLength={20000} className="field h-auto py-2 leading-relaxed" />
          <Button type="submit">Add chapter</Button>
        </form>
      ) : null}
    </Panel>
  );
}

/** Dungeon Master only: what players have added to their characters, newest first. */
export function ActivityPanel({ campaignId }: { campaignId: string }) {
  const activity = useQuery(activityQuery(campaignId));
  return (
    <Panel title="What players have added" hanzi="錄">
      <p className="mb-3 text-xs text-muted-foreground">Every item, technique, mastery, bond or faction a player adds shows up here and pops up on your screen, along with their dice rolls.</p>
      {activity.data?.length === 0 ? <EmptyNote>Nothing yet.</EmptyNote> : null}
      <ul className="space-y-1.5 text-sm">
        {(activity.data ?? []).map((a) => (
          <li key={a.id} data-testid="activity" className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-md bg-background/50 px-3 py-2">
            <p className="min-w-0">
              <span className="text-gold">{a.character_name}</span> {a.summary}
            </p>
            <time className="shrink-0 text-xs text-muted-foreground" dateTime={a.created_at}>
              {new Date(a.created_at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
            </time>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
