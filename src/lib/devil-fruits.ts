// Devil Fruits a Dungeon Master can grant in One Piece, each with the moves its eater learns at once.
// Fruits and move names follow the original series; stamina costs and damage dice are this game's own.
import type { Technique } from "@/lib/game";

type Move = readonly [name: string, stamina: number, damage: string, description: string];
export type DevilFruit = { name: string; kind: "Paramecia" | "Zoan" | "Logia"; moves: readonly Move[] };

export const DEVIL_FRUITS: readonly DevilFruit[] = [
  { name: "Gomu Gomu no Mi", kind: "Paramecia", moves: [["Gomu Gomu no Pistol", 2, "1d8", "A stretching punch."], ["Gomu Gomu no Gatling", 4, "3d6", "A storm of rubber fists."], ["Gomu Gomu no Bazooka", 5, "4d6", "Both palms slam the target away."]] },
  { name: "Bara Bara no Mi", kind: "Paramecia", moves: [["Bara Bara Ho", 2, "1d8", "A detached fist fired like a cannonball."], ["Bara Bara Festival", 4, "2d8", "The body splits into flying pieces."]] },
  { name: "Hana Hana no Mi", kind: "Paramecia", moves: [["Seis Fleur", 3, "", "Six arms sprout to hold a target."], ["Clutch", 4, "2d8", "Sprouted arms bend the target backward."], ["Gigantesco Mano", 7, "4d8", "Giant limbs made of many arms."]] },
  { name: "Ope Ope no Mi", kind: "Paramecia", moves: [["Room", 3, "", "A sphere in which the user controls everything."], ["Shambles", 4, "", "Swaps the places of things inside the Room."], ["Gamma Knife", 8, "5d8", "A blade of energy that destroys organs."]] },
  { name: "Gura Gura no Mi", kind: "Paramecia", moves: [["Gekishin", 6, "4d8", "A quake-charged punch."], ["Kaishin", 7, "5d8", "Cracks the air and sends shockwaves."], ["Shima Yurashi", 9, "6d10", "Tilts the land and sea themselves."]] },
  { name: "Mera Mera no Mi", kind: "Logia", moves: [["Higan", 3, "2d6", "Bullets of flame from the fingertips."], ["Enjomo", 4, "2d8", "A ring of fire around the user."], ["Hiken", 5, "4d6", "A fist of fire."]] },
  { name: "Suna Suna no Mi", kind: "Logia", moves: [["Sables", 4, "2d8", "A sandstorm."], ["Desert Spada", 5, "3d8", "A blade of sand that splits the ground."], ["Ground Seco", 7, "4d8", "Dries out everything the hand touches."]] },
  { name: "Goro Goro no Mi", kind: "Logia", moves: [["Vari", 3, "2d6", "A discharge of lightning."], ["Sango", 4, "3d6", "A wide lightning strike."], ["El Thor", 8, "6d8", "A pillar of lightning from above."]] },
  { name: "Hie Hie no Mi", kind: "Logia", moves: [["Ice Saber", 3, "2d6", "A blade of ice."], ["Partisan", 4, "3d6", "Spears of ice."], ["Ice Age", 8, "5d8", "Freezes the surroundings solid."]] },
  { name: "Pika Pika no Mi", kind: "Logia", moves: [["Yata no Kagami", 3, "", "Travels as reflected light."], ["Ama no Murakumo", 4, "3d6", "A sword of light."], ["Yasakani no Magatama", 6, "5d6", "A rain of light bullets."]] },
  { name: "Magu Magu no Mi", kind: "Logia", moves: [["Dai Funka", 6, "5d6", "A fist of magma."], ["Inugami Guren", 7, "5d8", "A magma hound."], ["Meigo", 8, "6d8", "A magma claw thrust."]] },
  { name: "Yami Yami no Mi", kind: "Logia", moves: [["Liberation", 4, "2d8", "Expels what the darkness swallowed."], ["Kurouzu", 5, "2d8", "Pulls a target in and cancels their fruit."], ["Black Hole", 6, "4d8", "Darkness that swallows everything."]] },
];

export function findDevilFruit(name: string) {
  const wanted = name.trim().toLowerCase();
  return DEVIL_FRUITS.find((f) => f.name.toLowerCase() === wanted);
}

/**
 * The moves a character has after gaining a Devil Fruit: the fruit's own moves are added at once,
 * and the moves of any fruit it had before are removed. An unlisted fruit adds none; the Dungeon Master writes them.
 */
export function withDevilFruit(techniques: readonly Technique[], fruitName: string, newId: () => string): Technique[] {
  const kept = techniques.filter((t) => !t.fruit);
  const fruit = findDevilFruit(fruitName);
  if (!fruit) return kept;
  return [...kept, ...fruit.moves.map(([name, kiCost, damage, description]) => ({ id: newId(), name, description, kiCost, damage, fruit: fruit.name }))];
}
