import type { BossDef } from "../../data/bosses";

export const SLOT3_PROPOSAL = {
  name: "The Kingsroad Sentinel",
  title: "A blade bars the road.",
  phases: ["", "Stand your ground", "Call to arms", "Last watch"],
  enrage: "Desperate stand",
  sweep: "Road sweep!",
  rupture: "Ground rupture!",
  victory: "Sentinel defeated · preview (no loot)",
  model: "/models/adv_knight.glb",
  tint: 0xd3a162,
  sweepColor: 0xffa23f,
  ruptureColor: 0xf25029,
} as const;

export const SLOT3_PREVIEW: BossDef = {
  id: "slot3_preview", name: SLOT3_PROPOSAL.name, title: SLOT3_PROPOSAL.title,
  zone: "kingdom", x: 60, z: 132, r: 13, reach: 28, hp: 660, scale: 0.60,
  rewards: [], xp: 0, crowns: 0, flag: "slot3_preview", music: "kingdom",
};
