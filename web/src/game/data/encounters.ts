/**
 * Living-world encounters: unscripted meetings that make the roads feel walked — an
 * abandoned cart, a wounded traveller, toll-keepers, a pedlar who is only there some
 * days, a pilgrim lost after dark, a messenger who never arrived. Data only; the
 * rules live in systems/encounters.ts and the wiring in Game.ts (buildInteracts).
 * Single-player worlds only, like FINDS; progress is kept with the codex (codex.en).
 */
import type { ZoneId } from "./zones.ts";

export type EncounterKind = "cart" | "traveller" | "toll" | "pedlar" | "pilgrim" | "messenger";
export type EncounterWhen = "any" | "night" | "day";

export type EncounterDef = {
  id: string;
  /** shown in the talk panel header */
  name: string;
  role: string;
  kind: EncounterKind;
  zone: ZoneId;
  /** zone-local coords, like FINDS */
  x: number;
  z: number;
  when?: EncounterWhen;
  /** 1-in-N days this one shows up (the pedlar); omitted = always there */
  chanceDays?: number;
  /** the interact prompt */
  label: string;
  /** what the talk panel shows */
  lines: string[];
  /** item the encounter needs from you (the traveller: a bandage) */
  need?: string;
  /** shown instead when you do not have it */
  needLines?: string[];
  /** crowns the encounter demands (the toll) */
  toll?: number;
  /** what you get when it resolves well */
  reward?: [string, number][];
};

export const ENCOUNTERS: EncounterDef[] = [
  {
    id: "e_cart",
    name: "Abandoned Cart", role: "Giant Forest road",
    kind: "cart", zone: "over", x: 40, z: 90,
    label: "Search the abandoned cart",
    lines: [
      "A carter's wagon, tipped on its side, one wheel still turning in the wind. The horse is gone; the harness is cut, not broken.",
      "Under the seat, wrapped in oilcloth: a strongbox the thieves missed, and a note in a careful hand. \"If you find this, the road took my horse and my nerve. Take the coin. Spend it better than I did.\"",
    ],
    reward: [["coin_crown", 20], ["mat_leather", 2], ["cons_bandage", 1]],
  },
  {
    id: "e_traveller",
    name: "Wounded Traveller", role: "Kingsroad",
    kind: "traveller", zone: "kingdom", x: -60, z: 40,
    label: "Help the wounded traveller",
    need: "cons_bandage",
    lines: [
      "You bind the cut properly, the way the field surgeons taught. He breathes out for the first time since you arrived.",
      "\"A tax-collector's strongbox went off a cart south of here, where the road dips. I saw the men bury it in a hurry. Yours, if you dig.\" He presses coin and a draught into your hands and limps on toward Harrenvale.",
    ],
    needLines: [
      "A traveller sits against the mile-stone, pressing a bloodied cloth to his leg. \"Bandage,\" he manages. \"I have coin, if you have a bandage.\"",
      "You have no bandage to spare. He nods — he understands — and settles back to wait for someone who does.",
    ],
    reward: [["coin_crown", 35], ["cons_draught", 1]],
  },
  {
    id: "e_toll",
    name: "Toll-Keepers", role: "Kingsroad",
    kind: "toll", zone: "kingdom", x: 60, z: -100,
    toll: 25,
    label: "Face the toll-keepers",
    lines: [
      "\"Road tax,\" the bigger one says, not bothering to stand. \"Twenty-five crowns, and the Kingsroad is yours. The Castellan's road, the Castellan's price.\" He is lying about the Castellan. They both know you know.",
      "The coin changes hands. They step aside, already bored, already watching the road behind you for the next traveller.",
    ],
    reward: [],
  },
  {
    id: "e_pedlar",
    name: "Wandering Pedlar", role: "Blackwood",
    kind: "pedlar", zone: "hunt", x: 20, z: -60,
    chanceDays: 3,
    label: "Trade with the wandering pedlar",
    lines: [
      "\"Blackwood's quiet today,\" the pedlar says, as if the forest were a neighbour. \"Quiet is when the hounds hunt. Keep your blade loose.\"",
      "He presses a draught into your hand — \"for the road, on the house, because you stopped\" — and is gone between the trees before you can answer.",
    ],
    reward: [["cons_draught", 1]],
  },
  {
    id: "e_pilgrim",
    name: "Lost Pilgrim", role: "The Dark Mire",
    kind: "pilgrim", zone: "mire", x: -60, z: -40,
    when: "night",
    label: "Guide the lost pilgrim",
    lines: [
      "A pilgrim stands knee-deep in black water, holding his lantern high, turning in slow circles. \"Drear,\" he says. \"I was told Drear. The bells, they said. Follow the bells.\"",
      "You point him to the boardwalks and the lit planks, and he presses thirty crowns into your hand. \"For the road,\" he says, and is gone into the dark, humming a hymn to a drowned saint.",
    ],
    reward: [["coin_crown", 30]],
  },
  {
    id: "e_messenger",
    name: "Dead Messenger", role: "The Undead Wasteland",
    kind: "messenger", zone: "waste", x: 0, z: -100,
    label: "Search the dead messenger",
    lines: [
      "A messenger of the March, dead in the ash, his satchel still sealed. The letter inside is addressed to the Castellan, in a hand that shakes: \"The dead do not rest. Do not send more men. Send a priest, or send no one.\"",
      "You take his pay-purse and the last rites from his belt. Someone should carry them home. It may as well be you.",
    ],
    reward: [["coin_crown", 40], ["cons_last_rites", 1]],
  },
];

/** The toll-keepers, when you cannot pay. */
export const TOLL_FIGHT = ["\"No coin? Then the road takes its price in steel.\"", "\"Boys. Earn your supper.\""];

export const ENCOUNTERS_BY_ID: Record<string, EncounterDef> = Object.fromEntries(ENCOUNTERS.map((e) => [e.id, e]));
