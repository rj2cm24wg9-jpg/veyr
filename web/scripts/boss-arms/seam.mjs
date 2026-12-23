// Puts Stevie's Flipper and Finlay's Longsword into the game: the exact lines for files that belong to other lanes, the
// two models and their register rows. Independent of the trinkets' seam; either can go in first, or alone.
//   node scripts/boss-arms/seam.mjs            shows whether the seam fits the files beside it
//   node scripts/boss-arms/seam.mjs --write    puts it in (the one step left when this work is merged)
import { fileURLToPath } from "node:url";
import { run } from "../worn-trinkets/seam.mjs";

export const SEAM = [
  {
    file: "src/game/play/weapons.ts",
    after: `import { PLAY_ITEMS as ITEMS } from "../data/items.ts";\n`,
    add: `import { finlayLongsword, stevieFlipper } from "./boss-arms.ts";\n`,
  },
  {
    file: "src/game/play/weapons.ts",
    after: `export function weaponModel(id: string): THREE.Group {\n`,
    add: `  if (id === "wpn_stevie_flipper") return stevieFlipper(heldModels.hammer);\n  if (id === "wpn_finlay_longsword") return finlayLongsword(heldModels.hammer);\n`,
  },
  {
    file: "src/ui/icons.tsx",
    after: `import { PLAY_ITEMS as ITEMS, type Rarity } from "../game/data/items";\n`,
    add: `import { FlipperArt, LongswordArt } from "./BossArmsIcons";\n`,
  },
  {
    file: "src/ui/icons.tsx",
    after: `function art(id: string) {\n`,
    add: `  if (id === "wpn_stevie_flipper") return <FlipperArt />;\n  if (id === "wpn_finlay_longsword") return <LongswordArt />;\n`,
  },
];
const row = (file, tris, what) => `models/${file},this repository (web/scripts/boss-arms/make_boss_arms.py),project,Veyrmarch,2026-12-23,"Modelled and painted by script in Blender 5.3.0, ${tris} tris; one 512 map (KTX2 ETC1S), Meshopt; no third-party source",y,"${what}. Not on the Low tier (small version in boss-arms.ts)",hero_prop,yes,,near`;
export const MODELS = [
  { file: "shared_weapon_mace_flipper.glb", from: "./shared_weapon_mace_flipper.glb", row: row("shared_weapon_mace_flipper.glb", 820, "Held visual for wpn_stevie_flipper (Stevie's Flipper), in Stevie's hand too. 1.05 m, grip 0.17 m up") },
  { file: "shared_weapon_greatsword_finlay.glb", from: "./shared_weapon_greatsword_finlay.glb", row: row("shared_weapon_greatsword_finlay.glb", 1264, "Held visual for wpn_finlay_longsword (Finlay's Longsword), in Finlay's hand too. 1.52 m, grip 0.235 m up") },
];

if (process.argv[1] === fileURLToPath(import.meta.url)) run(SEAM, MODELS, import.meta.url);
