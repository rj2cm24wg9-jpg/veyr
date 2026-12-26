// The same people and suits with fewer triangles for further off, as lists of faces over the same points: Godot picks one by how
// many millimetres of error a pixel hides. Reads and adds to OUT/raw (run.mjs makes it).
//   PIPELINE=<checkout>/tools/asset-pipeline OUT=<scratch folder> node thin.mjs [regex]
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const { PIPELINE, OUT } = process.env, raw = resolve(OUT, "raw"), only = new RegExp(process.argv[2] ?? ".");
const { MeshoptSimplifier: M } = await import(pathToFileURL(createRequire(resolve(PIPELINE, "package.json")).resolve("meshoptimizer")).href);
await M.ready;
/** how far a face may lie from where it was, metres */
export const STEPS = [0.0015, 0.004, 0.01, 0.025];
/** strands are strips, all edge: they may be shortened; the rest keeps its rim, so that sections still meet, until a gap would be less than a pixel */
const STRANDS = new Set([50, 51, 52, 53]);

for (const f of readdirSync(raw).filter((f) => /^(person|suit)_\w+\.json$/.test(f) && !f.endsWith(".thin.json") && only.test(f)).sort()) {
  const id = f.slice(0, -5), meta = JSON.parse(readFileSync(resolve(raw, f))), bin = readFileSync(resolve(raw, id + ".bin")), buf = bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length);
  const T = { Float32Array, Int32Array, Uint8Array }, get = (n) => { const a = meta.arrays[n]; return a && new T[a[0]](buf, a[1], a[2]); };
  const who = id.startsWith("suit_") ? "hallam/" : "", out = [], list = {}, count = [0, 0, 0, 0, 0];
  let size = 0;
  for (const [s, n, tris] of meta.sections) {
    const at = get(who + s + "/at"), nor = get(s + "/normal"), uv = get(s + "/uv"), kind = get(s + "/kind"), a = new Float32Array(n * 9), scale = M.getScale(at, 3);
    for (let i = 0; i < n; i++) { a.set([nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2], uv[i * 2], uv[i * 2 + 1]], i * 9); if (kind) for (let c = 0; c < 4; c++) a[i * 9 + 5 + c] = kind[i * 4 + c] / 255; }
    const w = [0.012, 0.012, 0.012, 0.8, 0.8, 0.02, 0.02, 0.02, 0.02].map((x) => x / scale);
    let faces = Uint32Array.from(get(s + "/face"));
    count[0] += faces.length / 3;
    STEPS.forEach((e, l) => {
      const r = M.simplifyWithAttributes(faces, at, 3, a, 9, w, null, 0, e, STRANDS.has(s) || l > 1 ? ["ErrorAbsolute", "Prune"] : ["ErrorAbsolute", "LockBorder"])[0];
      // each is made from the one before it: what is dropped stays dropped
      faces = r;
      count[l + 1] += r.length / 3;
      list[`${s}/${l}`] = [size, r.length];
      out.push(Buffer.from(Int32Array.from(r).buffer));
      size += r.length * 4;
    });
  }
  writeFileSync(resolve(raw, id + ".thin.bin"), Buffer.concat(out));
  writeFileSync(resolve(raw, id + ".thin.json"), JSON.stringify({ steps: STEPS, faces: list }));
  console.log(id.padEnd(16), count.join(" > "));
}
