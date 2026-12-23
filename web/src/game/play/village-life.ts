import type { Clip } from "../engine/crowd.ts";

/**
 * What Hearthfen's background villagers do with their day, as data: who hoes which bed, who sweeps where, who winds
 * the well and feeds the hens, who mends the rail, who weaves, who stows the wagon, and who stands talking to whom. Read by play/crowd.ts.
 *
 * It is scenery. Nobody here produces, trades or stores anything, nobody is saved or sent to other players, and no
 * line of theirs says anything about the story: quests and lore belong to the named people (play/npcs.ts).
 * Three-free, so it runs under `node --test`.
 */

export type JobStop = {
  x: number;
  z: number;
  /** seconds spent here; 0 is a corner to walk round */
  wait: number;
  /** what they do while here (default: stand) */
  clip?: Clip;
  /** yaw to face while here (0 looks along +z) */
  face?: number;
  /** what they say to a passer-by while at this; the job's own lines otherwise */
  say?: string[];
};

export type Job = {
  id: string;
  cut: "tunic" | "dress" | "cloak";
  /** how they walk between stops: empty handed or with a basket */
  gait: "walk" | "carry";
  stops: JobStop[];
  /** two people talking take turns: 0 speaks first, 1 answers */
  turn?: 0 | 1;
  /** what they say to a passer-by */
  lines: string[];
};

/** Most visible first: the Low tier takes only the first six, so those line the walk from the south gate to Tanic. */
export const HEARTHFEN_LIFE: Job[] = [
  { id: "stall-sweeper", cut: "dress", gait: "walk", lines: ["Mind the wet boards.", "Good day to you."],
    stops: [{ x: 2.6, z: -5.2, wait: 14, clip: "sweep", face: 1.2 }, { x: 2.2, z: -2.4, wait: 11, clip: "sweep", face: 2.2 }, { x: 0.4, z: -9.4, wait: 9, clip: "sweep", face: 0.4 }] },
  { id: "gossip-a", cut: "tunic", gait: "walk", turn: 0, lines: ["Well met.", "Come far, have you?"],
    stops: [{ x: 4.4, z: -14.2, wait: 26, clip: "talk", face: -1.04 }, { x: 7.2, z: -16.6, wait: 0 }, { x: 6.63, z: -17.58, wait: 34, clip: "hammer", face: -1.75, say: ["This rail's seen some horses.", "Mind your fingers. I do.", "Nearly sound again."] }, { x: 7.2, z: -16.6, wait: 0 }] },
  { id: "gossip-b", cut: "dress", gait: "walk", turn: 1, lines: ["Oh, hello there.", "Don't let us keep you."],
    stops: [{ x: 3.2, z: -13.5, wait: 26, clip: "talk", face: Math.PI - 1.04 }, { x: 2.2, z: -10.6, wait: 0 }, { x: 3.8, z: -9.5, wait: 34, clip: "weave", face: -0.4, say: ["Good withy, this. It'll last.", "Every basket here's one of mine.", "Hello. Don't mind my hands."] }, { x: 2.2, z: -10.6, wait: 0 }] },
  { id: "well-carrier", cut: "dress", gait: "carry", lines: ["Mind yourself, this is heavy.", "Good day."],
    stops: [{ x: -5.26, z: -6.37, wait: 15, clip: "draw", face: Math.PI - 0.52, say: ["Cold and clean, this well.", "Longer rope every summer."] }, { x: -5.6, z: -4.7, wait: 0 }, { x: -8.3, z: -4.4, wait: 18, clip: "feed", face: -1.75, say: ["There's enough for all of you.", "Mind the brown one, she pecks."] }, { x: -0.6, z: -1, wait: 0 }, { x: 1.6, z: 6.2, wait: 0 }, { x: 5.2, z: 6.6, wait: 0 }, { x: 5.25, z: 9.6, wait: 9, clip: "stow", face: -Math.PI / 2, say: ["For the horses, this.", "Good day."] }, { x: 5.2, z: 6.6, wait: 0 }, { x: 1.6, z: 6.2, wait: 0 }, { x: -0.6, z: -1, wait: 0 }, { x: -5.6, z: -4.7, wait: 0 }] },
  { id: "south-bed", cut: "tunic", gait: "walk", lines: ["These beds won't weed themselves.", "Morning's work, this."],
    stops: [{ x: -13.2, z: -20.4, wait: 16, clip: "hoe", face: -2.6 }, { x: -15.8, z: -20.3, wait: 14, clip: "hoe", face: 2.8 }] },
  { id: "road-walker", cut: "tunic", gait: "carry", lines: ["Can't stop, sorry.", "Fair road today."],
    stops: [{ x: -2.23, z: -21.53, wait: 14, clip: "stow", face: -1.29, say: ["Half of it still to unload.", "Mind your back, I say. Mine's gone."] }, { x: 1.2, z: -12, wait: 0 }, { x: 0.8, z: -1, wait: 0 }, { x: 8.5, z: -0.9, wait: 0 }, { x: 24, z: -1.9, wait: 9, clip: "stow", face: Math.PI, say: ["Off with the next cart, this lot.", "Fair road today."] }, { x: 8.5, z: -0.9, wait: 0 }, { x: 0.8, z: -1, wait: 0 }, { x: 1.2, z: -12, wait: 0 }] },
  { id: "west-bed", cut: "tunic", gait: "walk", lines: ["Good soil, this side.", "Well met."],
    stops: [{ x: -19.4, z: 4.6, wait: 15, clip: "hoe", face: -1.4 }, { x: -19.4, z: 7.4, wait: 15, clip: "hoe", face: -1.8 }] },
  { id: "bell-a", cut: "cloak", gait: "walk", turn: 1, lines: ["Hm? Oh. Good day.", "My knees say rain."],
    stops: [{ x: -1.6, z: 3.8, wait: 60, clip: "talk", face: 0.5 }] },
  { id: "bell-b", cut: "tunic", gait: "walk", turn: 0, lines: ["Good to see a new face.", "Well met."],
    stops: [{ x: -0.8, z: 5.3, wait: 60, clip: "talk", face: 0.5 - Math.PI }] },
  { id: "smithy-sweeper", cut: "tunic", gait: "walk", lines: ["Ash gets everywhere.", "Watch the sparks."],
    stops: [{ x: 8.3, z: 5.2, wait: 13, clip: "sweep", face: 0.9 }, { x: 6.4, z: 11.4, wait: 11, clip: "sweep", face: 1.9 }] },
  { id: "east-bed", cut: "dress", gait: "walk", lines: ["Cabbages again this year.", "Good day."],
    stops: [{ x: 15.6, z: 14.2, wait: 15, clip: "hoe", face: 0.5 }, { x: 17.6, z: 14.2, wait: 14, clip: "hoe", face: -0.2 }] },
  { id: "lane-carrier", cut: "dress", gait: "carry", lines: ["Nearly home with it.", "Hello there."],
    stops: [{ x: -10, z: 0.5, wait: 0 }, { x: -14.6, z: 4.4, wait: 7, face: -1.6 }, { x: -10, z: 0.5, wait: 0 }, { x: -1, z: -0.6, wait: 0 }, { x: 3.4, z: -2.8, wait: 7, face: 1.8 }, { x: -1, z: -0.6, wait: 0 }] },
  { id: "north-walker", cut: "tunic", gait: "walk", lines: ["Off to the north gate.", "Well met."],
    stops: [{ x: 1, z: 25, wait: 6, face: 0 }, { x: 0.8, z: 14, wait: 0 }, { x: 0.6, z: 2, wait: 5, face: 2.4 }, { x: 0.8, z: 14, wait: 0 }] },
  { id: "bench-a", cut: "dress", gait: "walk", turn: 0, lines: ["Lovely light, this time of day.", "Good day."],
    stops: [{ x: 1.8, z: 17.6, wait: 60, clip: "talk", face: -1.3 }] },
  { id: "bench-b", cut: "cloak", gait: "walk", turn: 1, lines: ["Go steady.", "Good day to you."],
    stops: [{ x: 0.2, z: 18, wait: 60, clip: "talk", face: -1.3 + Math.PI }] },
  { id: "gate-sweeper", cut: "tunic", gait: "walk", lines: ["Leaves. Always leaves.", "Good day."],
    stops: [{ x: 0, z: 22.4, wait: 13, clip: "sweep", face: 1 }, { x: 2.4, z: 20.6, wait: 12, clip: "sweep", face: -1 }] },
];

/** Cloth, skin and hair that belong to Painted Dusk: bone, moss, copper, gold, violet, madder, woad and umber. */
export const CLOTH = [0xb5a688, 0x626c4a, 0x94603f, 0xa08244, 0x625d6e, 0x7e4c42, 0x566a70, 0x8c7558];
export const TROUSERS = [0x54483a, 0x665642, 0x464b3e, 0x77644a, 0x544b5a];
export const SKINS = [0xd0ab8c, 0xbd9070, 0xa87656, 0x85583e, 0xc89e80];
export const HAIRS = [0x4a3426, 0x7a5230, 0x2a2118, 0xa88452, 0xb8b0a4, 0x6a3a22];

/** The `i`th person's colours. Eight people in a row all wear a different top. */
export function outfit(i: number, start: number, cut: "tunic" | "dress" | "cloak") {
  const n = i + (start % 97);
  const top = CLOTH[(n * 3) % CLOTH.length];
  return {
    top,
    // a skirt is a second cloth colour, trousers are plain
    bottom: cut === "dress" ? CLOTH[(n * 3 + 5) % CLOTH.length] : TROUSERS[(n * 2) % TROUSERS.length],
    skin: SKINS[(n * 3) % SKINS.length],
    hair: HAIRS[(n * 5) % HAIRS.length],
  };
}

/** What the named people call out as you come by, before you stop to talk. Plain greetings; no quest or story news. */
export const HAILS: Record<string, string[]> = {
  tanic: ["Good to see you up and about.", "Come over, if you've a moment."],
  mara: ["Mind the sparks.", "With you in a moment."],
  penn: ["Slow and quiet by the hives.", "Good day to you."],
  bramble: ["Keep to the road after dark.", "All quiet."],
  sera: ["Quiet feet, now.", "Good hunting."],
  corrin: ["Have a look, no harm in looking.", "Fair prices today."],
  child1: ["Can't catch me!", "You're it!"],
  child2: ["Wait for me!", "Not fair!"],
  v1: ["Well met.", "Good day to you."],
  v2: ["Fine day for the garden.", "Hello there."],
  v3: ["Go steady.", "Sit a while, if you like."],
};

/** seconds before the same person greets you again */
export const HAIL_REST = 50;
