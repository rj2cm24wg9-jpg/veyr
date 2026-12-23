// Puts the looks of four boss gifts into the game (Bram's Thorn Maul and Heartwood Hatchet, Cookie's Blade and Pickaxe):
// the exact lines for files that belong to other lanes, the models, and their register rows.
//   node scripts/thorn-maul/seam.mjs            shows whether the seam fits the files beside it
//   node scripts/thorn-maul/seam.mjs --write    puts it in (the one step left when this work is merged)
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const web = new URL("../../", import.meta.url);
/** Each addition goes straight after its anchor, which stands once in its file. */
export const SEAM = [
  {
    file: "src/game/play/weapons.ts",
    after: `import { PLAY_ITEMS as ITEMS } from "../data/items.ts";\n`,
    add: `import { thornMaul } from "./thorn-maul.ts";\nimport { heartwoodHatchet } from "./heartwood-hatchet.ts";\nimport { cookieBlade, cookiePick } from "./cookie-gifts.ts";\n`,
  },
  {
    // the hand, the back, first person and Bram himself all come through here
    file: "src/game/play/weapons.ts",
    after: `export function weaponModel(id: string): THREE.Group {\n`,
    add: `  if (id === "wpn_bram_maul") return thornMaul(heldModels.hammer);\n  if (id === "wpn_heartwood_axe") return heartwoodHatchet(heldModels.hammer);\n  if (id === "wpn_cookie_blade") return cookieBlade(heldModels.hammer);\n  if (id === "wpn_cookie_pick") return cookiePick(heldModels.hammer);\n`,
  },
  {
    file: "src/ui/icons.tsx",
    after: `import { PLAY_ITEMS as ITEMS, type Rarity } from "../game/data/items";\n`,
    add: `import { ThornMaulArt } from "./ThornMaulIcon";\nimport { HeartwoodHatchetArt } from "./HeartwoodHatchetIcon";\nimport { CookieBladeArt, CookiePickArt } from "./CookieGiftIcons";\n`,
  },
  {
    file: "src/ui/icons.tsx",
    after: `function art(id: string) {\n`,
    add: `  if (id === "wpn_bram_maul") return <ThornMaulArt />;\n  if (id === "wpn_heartwood_axe") return <HeartwoodHatchetArt />;\n  if (id === "wpn_cookie_blade") return <CookieBladeArt />;\n  if (id === "wpn_cookie_pick") return <CookiePickArt />;\n`,
  },
];
/** Each model, where it waits, and its row in the asset register. */
export const MODELS = [
  { file: "shared_weapon_maul_thorn.glb", from: "./shared_weapon_maul_thorn.glb", row: `models/shared_weapon_maul_thorn.glb,https://polyyai.itch.io/3d-fantasy-weapons-pack-2,CC0-1.0,Polyy.AI,2026-12-19,"polyyfant2_20_petrified_root_cudgel.glb (Drive asset library) stood upright, haft slimmed and lengthened, reskinned from 5437 to 1470 tris, thorns added, moss calmed, colour and AO baked to one 512 map (KTX2 ETC1S), Meshopt; web/scripts/thorn-maul/make_thorn_maul.py",y,"Held visual for wpn_bram_maul (Bram's Thorn Maul). 0.95 m, grip 0.20 m up. Licence: CC0 LICENSE.txt in the pack, recorded in the Drive library's SESSION-D-ROUND2-LICENCES-final.md; AI-generated per the author. Not on the Low tier (small version in thorn-maul-low.ts)",hero_prop,yes,,near` },
  { file: "shared_weapon_hatchet_heartwood.glb", from: "../heartwood-hatchet/shared_weapon_hatchet_heartwood.glb", row: `models/shared_weapon_hatchet_heartwood.glb,https://polyyai.itch.io/3d-elven-weapons-pack,CC0-1.0,Polyy.AI,2026-12-19,"polyyelven_19_leaf_hand_axe.glb (Drive asset library) stood upright, haft slimmed, welded and decimated 3084 to 1500 tris, repainted as red heartwood, moss and iron; one 512 map (KTX2 ETC1S), Meshopt; web/scripts/heartwood-hatchet/make_heartwood_hatchet.py",y,"Held visual for wpn_heartwood_axe (Heartwood Hatchet). 0.84 m, grip 0.16 m up. Licence: CC0 LICENSE.txt in the pack, recorded in the Drive library's catalogue (D-R2-019); AI-generated per the author. Not on the Low tier (small version in heartwood-hatchet.ts)",hero_prop,yes,,near` },
  { file: "shared_weapon_sword_cookie.glb", from: "../cookie-gifts/shared_weapon_sword_cookie.glb", row: `models/shared_weapon_sword_cookie.glb,this repository (web/scripts/cookie-gifts/make_cookie_gifts.py),project,Veyrmarch,2026-12-23,"Modelled and painted by script in Blender 5.3.0, 1096 tris; one 512 map (KTX2 ETC1S), Meshopt; no third-party source",y,"Held visual for wpn_cookie_blade (Cookie's Blade). 1.12 m, grip 0.128 m up. Not on the Low tier (small version in cookie-gifts.ts)",hero_prop,yes,,near` },
  { file: "shared_tool_pickaxe_cookie.glb", from: "../cookie-gifts/shared_tool_pickaxe_cookie.glb", row: `models/shared_tool_pickaxe_cookie.glb,https://kaylousberg.itch.io/rpg-tools-bits,CC0-1.0,Kay Lousberg (KayKit),2026-12-19,"kaykittools_pickaxe.glb (Drive asset library) slimmed and resized, a clock gear and keyhole added to each cheek, repainted and baked; 508 to 1036 tris; one 512 map (KTX2 ETC1S), Meshopt; web/scripts/cookie-gifts/make_cookie_gifts.py",y,"Held visual for wpn_cookie_pick (Cookie's Pickaxe). 0.78 m, grip 0.12 m up. Licence: CC0 License.txt in the pack, recorded in the Drive library's catalogue (D-R2-476). Not on the Low tier (small version in cookie-gifts.ts)",hero_prop,yes,,near` },
];

/** A file's text with its additions. Throws when an anchor is missing or stands more than once; never half wired. */
export function wire(file, source) {
  let out = source;
  for (const { after, add } of SEAM.filter((s) => s.file === file)) {
    if (out.includes(add)) continue;
    const n = out.split(after).length - 1;
    if (n !== 1) throw new Error(`seam anchor stands ${n} times in ${file}: ${after.trim()}`);
    out = out.replace(after, () => after + add);
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const files = [...new Set(SEAM.map((s) => s.file))].map((f) => [f, readFileSync(new URL(f, web), "utf8")]);
  const wired = files.map(([f, s]) => [f, wire(f, s)]); // every file must fit before any is written
  const register = new URL("../Docs/art/ASSET_REGISTER.csv", web);
  const rows = readFileSync(register, "utf8");
  const write = process.argv.includes("--write");
  if (write) {
    for (const [f, s] of wired) writeFileSync(new URL(f, web), s);
    for (const m of MODELS) copyFileSync(new URL(m.from, import.meta.url), new URL("public/models/" + m.file, web));
    const due = MODELS.filter((m) => !rows.includes(m.file)).map((m) => m.row + "\n");
    if (due.length) writeFileSync(register, rows.replace(/\n*$/, "\n") + due.join(""));
  }
  console.log(write ? "wired" : `fits: ${SEAM.length} additions in ${files.length} files, ${MODELS.length} models, ${MODELS.length} register rows`);
}
