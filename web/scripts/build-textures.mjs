// GX-B02 texture build: writes the colour atlas embedded in each model under public/models as KTX2 (ETC1S/BasisLZ, sRGB,
// full mip chain) at each size in SIZES that is not larger than the source, into public/textures, and writes the manifest
// the model loader reads (src/game/engine/ktx2-manifest.ts). Models that share an atlas share the files.
// The .glb files are not changed. Output is committed; CI does not run this.
//   node scripts/build-textures.mjs
// Needs on PATH (or KTX_BIN / FFMPEG_BIN / FFPROBE_BIN): `ktx` from KTX-Software 4.4+ (Apache-2.0) and `ffmpeg` and `ffprobe` (decode WebP, resize).
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const web = join(dirname(fileURLToPath(import.meta.url)), "..");
const KTX = process.env.KTX_BIN ?? "ktx", FFMPEG = process.env.FFMPEG_BIN ?? "ffmpeg", FFPROBE = process.env.FFPROBE_BIN ?? "ffprobe";
// label -> edge in px; "1k" is what Medium and High load, "512" what Low loads (see ktx2.ts)
const SIZES = { "2k": 2048, "1k": 1024, "512": 512 };
// atlas name by the model that first carries it; the name is the model's family (adv_knight -> knight)
const atlasName = (model) => model.replace(/\.glb$/, "").split("_")[1] === "rogue" ? "rogue" : model.startsWith("skeleton_") ? "skeleton" : model.replace(/\.glb$/, "").split("_").slice(1).join("");

const images = (file) => {
  const b = readFileSync(file), jsonLen = b.readUInt32LE(12), j = JSON.parse(b.toString("utf8", 20, 20 + jsonLen)), bin = b.subarray(28 + jsonLen);
  return (j.textures ?? []).map((t, index) => {
    const im = j.images[t.extensions?.EXT_texture_webp?.source ?? t.source], v = j.bufferViews[im.bufferView];
    const colour = (j.materials ?? []).some((m) => m.pbrMetallicRoughness?.baseColorTexture?.index === index || m.emissiveTexture?.index === index);
    return { index, mime: im.mimeType, colour, bytes: bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength) };
  });
};

const tmp = mkdtempSync(join(tmpdir(), "veyr-tex-"));
const out = join(web, "public/textures");
mkdirSync(out, { recursive: true });
const manifest = {}, done = new Map(), report = [];
try {
  for (const model of readdirSync(join(web, "public/models")).filter((f) => f.endsWith(".glb")).sort()) {
    for (const im of images(join(web, "public/models", model))) {
      if (!im.colour) throw new Error(`${model}: texture ${im.index} is not a colour map; add a UASTC path before converting it`);
      const hash = createHash("sha256").update(im.bytes).digest("hex");
      if (!done.has(hash)) {
        const name = `shared_atlas_${atlasName(model)}`;
        if ([...done.values()].some((d) => d.name === name)) throw new Error(`two different atlases would both be named ${name}`);
        const src = join(tmp, `${name}.${im.mime.split("/")[1]}`);
        writeFileSync(src, im.bytes);
        const info = execFileSync(FFPROBE, ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,pix_fmt", "-of", "csv=p=0", src], { encoding: "utf8" }).trim().split(",");
        const [w, h, fmt] = [Number(info[0]), Number(info[1]), info[2]];
        const alpha = /a/.test(fmt.replace("gray", ""));
        const sizes = {};
        for (const [label, edge] of Object.entries(SIZES)) {
          if (edge > Math.max(w, h)) continue; // never upscale
          const png = join(tmp, `${name}_${label}.png`), file = `${name}_${label}.ktx2`;
          execFileSync(FFMPEG, ["-v", "error", "-y", "-i", src, "-vf", `scale=${Math.round((w * edge) / Math.max(w, h))}:${Math.round((h * edge) / Math.max(w, h))}:flags=area`, "-pix_fmt", alpha ? "rgba" : "rgb24", png]);
          execFileSync(KTX, ["create", "--format", alpha ? "R8G8B8A8_SRGB" : "R8G8B8_SRGB", "--encode", "basis-lz", "--clevel", "5", "--qlevel", "255", "--assign-tf", "srgb", "--generate-mipmap", "--testrun", png, join(out, file)]);
          sizes[label] = `textures/${file}`;
          report.push(`${file}: ${statSync(join(out, file)).size} bytes (source ${im.mime} ${w}x${h}, ${im.bytes.length} bytes)`);
        }
        done.set(hash, { name, sizes });
      }
      (manifest[`models/${model}`] ??= {})[im.index] = done.get(hash).sizes;
    }
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
writeFileSync(join(web, "src/game/engine/ktx2-manifest.ts"),
  `// Written by scripts/build-textures.mjs; do not edit. Model -> glTF texture index -> size label -> KTX2 file under public/.\nexport const KTX2_MANIFEST: Record<string, Record<number, Record<string, string>>> = ${JSON.stringify(manifest, null, 2)};\n`);
console.log(report.join("\n"));
