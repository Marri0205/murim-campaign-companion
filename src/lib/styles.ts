// What can be mastered in each game beyond a single weapon: its own fighting styles, kinds of armor and kinds of weapon.
// Each list belongs to one game and is true to it; a custom game has none, so anything can be typed there.
import type { MasteryKind } from "@/lib/growth";

type Lists = { style: readonly string[]; armor: readonly string[]; weapon: readonly string[] };

const MASTERABLE: Record<string, Lists> = {
  murim: {
    style: ["Sword arts", "Saber arts", "Spear arts", "Staff arts", "Fist arts", "Palm arts", "Leg arts", "Finger arts", "Hidden weapon arts", "Poison arts", "Lightness skill", "Assassination arts"],
    armor: ["Cloth robes", "Leather armor", "Lamellar armor", "Chain armor", "Silk inner armor", "Iron bracers"],
    weapon: ["Straight sword", "Saber", "Spear", "Staff", "Dagger", "Bow", "Throwing needles", "Iron fan", "Whip", "Chain sickle"],
  },
  onepiece: {
    style: ["One-Sword Style", "Two-Sword Style", "Three-Sword Style", "Black Leg Style", "Fish-Man Karate", "Fish-Man Jujutsu", "Rokushiki", "Okama Kenpo", "Sniping", "Art of Weather", "Electro", "Ryusoken", "Hasshoken"],
    armor: ["Pirate coat", "Marine coat", "Leather vest", "Steel breastplate", "Samurai armor", "Shield"],
    weapon: ["Katana", "Cutlass", "Flintlock pistol", "Rifle", "Slingshot", "Bo staff", "Spear", "Axe", "Kanabo", "Cannon"],
  },
  dragonball: {
    style: ["Turtle School", "Crane School", "Demon Clan style", "Saiyan style", "Namekian style", "Frieza Force combat", "Galactic Patrol style", "Swordsmanship"],
    armor: ["Turtle School gi", "Weighted training clothes", "Saiyan battle armor", "Frieza Force battle armor", "Weighted cape and turban", "Galactic Patrol suit"],
    weapon: ["Power Pole", "Sword", "Blaster", "Staff"],
  },
  transformers: {
    style: ["Metallikato", "Circuit-Su", "Crystalocution", "Diffusion", "Gladiator combat", "Marksmanship", "Aerial combat", "Wrecker brawling"],
    armor: ["Standard plating", "Reinforced plating", "Heavy armor plating", "Energy shield", "Cloaking armor", "Apex Armor"],
    weapon: ["Ion blaster", "Fusion cannon", "Null ray", "Energon sword", "Energon axe", "Photon rifle", "Missile launcher", "Riot cannon", "Energo-mace", "Shoulder cannon"],
  },
  dnd5e: {
    style: ["Archery", "Defense", "Dueling", "Great Weapon Fighting", "Protection", "Two-Weapon Fighting"],
    armor: ["Padded", "Leather", "Studded leather", "Hide", "Chain shirt", "Scale mail", "Breastplate", "Half plate", "Ring mail", "Chain mail", "Splint", "Plate", "Shield"],
    weapon: ["Club", "Dagger", "Quarterstaff", "Spear", "Shortbow", "Light crossbow", "Longsword", "Shortsword", "Rapier", "Greatsword", "Battleaxe", "Warhammer", "Longbow", "Heavy crossbow"],
  },
};

/** The game's own fighting styles, armor or weapons to pick from; empty for a custom game or for plain skills. */
export function masterable(theme: string | null | undefined, kind: MasteryKind): readonly string[] {
  if (kind === "skill") return [];
  return MASTERABLE[theme ?? "murim"]?.[kind] ?? [];
}
