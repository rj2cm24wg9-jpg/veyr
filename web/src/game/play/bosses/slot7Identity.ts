import type { BossDef } from "../../data/bosses.ts";

export const SLOT7_PROPOSAL = {
  name: "The Reedbound Herald",
  title: "The marsh answers its herald.",
  theme: "A masked marsh watcher who calls drowned attendants and wakes the water.",
  region: "Mire interior before the Keep approach",
  zone: "mire",
  x: 13,
  z: -129,
  model: "/models/adv_rogue_hooded.glb",
  tint: 0x8fd7b4,
  thrustColor: 0xffba58,
  poolColor: 0xc9ff54,
  phases: ["", "Silent Watch", "The Drowned Answer", "High Water"],
  enrage: "Flood Crest",
  thrust: "Reed thrust — guard or parry",
  pool: "Flood pool — keep moving",
  victory: "Herald defeated — proposal preview, no loot",
  drop: { id: "trophy_slot7_herald_reed", name: "Herald’s Reed" },
} as const;

export const SLOT7_PREVIEW = {
  id: "slot7", name: SLOT7_PROPOSAL.name + " (PROPOSAL)", title: SLOT7_PROPOSAL.title,
  zone: SLOT7_PROPOSAL.zone, x: SLOT7_PROPOSAL.x, z: SLOT7_PROPOSAL.z, r: 12, reach: 26,
  hp: 1300, scale: 0.6, xp: 0, crowns: 0, rewards: [], flag: "slot7", music: "mire",
} satisfies BossDef;
