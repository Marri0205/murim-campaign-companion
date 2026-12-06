// The games built into DND Plus. Each has a look (tokens under [data-game] in src/styles.css)
// and, except Murim, a built-in row in game_systems carrying its stats, bars and ranks.
export const GAMES = [
  { theme: "murim", label: "Murim", glyph: "影", tagline: "Assassins, cultivation realms and shadow armies." },
  { theme: "onepiece", label: "One Piece", glyph: "☠", tagline: "Pirate crews, Devil Fruits and Haki on the Grand Line." },
  { theme: "dragonball", label: "Dragon Ball", glyph: "★", tagline: "Power levels, transformations and Ki blasts." },
  { theme: "transformers", label: "Transformers", glyph: "⬢", tagline: "Robots in disguise fighting for Energon." },
  { theme: "dnd5e", label: "D&D 5e", glyph: "⚔", tagline: "Classic fifth-edition fantasy with the six abilities." },
] as const;
