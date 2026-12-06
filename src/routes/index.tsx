import { createFileRoute, Link } from "@tanstack/react-router";

import hero from "@/assets/hero-murim.jpg";
import { Seal } from "@/components/murim/brand";
import { GAMES } from "@/lib/games";

const DESCRIPTION =
  "D&D 5e-style tabletop games in one place: Murim, One Piece, Dragon Ball and Transformers, each with its own stats and look. Play live with your Dungeon Master.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "DND Plus — Tabletop RPG Companion" },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: "DND Plus" },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const FEATURES = [
  ["境", "Twelve realms", "Rise from Third-Rate Warrior to King of Assassins, four stages at a time."],
  ["氣", "HP and Ki", "Living bars that track every wound and every technique you unleash."],
  ["影", "Shadow army", "Extract the fallen, summon them with Ki and command your legion."],
  ["骰", "5e dice", "Advantage, disadvantage, ability checks and criticals, shared with the table."],
  ["令", "Missions and atlas", "Contracts, sects and forbidden places, revealed by your Dungeon Master."],
  ["戰", "Live campaigns", "Join with an invite code. Every change reaches the whole table at once."],
] as const;

function Index() {
  return (
    <main>
      <section className="relative isolate overflow-hidden">
        <img
          src={hero}
          alt="A hooded assassin on a temple roof beneath a crimson moon, shadow soldiers rising behind him"
          width={1792}
          height={1008}
          fetchPriority="high"
          className="absolute inset-0 -z-10 size-full object-cover object-[30%_top]"
        />
        <div className="absolute inset-0 -z-10 bg-linear-to-b from-background/30 via-background/40 to-background" />
        <div className="mx-auto flex min-h-[88vh] max-w-6xl flex-col justify-end px-5 pb-16 pt-24 sm:px-8">
          <div className="flex items-center gap-3">
            <Seal />
            <p className="font-display text-sm uppercase tracking-[0.3em] text-gold">Five games, one table</p>
          </div>
          <h1 className="mt-4 max-w-3xl text-4xl font-bold leading-tight sm:text-6xl">
            <span className="text-gilded">DND</span> Plus
          </h1>
          <p className="mt-4 max-w-xl text-lg text-foreground/85">
            The companion for your table, played with D&D 5e rules. Pick a game, forge a character and roll with your
            party live.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              to="/characters"
              className="rounded-md bg-primary px-6 py-3 font-display text-sm uppercase tracking-widest text-primary-foreground shadow-(--shadow-ember) transition-colors hover:bg-primary/85"
            >
              Start playing
            </Link>
            <Link
              to="/campaigns"
              className="rounded-md border border-gold/50 bg-background/50 px-6 py-3 font-display text-sm uppercase tracking-widest text-gold backdrop-blur-sm transition-colors hover:bg-accent"
            >
              Join a campaign
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 pb-14 sm:px-8">
        <h2 className="text-center text-sm uppercase tracking-[0.3em] text-gold">Choose your game</h2>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {GAMES.map((g) => (
            <li key={g.theme}>
              <Link to="/characters" search={{ game: g.theme }} className="panel block h-full p-5 transition-colors hover:border-gold/60">
                <span aria-hidden="true" className="font-hanzi text-4xl text-crimson">
                  {g.glyph}
                </span>
                <h3 className="mt-2 text-lg">{g.label}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{g.tagline}</p>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="mx-auto max-w-6xl px-5 pb-20 sm:px-8">
        <h2 className="text-center text-sm uppercase tracking-[0.3em] text-gold">Everything at the table</h2>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(([hanzi, title, body]) => (
            <li key={title} className="panel p-5">
              <span aria-hidden="true" className="font-hanzi text-4xl text-crimson">
                {hanzi}
              </span>
              <h3 className="mt-2 text-lg">{title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{body}</p>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
