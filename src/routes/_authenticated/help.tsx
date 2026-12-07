import { createFileRoute, Link } from "@tanstack/react-router";

import { Panel } from "@/components/murim/bits";

export const Route = createFileRoute("/_authenticated/help")({
  head: () => ({
    meta: [
      { title: "Help — DND Plus" },
      { name: "description", content: "What everything in DND Plus is and how to get there." },
      { property: "og:title", content: "Help — DND Plus" },
      { property: "og:description", content: "What everything in DND Plus is and how to get there." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: HelpPage,
});

type Topic = { name: string; what: string; where: string };
const SECTIONS: { title: string; hanzi: string; to: "/characters" | "/campaigns" | "/solo" | "/systems" | "/messages"; open: string; topics: Topic[] }[] = [
  {
    title: "Characters",
    hanzi: "名",
    to: "/characters",
    open: "Open Characters",
    topics: [
      { name: "Games", what: "Murim, One Piece, Dragon Ball, Transformers and D&D 5e are separate worlds. A character belongs to one game and can only enter campaigns of that game.", where: "Characters, then the tabs across the top." },
      { name: "New character", what: "Random builds one for you; Customise lets you pick race, height, weight and stats. In Murim you pick one or more classes and start as a nameless warrior in no faction.", where: "Characters, then New character." },
      { name: "Core", what: "Health and energy bars, rank, Prestige (how widely strangers know and admire the character), Armor Class, initiative, hit dice, speed, ability scores with their modifiers, saving throws, skills grouped under their stat, and identity.", where: "Open a character: the Core tab." },
      { name: "Biography", what: "Backstory, personality, ideals, flaws and motivations, written by the player.", where: "Open a character: the Biography tab." },
      { name: "Health", what: "Permanent injuries and scars, status effects, buffs and debuffs, and whether the character is alive. Players add their own injuries and effects and the Dungeon Master sees them in the activity log. At 0 health you roll death saves as in fifth edition; only the Dungeon Master decides whether a character has died, and a dead character is frozen until the Dungeon Master brings it back.", where: "Open a character: the Health tab." },
      { name: "Portrait and details", what: "A picture of the character, age, birthday, gender, the traits of their race, titles earned and achievements. Every picture is checked before it is shown: an inappropriate one is refused and repeat offences are banned for a day, then a week, and longer each time; pornography is a week, then a year, then for life.", where: "Open a character: the Core tab, at the bottom." },
      { name: "Powers", what: "Each game names this tab after its own energy: Ki arts in Murim, Haki & Stamina in One Piece, Ki in Dragon Ball, Energon in Transformers, and Spells only in D&D 5e. Level, attack bonus and save DC sit on top, then every ability. Using one spends that game's energy and rolls its damage.", where: "Open a character: the second tab." },
      { name: "Weapons", what: "The weapons a character carries, each with its damage dice and how well it is mastered, and the kinds of weapon the character has trained with. Striking with a weapon or equipping it builds its mastery.", where: "Open a character: the Weapons tab." },
      { name: "Training", what: "Levelling up in the game's own way, practising anything to build a mastery, and what the character has learned to use (armor, tools, languages). Training always gives a little toward the next step, more for more repetitions. In a campaign the Dungeon Master sets what a session is worth, can give an amount of their own, or can let the AI decide; in solo play the AI Dungeon Master decides.", where: "Open a character: the Training tab." },
      { name: "Inventory", what: "Money, gear, treasures, body weight and carried weight. Heavy loads lower rolls. Equipping an item starts a mastery in it.", where: "Open a character: the Inventory tab." },
      { name: "Bonds", what: "How NPCs feel about the character and their standing with factions.", where: "Open a character: the Bonds tab." },
      { name: "Fighting", what: "Record a fight and how hard it was: Easy, Even, Hard, Deadly or Legendary, each giving more toward the next step in the game's own measure. Other deeds such as quests and discoveries are rewarded here too, and the list shows everything gained. Only the Dungeon Master sees and sets the basic amounts for a campaign (Dungeon Master dashboard: Rewards, or the Fighting tab) and can give an amount of their own for any single fight or deed. A character in no campaign has its standards set once by its player at the start, after which they cannot be changed, and in solo play the AI Dungeon Master decides what is gained. Inside a campaign the Dungeon Master records fights and rewards. The overall power and progress show above every tab and on each character card.", where: "Open a character: the Fighting tab." },
      { name: "Dice", what: "Any dice, stat checks, saving throws and skill checks with advantage or disadvantage.", where: "Open a character: the Dice tab." },
    ],
  },
  {
    title: "Campaigns",
    hanzi: "戰",
    to: "/campaigns",
    open: "Open Campaigns",
    topics: [
      { name: "Join", what: "Type the invite code your Dungeon Master gave you, then add a character of the campaign's game.", where: "Campaigns, then Join with an invite code." },
      { name: "Start one", what: "Pick the game, name the campaign and you become its Dungeon Master.", where: "Campaigns, then Start a campaign." },
      { name: "Room", what: "The shared map, party, missions, places, story and everyone's rolls, live.", where: "Campaigns, then Enter room." },
      { name: "Dungeon Master dashboard", what: "Edit any character, grant rewards, run combat, paint the map, place NPCs and hidden things, write the story and ask the AI helper for maps, NPCs, loot or an opening.", where: "Campaigns, then Dungeon Master dashboard." },
      { name: "Delete", what: "Only the Dungeon Master can delete a campaign. Everyone in it gets a notice at the top of their screen and keeps their characters.", where: "Campaigns, then Delete campaign on your own campaign." },
    ],
  },
  {
    title: "Solo play",
    hanzi: "獨",
    to: "/solo",
    open: "Open Solo play",
    topics: [
      { name: "AI Dungeon Master", what: "An adventure for one character, up to 60 turns a day. It needs the solo pass; admins need a solo code or the owner's approval.", where: "Solo play, then pick a character." },
    ],
  },
  {
    title: "Custom games",
    hanzi: "創",
    to: "/systems",
    open: "Open Custom games",
    topics: [
      { name: "Your own game", what: "Make a game with your own stats, bars and ranks. Private games are free; making one public is a monthly plan, shown before you pay.", where: "Custom games (Games on a phone)." },
    ],
  },
  {
    title: "Messages",
    hanzi: "友",
    to: "/messages",
    open: "Open Messages",
    topics: [
      { name: "Friends and messages", what: "Share your friend code, accept requests and write to friends and game creators. Admins can write to the site owner.", where: "The speech bubble at the top right." },
      { name: "Privacy", what: "Choose whether friends see you online. Ghost mode hides you while messages still arrive.", where: "Messages, then Privacy." },
      { name: "Notices", what: "News from the site, such as a campaign being deleted, shows at the top of every page until you dismiss it.", where: "Top of any page." },
    ],
  },
];

function HelpPage() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl text-gilded sm:text-3xl">Help</h1>
        <p className="mt-1 text-sm text-muted-foreground">What each thing is and how to get there.</p>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {SECTIONS.map((s) => (
          <Panel
            key={s.title}
            title={s.title}
            hanzi={s.hanzi}
            action={
              <Link to={s.to} className="text-sm text-gold underline-offset-4 hover:underline">
                {s.open}
              </Link>
            }
          >
            <dl className="space-y-3">
              {s.topics.map((t) => (
                <div key={t.name}>
                  <dt className="font-display">{t.name}</dt>
                  <dd className="text-sm text-muted-foreground">{t.what}</dd>
                  <dd className="mt-0.5 text-xs text-gold">Where: {t.where}</dd>
                </div>
              ))}
            </dl>
          </Panel>
        ))}
      </div>
    </div>
  );
}
