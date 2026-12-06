import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Sparkles, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { EmptyNote, Panel } from "@/components/murim/bits";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { generateWorld } from "@/lib/ai.functions";
import { npcsQuery } from "@/lib/data";

/** Dungeon Master only: the campaign's NPCs with their private thoughts and secrets. */
export function NpcPanel({ campaignId }: { campaignId: string }) {
  const queryClient = useQueryClient();
  const npcs = useQuery(npcsQuery(campaignId));
  const generate = useServerFn(generateWorld);
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["campaign", campaignId] });

  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const get = (k: string) => String(f.get(k) ?? "").trim();
    if (!get("name")) return;
    const { error } = await supabase.from("npcs").insert({
      campaign_id: campaignId,
      name: get("name"),
      role: get("role"),
      personality: get("personality"),
      thoughts: get("thoughts"),
      secret: get("secret"),
    });
    if (error) toast.error(error.message);
    else form.reset();
    await refresh();
  };

  const invent = async () => {
    setBusy(true);
    try {
      const result = await generate({ data: { campaignId, kind: "npcs", prompt } });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const { error } = await supabase.from("npcs").insert(
        result.world.npcs.map((n) => ({ campaign_id: campaignId, name: n.name, role: n.role, personality: n.personality, thoughts: n.thoughts, secret: n.secret })),
      );
      if (error) toast.error(error.message);
      else toast.success(`${result.world.npcs.length} NPCs added`);
    } finally {
      setBusy(false);
      await refresh();
    }
  };

  return (
    <Panel title="NPCs" hanzi="人">
      <p className="mb-3 text-xs text-muted-foreground">Only you can see this list. Place NPCs on the map from the Map tab.</p>
      <div className="mb-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
        <input
          aria-label="Describe the NPCs for the AI"
          placeholder="Optional: who do you need? e.g. rival assassins of the Black Lotus"
          className="field"
          maxLength={600}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
        />
        <Button variant="secondary" disabled={busy} onClick={() => void invent()}>
          <Sparkles /> {busy ? "Inventing NPCs…" : "Generate NPCs with AI"}
        </Button>
      </div>

      {npcs.data?.length === 0 ? <EmptyNote>No NPCs yet.</EmptyNote> : null}
      <ul className="grid gap-2 lg:grid-cols-2">
        {(npcs.data ?? []).map((n) => (
          <li key={n.id} className="rounded-md border border-border bg-background/50 p-3">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
              <div className="min-w-0">
                <p className="truncate font-display">{n.name}</p>
                <p className="truncate text-xs text-gold">{n.role}</p>
              </div>
              <Button
                size="icon"
                variant="ghost"
                aria-label={`Delete ${n.name}`}
                onClick={() => void supabase.from("npcs").delete().eq("id", n.id).then(() => refresh())}
              >
                <Trash2 />
              </Button>
            </div>
            {n.personality ? <p className="mt-2 text-sm text-muted-foreground">{n.personality}</p> : null}
            {n.thoughts ? <p className="mt-2 border-l-2 border-violet pl-2 text-sm italic">“{n.thoughts}”</p> : null}
            {n.secret ? (
              <p className="mt-2 text-xs">
                <span className="text-crimson">Secret:</span> {n.secret}
              </p>
            ) : null}
          </li>
        ))}
      </ul>

      <form onSubmit={add} className="mt-4 grid gap-2 border-t border-border pt-4 sm:grid-cols-2">
        <input name="name" required aria-label="NPC name" placeholder="Name" className="field" />
        <input name="role" aria-label="NPC role" placeholder="Role" className="field" />
        <input name="personality" aria-label="NPC personality" placeholder="Personality" className="field sm:col-span-2" />
        <input name="thoughts" aria-label="NPC thoughts" placeholder="What are they thinking?" className="field" />
        <input name="secret" aria-label="NPC secret" placeholder="Secret" className="field" />
        <Button type="submit" className="sm:col-span-2">
          Add NPC
        </Button>
      </form>
    </Panel>
  );
}
