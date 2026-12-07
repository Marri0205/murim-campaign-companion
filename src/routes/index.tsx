import { createFileRoute, Link } from "@tanstack/react-router";

import hero from "@/assets/hero-murim.jpg";
import { Seal } from "@/components/murim/brand";
import { GAMES } from "@/lib/games";
import { LEVELING_GUIDE } from "@/lib/leveling";

const DESCRIPTION =
  "D&D 5e-style tabletop games in one place: Murim, One Piece, Dragon Ball, Transformers and D&D 5e. Character sheets, special abilities, training, maps, campaigns and solo play.";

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
  ["戲", "Five games, each its own world", "Murim, One Piece, Dragon Ball, Transformers and D&D 5e, with their own races, stats, power systems and look. All free.", "/characters"],
  ["體", "5e character sheets", "Ability scores and modifiers, saving throws, skills grouped under their stat, proficiency, Armor Class, hit dice and speed.", "/characters"],
  ["技", "Each game's own powers", "Ki arts in Murim, Haki and Stamina in One Piece, Ki in Dragon Ball, Energon in Transformers, and spells only in D&D 5e.", "/characters"],
  ["練", "Training and mastery", "Practise with intent to grow a mastery and earn EXP. Gear, languages and ideals are gained as you play.", "/characters"],
  ["戰", "Live campaigns", "Join with an invite code. Health, rolls and the map reach the whole table at once.", "/campaigns"],
  ["圖", "World maps", "One map per world with famous places, tokens the party moves, and hidden things found by a good roll.", "/campaigns"],
  ["主", "Dungeon Master tools", "Edit stats, grant rewards, run combat, write the story, place NPCs with their own loot, and see every roll.", "/campaigns"],
  ["靈", "AI helper", "Generates maps, NPCs, loot and an opening story that places each character where they begin.", "/campaigns"],
  ["獨", "Solo play", "No table tonight? An AI Dungeon Master runs an adventure for one character with the solo pass.", "/solo"],
  ["創", "Your own game", "Build a custom game with your own stats and ranks for free, and keep it private to your campaigns.", "/systems"],
  ["骰", "5e dice", "Advantage, disadvantage, saves, skill checks and criticals, with carried weight counted in.", "/characters"],
  ["友", "Friends and messages", "Add friends by code, message them and game creators, and go ghost when you want quiet.", "/messages"],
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

      <section className="mx-auto max-w-6xl px-5 pb-14 sm:px-8">
        <h2 className="text-center text-sm uppercase tracking-[0.3em] text-gold">How you grow stronger in each game</h2>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {GAMES.map((g) => {
            const guide = LEVELING_GUIDE[g.theme];
            return guide ? (
              <li key={g.theme} className="panel p-5">
                <p className="text-xs uppercase tracking-widest text-muted-foreground">{g.label}</p>
                <h3 className="mt-1 text-lg text-gold">{guide.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{guide.body}</p>
              </li>
            ) : null;
          })}
        </ul>
        <p className="mt-6 text-center text-sm text-muted-foreground">
          In every game the Dungeon Master can set the exact amount a character needs for their next step.
        </p>
      </section>

      <section className="mx-auto max-w-6xl px-5 pb-20 sm:px-8">
        <h2 className="text-center text-sm uppercase tracking-[0.3em] text-gold">Everything at the table</h2>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(([hanzi, title, body, to]) => (
            <li key={title}>
              <Link to={to} className="panel block h-full p-5 transition-colors hover:border-gold/60">
                <span aria-hidden="true" className="font-hanzi text-4xl text-crimson">
                  {hanzi}
                </span>
                <h3 className="mt-2 text-lg">{title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{body}</p>
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-8 text-center text-sm text-muted-foreground">
          Not sure where something is?{" "}
          <Link to="/help" className="text-gold underline-offset-4 hover:underline">
            Open the help page
          </Link>
          .
        </p>
      </section>
    </main>
  );
}
