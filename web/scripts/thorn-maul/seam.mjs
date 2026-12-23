// Puts Bram's Thorn Maul into the game: the exact lines for files that belong to other lanes, the model, and its register row.
//   node scripts/thorn-maul/seam.mjs            shows whether the seam fits the files beside it
//   node scripts/thorn-maul/seam.mjs --write    puts it in (the one step left when this work is merged)
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const web = new URL("../../", import.meta.url);
export const MODEL = "shared_weapon_maul_thorn.glb";
/** Each addition goes straight after its anchor, which stands once in its file. */
export const SEAM = [
  {
    file: "src/game/play/weapons.ts",
    after: `import { PLAY_ITEMS as ITEMS } from "../data/items.ts";\n`,
    add: `import { thornMaul } from "./thorn-maul.ts";\n`,
  },
  {
    // the hand, the back, first person and Bram himself all come through here
    file: "src/game/play/weapons.ts",
    after: `export function weaponModel(id: string): THREE.Group {\n`,
    add: `  if (id === "wpn_bram_maul") return thornMaul(heldModels.hammer);\n`,
  },
  {
    file: "src/ui/icons.tsx",
    after: `import { PLAY_ITEMS as ITEMS, type Rarity } from "../game/data/items";\n`,
    add: `import { ThornMaulArt } from "./ThornMaulIcon";\n`,
  },
  {
    file: "src/ui/icons.tsx",
    after: `function art(id: string) {\n  switch (id) {\n`,
    add: `    case "wpn_bram_maul":\n      return <ThornMaulArt />;\n`,
  },
];
export const ROW = `models/${MODEL},https://polyyai.itch.io/3d-fantasy-weapons-pack-2,CC0-1.0,Polyy.AI,2026-12-19,"polyyfant2_20_petrified_root_cudgel.glb (Drive asset library) stood upright, haft slimmed and lengthened, reskinned from 5437 to 1470 tris, thorns added, moss calmed, colour and AO baked to one 512 map (KTX2 ETC1S), Meshopt; web/scripts/thorn-maul/make_thorn_maul.py",y,"Held visual for wpn_bram_maul (Bram's Thorn Maul). 0.95 m, grip 0.20 m up. Licence: CC0 LICENSE.txt in the pack, recorded in the Drive library's SESSION-D-ROUND2-LICENCES-final.md; AI-generated per the author. Not on the Low tier (small version in thorn-maul-low.ts)",hero_prop,yes,,near`;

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
    copyFileSync(new URL(MODEL, import.meta.url), new URL("public/models/" + MODEL, web));
    if (!rows.includes(MODEL)) writeFileSync(register, rows.replace(/\n*$/, "\n") + ROW + "\n");
  }
  console.log(write ? "wired" : `fits: ${SEAM.length} additions in ${files.length} files, one model, one register row`);
}
