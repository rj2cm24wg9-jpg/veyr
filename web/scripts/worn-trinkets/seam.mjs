// Puts the worn trinkets and Smacko's look into the game: the exact lines for files that belong to other lanes, the model,
// and its register row.
//   node scripts/worn-trinkets/seam.mjs            shows whether the seam fits the files beside it
//   node scripts/worn-trinkets/seam.mjs --write    puts it in (the one step left when this work is merged)
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const web = new URL("../../", import.meta.url);
/** Each addition goes straight after its anchor, which stands once in its file. */
export const SEAM = [
  {
    file: "src/game/Game.ts",
    after: `import { weaponModel, shieldCode } from "./play/weapons";\n`,
    add: `import { TrinketWear } from "./play/worn-trinket";\n`,
  },
  {
    file: "src/game/Game.ts",
    after: `  let stowSocketGroup: THREE.Group | null = null;\n`,
    add: `  const trinketWear = new TrinketWear();\n`,
  },
  {
    // the end of the hero's pose, every frame, in both views
    file: "src/game/Game.ts",
    after: `    playerSkin?.sync();\n`,
    add: `    trinketWear.update(items, playerRig, playerSkin, dt, hands?.["right"] ?? null);\n`,
  },
  {
    file: "src/game/play/weapons.ts",
    after: `import { PLAY_ITEMS as ITEMS } from "../data/items.ts";\n`,
    add: `import { smacko } from "./smacko.ts";\n`,
  },
  {
    file: "src/game/play/weapons.ts",
    after: `export function weaponModel(id: string): THREE.Group {\n`,
    add: `  if (id === "wpn_smacko") return smacko(heldModels.hammer);\n`,
  },
  {
    file: "src/ui/icons.tsx",
    after: `import { PLAY_ITEMS as ITEMS, type Rarity } from "../game/data/items";\n`,
    add: `import { SmackoArt } from "./SmackoIcon";\n`,
  },
  {
    file: "src/ui/icons.tsx",
    after: `function art(id: string) {\n`,
    add: `  if (id === "wpn_smacko") return <SmackoArt />;\n`,
  },
];
/** Each model, where it waits, and its row in the asset register. */
export const MODELS = [
  { file: "shared_weapon_sword_smacko.glb", from: "./shared_weapon_sword_smacko.glb", row: `models/shared_weapon_sword_smacko.glb,this repository (web/scripts/worn-trinkets/make_smacko.py),project,Veyrmarch,2026-12-23,"Modelled and painted by script in Blender 5.3.0, 1216 tris; one 512 map (KTX2 ETC1S), Meshopt; no third-party source",y,"Held visual for wpn_smacko (Smacko). 0.96 m, grip 0.115 m up. Not on the Low tier (small version in smacko.ts)",hero_prop,yes,,near` },
];

/** A file's text with its additions. Throws when an anchor is missing or stands more than once; never half wired. */
export function wire(file, source, seam = SEAM) {
  let out = source;
  for (const { after, add } of seam.filter((s) => s.file === file)) {
    if (out.includes(add)) continue;
    const n = out.split(after).length - 1;
    if (n !== 1) throw new Error(`seam anchor stands ${n} times in ${file}: ${after.trim()}`);
    out = out.replace(after, () => after + add);
  }
  return out;
}

/** Shows whether a seam fits, or with --write puts it in. `from`: the folder its models wait in. */
export function run(seam, models, from) {
  const files = [...new Set(seam.map((s) => s.file))].map((f) => [f, readFileSync(new URL(f, web), "utf8")]);
  const wired = files.map(([f, s]) => [f, wire(f, s, seam)]); // every file must fit before any is written
  const register = new URL("../Docs/art/ASSET_REGISTER.csv", web);
  const rows = readFileSync(register, "utf8");
  const write = process.argv.includes("--write");
  if (write) {
    for (const [f, s] of wired) writeFileSync(new URL(f, web), s);
    for (const m of models) copyFileSync(new URL(m.from, from), new URL("public/models/" + m.file, web));
    const due = models.filter((m) => !rows.includes(m.file)).map((m) => m.row + "\n");
    if (due.length) writeFileSync(register, rows.replace(/\n*$/, "\n") + due.join(""));
  }
  console.log(write ? "wired" : `fits: ${seam.length} additions in ${files.length} files, ${models.length} models, ${models.length} register rows`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) run(SEAM, MODELS, import.meta.url);
