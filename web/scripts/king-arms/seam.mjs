// Puts the Soulbreaker Pickaxe and the Crownbreaker Axe into the game: the exact lines for files that belong to other lanes, the
// two models and their register rows. Independent of the other weapons' seams; any order, or alone.
//   node scripts/king-arms/seam.mjs            shows whether the seam fits the files beside it
//   node scripts/king-arms/seam.mjs --write    puts it in (the one step left when this work is merged)
import { fileURLToPath } from "node:url";
import { run } from "../worn-trinkets/seam.mjs";

export const SEAM = [
  {
    file: "src/game/play/weapons.ts",
    after: `import { PLAY_ITEMS as ITEMS } from "../data/items.ts";\n`,
    add: `import { crownbreakerAxe, soulbreakerPick } from "./king-arms.ts";\n`,
  },
  {
    file: "src/game/play/weapons.ts",
    after: `export function weaponModel(id: string): THREE.Group {\n`,
    add: `  if (id === "wpn_soulbreaker_pick") return soulbreakerPick(heldModels.hammer);\n  if (id === "wpn_crownbreaker_axe") return crownbreakerAxe(heldModels.hammer);\n`,
  },
  {
    file: "src/ui/icons.tsx",
    after: `import { PLAY_ITEMS as ITEMS, type Rarity } from "../game/data/items";\n`,
    add: `import { CrownbreakerArt, SoulbreakerArt } from "./KingArmsIcons";\n`,
  },
  {
    file: "src/ui/icons.tsx",
    after: `function art(id: string) {\n`,
    add: `  if (id === "wpn_soulbreaker_pick") return <SoulbreakerArt />;\n  if (id === "wpn_crownbreaker_axe") return <CrownbreakerArt />;\n`,
  },
];
const row = (file, tris, what) => `models/${file},this repository (web/scripts/king-arms/make_king_arms.py),project,Veyrmarch,2026-12-23,"Modelled and painted by script in Blender 5.3.0, ${tris} tris; one 512 map (KTX2 ETC1S), Meshopt; no third-party source",y,"${what}. Not on the Low tier (small version in king-arms.ts)",hero_prop,yes,,near`;
export const MODELS = [
  { file: "shared_tool_pickaxe_soulbreaker.glb", from: "./shared_tool_pickaxe_soulbreaker.glb", row: row("shared_tool_pickaxe_soulbreaker.glb", 1144, "Held visual for wpn_soulbreaker_pick (Soulbreaker Pickaxe). 0.82 m, grip 0.17 m up") },
  { file: "shared_weapon_axe_crownbreaker.glb", from: "./shared_weapon_axe_crownbreaker.glb", row: row("shared_weapon_axe_crownbreaker.glb", 1204, "Held visual for wpn_crownbreaker_axe (Crownbreaker Axe). 0.985 m, grip 0.23 m up") },
];

if (process.argv[1] === fileURLToPath(import.meta.url)) run(SEAM, MODELS, import.meta.url);
