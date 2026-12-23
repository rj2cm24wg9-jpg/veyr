// Puts the three weapons forged at home into the game: the exact lines for files that belong to other lanes, the
// three models and their register rows. Independent of the other weapons' seams; any order, or alone.
//   node scripts/home-arms/seam.mjs            shows whether the seam fits the files beside it
//   node scripts/home-arms/seam.mjs --write    puts it in (the one step left when this work is merged)
import { fileURLToPath } from "node:url";
import { run } from "../worn-trinkets/seam.mjs";

export const SEAM = [
  {
    file: "src/game/play/weapons.ts",
    after: `import { PLAY_ITEMS as ITEMS } from "../data/items.ts";\n`,
    add: `import { homeAxe, homeBlade, homeSpear } from "./home-arms.ts";\n`,
  },
  {
    file: "src/game/play/weapons.ts",
    after: `export function weaponModel(id: string): THREE.Group {\n`,
    add: `  if (id === "wpn_home_forged_blade") return homeBlade(heldModels.hammer);\n  if (id === "wpn_home_forged_axe") return homeAxe(heldModels.hammer);\n  if (id === "wpn_home_tongspear") return homeSpear(heldModels.hammer);\n`,
  },
  {
    file: "src/ui/icons.tsx",
    after: `import { PLAY_ITEMS as ITEMS, type Rarity } from "../game/data/items";\n`,
    add: `import { EmberTipArt, HearthforgedArt, RivetedAxeArt } from "./HomeArmsIcons";\n`,
  },
  {
    file: "src/ui/icons.tsx",
    after: `function art(id: string) {\n`,
    add: `  if (id === "wpn_home_forged_blade") return <HearthforgedArt />;\n  if (id === "wpn_home_forged_axe") return <RivetedAxeArt />;\n  if (id === "wpn_home_tongspear") return <EmberTipArt />;\n`,
  },
  // the hotbar knew only the town's items: nothing made at home could be put on it, or show on the back
  { file: "src/game/systems/hotbar.ts", after: `import { `, add: `PLAY_ITEMS as ` },
];
const row = (file, tris, what) => `models/${file},this repository (web/scripts/home-arms/make_home_arms.py),project,Veyrmarch,2026-12-23,"Modelled and painted by script in Blender 5.3.0, ${tris} tris; one 512 map (KTX2 ETC1S), Meshopt; no third-party source",y,"${what}. Not on the Low tier (small version in home-arms.ts)",hero_prop,yes,,near`;
export const MODELS = [
  ["sword_hearthforged", 944, "Held visual for wpn_home_forged_blade (Hearthforged Blade). 1.045 m, grip 0.105 m up"],
  ["axe_riveted", 1480, "Held visual for wpn_home_forged_axe (Riveted War Axe). 0.86 m, grip 0.2 m up"],
  ["spear_embertip", 920, "Held visual for wpn_home_tongspear (Ember-Tip Spear). 1.93 m, grip 0.35 m up"],
].map(([name, tris, what]) => { const file = `shared_weapon_${name}.glb`; return { file, from: `./${file}`, row: row(file, tris, what) }; });

if (process.argv[1] === fileURLToPath(import.meta.url)) run(SEAM, MODELS, import.meta.url);
