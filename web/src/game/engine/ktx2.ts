import * as THREE from "three";
import type { GLTFLoaderPlugin, GLTFParser } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";
import { ff } from "../../ui/flags.ts";
import { KTX2_MANIFEST } from "./ktx2-manifest.ts";

/**
 * GX-B02. KTX2 (Basis) textures: transcoded in a worker to whatever compressed format the GPU has, so a map costs a
 * fraction of its RGBA size in memory. Off unless `veyrmarch.ff.ktx2` is "1"; then a model whose atlas has a KTX2 file
 * (ktx2-manifest.ts, written by scripts/build-textures.mjs) takes that instead of the image inside its .glb.
 * Low loads the 512 px file, Medium and High the 1k one. The size is chosen when a model loads and is not re-chosen
 * if the quality setting changes later. Any failure falls back to the embedded image.
 */
let ktx2: KTX2Loader | null = null;
let ktx2Ready: Promise<KTX2Loader | null> | null = null;
let size = "1k";
const stats = { enabled: false, size, loaded: [] as string[], failed: [] as string[] };

export function initKtx2(renderer: THREE.WebGLRenderer, quality: string) {
  if (!ff("ktx2")) return;
  size = quality === "low" ? "512" : "1k";
  stats.enabled = true;
  stats.size = size;
  // the transcoder is part of the build (vite.config.ts writes it to /basis/), never fetched from another host
  ktx2Ready = import("three/examples/jsm/loaders/KTX2Loader.js")
    .then(({ KTX2Loader }) => {
      ktx2 = new KTX2Loader().setTranscoderPath(`${import.meta.env.BASE_URL}basis/`).setWorkerLimit(2).detectSupport(renderer);
      return ktx2;
    })
    .catch(() => null);
}

/**
 * A loader of compressed textures whose decoder has arrived. three keeps a decoder download that failed for as long as the loader lives,
 * and the glTF loader then hands over its models bare white instead of failing. So the decoder comes first: a refusal is asked
 * again after each of `waits` (milliseconds), and if it never comes this rejects, for the caller to keep its stand-in and ask another time.
 */
export async function decoderReady(loader: KTX2Loader, waits = [400, 1200, 3000]): Promise<KTX2Loader> {
  for (let n = 0; ; n++) {
    try {
      await loader.init();
      return loader;
    } catch (e) {
      loader.transcoderPending = null;
      if (n === waits.length) {
        loader.dispose();
        throw e;
      }
      await new Promise((again) => setTimeout(again, waits[n]));
    }
  }
}

export const ktx2Stats = () => ({ ...stats, loaded: [...stats.loaded], failed: [...stats.failed] });

const FILTER: Record<number, THREE.TextureFilter> = {
  9728: THREE.NearestFilter, 9729: THREE.LinearFilter, 9984: THREE.NearestMipmapNearestFilter,
  9985: THREE.LinearMipmapNearestFilter, 9986: THREE.NearestMipmapLinearFilter, 9987: THREE.LinearMipmapLinearFilter,
};
const WRAP: Record<number, THREE.Wrapping> = { 33071: THREE.ClampToEdgeWrapping, 33648: THREE.MirroredRepeatWrapping, 10497: THREE.RepeatWrapping };

type TextureDef = { sampler?: number; source?: number; name?: string; extensions?: { EXT_texture_webp?: { source: number } } };
type SamplerDef = { magFilter?: number; minFilter?: number; wrapS?: number; wrapT?: number };

/** The GLTFLoader plugin for one model, or undefined when KTX2 is off or the model has no KTX2 textures. */
export function ktx2Plugin(modelUrl: string): ((parser: GLTFParser) => GLTFLoaderPlugin) | undefined {
  const entry = KTX2_MANIFEST[modelUrl.replace(/^\//, "")];
  if ((!ktx2 && !ktx2Ready) || !entry) return undefined;
  return (parser) => ({
    name: "VEYR_ktx2_atlas",
    loadTexture(index: number) {
      const file = entry[index]?.[size] ?? entry[index]?.["1k"];
      if (!file) return null;
      const def = parser.json.textures[index] as TextureDef;
      const sampler = ((parser.json.samplers ?? [])[def.sampler ?? -1] ?? {}) as SamplerDef;
      const embedded = () => parser.loadTextureImage(index, def.extensions?.EXT_texture_webp?.source ?? def.source ?? 0, parser.textureLoader);
      let plain: Promise<THREE.Texture> | null = null;
      const ready = ktx2 ? Promise.resolve(ktx2) : ktx2Ready!;
      return ready.then((loader) =>
        loader
          ? loader.loadAsync(`${import.meta.env.BASE_URL}${file}`).then(
              (shared) => {
                // two models asking for one file at the same moment are handed the same texture: take a copy (same GPU
                // upload) so each model keeps its own sampler settings and its own image for repainting
                const tex = shared.clone();
                tex.needsUpdate = true;
                tex.name = def.name ?? "";
                tex.magFilter = (FILTER[sampler.magFilter ?? 9729] ?? THREE.LinearFilter) as THREE.MagnificationTextureFilter;
                // a compressed texture cannot have mips generated on the GPU: use them only if the file carries them
                tex.minFilter = tex.mipmaps.length > 1 ? (FILTER[sampler.minFilter ?? 9987] ?? THREE.LinearMipmapLinearFilter) : THREE.LinearFilter;
                tex.wrapS = WRAP[sampler.wrapS ?? 10497] ?? THREE.RepeatWrapping;
                tex.wrapT = WRAP[sampler.wrapT ?? 10497] ?? THREE.RepeatWrapping;
                parser.associations.set(tex, { textures: index });
                // for code that repaints the atlas on a canvas (ModelActor.recolour): the image in the .glb, decoded on first use
                // (the loader tags a colour map sRGB after this returns, so the tag is copied when the image is asked for)
                tex.userData.embedded = () => (plain ??= embedded().then((img) => { img.colorSpace = tex.colorSpace; return img; }));
                stats.loaded.push(file);
                return tex as THREE.Texture;
              },
              (e) => {
                console.warn(`KTX2 ${file} failed, using the image in ${modelUrl}:`, e);
                stats.failed.push(file);
                return embedded();
              },
            )
          : embedded(),
      );
    },
  });
}

/**
 * Textures on the materials of `scene` that the renderer has uploaded, with their computed size in GPU memory:
 * RGBA8 (with a mip chain where one is generated) or the sum of the compressed mip levels. Render targets are not counted.
 */
export function sceneTextureStats(renderer: THREE.WebGLRenderer, scene: THREE.Object3D) {
  const seen = new Set<THREE.Texture["source"]>(); // copies of a texture share one upload
  const out = { count: 0, bytes: 0, compressed: 0, compressedBytes: 0, canvas1k: 0, compressedSizes: [] as number[] };
  scene.traverse((o) => {
    const mats = (o as THREE.Mesh).material;
    for (const m of mats ? (Array.isArray(mats) ? mats : [mats]) : []) for (const v of Object.values(m)) {
      const tex = v as THREE.Texture | null;
      if (!tex?.isTexture || seen.has(tex.source)) continue;
      if (!(renderer.properties.get(tex) as { __webglTexture?: unknown }).__webglTexture) continue;
      seen.add(tex.source);
      const c = tex as THREE.CompressedTexture, img = (tex.image ?? {}) as { width?: number; height?: number };
      const w = img.width ?? 0, h = img.height ?? 0;
      const bytes = c.isCompressedTexture ? c.mipmaps.reduce((s, mip) => s + ((mip.data as ArrayBufferView | null)?.byteLength ?? 0), 0) : Math.round(w * h * 4 * (tex.generateMipmaps ? 4 / 3 : 1));
      out.count++;
      out.bytes += bytes;
      if (c.isCompressedTexture) { out.compressed++; out.compressedBytes += bytes; out.compressedSizes.push(w); }
      else if ((tex as THREE.CanvasTexture).isCanvasTexture && w === 1024 && h === 1024) out.canvas1k++;
    }
  });
  return out;
}
