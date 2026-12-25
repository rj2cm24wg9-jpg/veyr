// Splits the bodies pack.mjs made (--plain) into what Godot wants: <name>.glb with skeleton, skin and clips, and its coat, relief
// and shine as pictures beside it, which the import turns into the console's own compressed kinds.
//   node native-godot/tools/people/dress.mjs <asset-pipeline dir> <packed dir> <out dir> <name,name>
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const [pipeline, packed, out, only] = process.argv.slice(2), need = createRequire(resolve(pipeline, "package.json")), load = (m) => import(pathToFileURL(need.resolve(m)));
const { NodeIO } = await load("@gltf-transform/core"), sharp = (await load("sharp")).default, io = new NodeIO();
for (const name of only.split(",")) {
  const doc = await io.read(`${packed}/${name}.glb`), root = doc.getRoot(), mat = root.listMaterials()[0];
  for (const [label, t, quality] of [["coat", mat.getBaseColorTexture(), 92], ["relief", mat.getNormalTexture(), 94], ["shine", mat.getMetallicRoughnessTexture(), 88]])
    if (t) await sharp(Buffer.from(t.getImage())).webp({ quality, effort: 6, smartSubsample: true }).toFile(`${out}/${name}_${label}.webp`);
  for (const t of root.listTextures()) t.dispose();
  for (const p of root.listMeshes().flatMap((m) => m.listPrimitives())) p.setMaterial(null);
  mat.dispose(); await io.write(`${out}/${name}.glb`, doc);
}
