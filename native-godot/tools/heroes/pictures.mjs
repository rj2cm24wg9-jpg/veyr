// How Godot is to compress the people's pictures: written into the .import file beside each, once Godot has made one.
//   node pictures.mjs        then import again
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const art = resolve(dirname(fileURLToPath(import.meta.url)), "../../art");
let changed = 0;
for (const dir of ["heroes", "held"].filter((d) => existsSync(resolve(art, d)))) for (const f of readdirSync(resolve(art, dir)).filter((f) => f.endsWith(".webp.import"))) {   // the other folders under art are other people's
  const file = resolve(art, dir, f), what = f.split(".")[0].split("_").pop(), text = readFileSync(file, "utf8");
  const set = {
    "compress/mode": 2, // for the graphics card
    // colour and hair want the good one (BC7), a normal its two channels (BC5), shine, metal and shade do with the small one (BC1)
    "compress/high_quality": what === "base" || what === "hair", "compress/normal_map": what === "normal" ? 1 : 2,
    "mipmaps/generate": true, "process/fix_alpha_border": what === "hair", "detect_3d/compress_to": 0,
    // what lies in a hand is small on the screen
    "process/size_limit": dir === "held" ? 512 : 0,
  };
  const out = Object.entries(set).reduce((t, [k, v]) => t.replace(new RegExp(`^${k}=.*$`, "m"), `${k}=${v}`), text);
  if (out !== text) { writeFileSync(file, out); changed++; }
}
console.log(changed, "changed");
