import * as THREE from "three";
import { RGBELoader } from "three/examples/jsm/loaders/RGBELoader.js";

// One small, local CC0 environment keeps the browser independent of an asset CDN.
/** Daytime image-based light strength. Game.ts scales it down with the sun (see iblIntensity). */
export const IBL_DAY = 0.18;
/** Share of IBL_DAY left at full night: the same ratio the night hemisphere keys keep (about 0.25 of 0.9). */
export const IBL_NIGHT_SHARE = 0.3;

/** IBL strength for a daylight factor (0 night, 1 day). Interiors keep the daytime value. */
export function iblIntensity(dayK: number, indoor: boolean) {
  if (indoor) return IBL_DAY;
  // full strength while the sun is still 3 degrees up (dayK 0.5), so sunsets keep their light;
  // eases down to the night share by the time the sun is 4 degrees under (dayK 0)
  const x = Math.min(1, Math.max(0, dayK / 0.5));
  const k = x * x * (3 - 2 * x);
  return IBL_DAY * (IBL_NIGHT_SHARE + (1 - IBL_NIGHT_SHARE) * k);
}

const HDR_URL = new URL("../assets/toposcope_sunset_1k.hdr", import.meta.url).href;

/** Installs a filtered HDR environment for MeshStandardMaterial without replacing the physical sky backdrop. */
export async function installIbl(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
  const hdr = await new RGBELoader().loadAsync(HDR_URL);
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const env = pmrem.fromEquirectangular(hdr).texture;
  env.name = "polyhaven-toposcope-sunset-ibl";
  env.userData.meanLum = equirectMeanLum(hdr);
  scene.environment = env;
  // LIGHTING-01: was 0.28 — the sunset HDR already adds warm ambient on top of
  // the hemisphere light, so a lower intensity keeps PBR reflections without
  // double-lighting every sunlit surface.
  scene.environmentIntensity = 0.18;
  hdr.dispose();
  pmrem.dispose();
  return env;
}

/** Rec. 709 luminance */
const lum = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** Mean luminance of an equirectangular HDR over the sphere (rows weighted by cos latitude). Half or float data. */
export function equirectMeanLum(tex: THREE.DataTexture | THREE.Texture): number {
  const img = (tex as THREE.DataTexture).image as { data: ArrayLike<number>; width: number; height: number };
  const half = img.data instanceof Uint16Array;
  const v = (i: number) => (half ? THREE.DataUtils.fromHalfFloat(img.data[i]) : img.data[i]);
  const stride = Math.round(img.data.length / (img.width * img.height));
  let sum = 0, wsum = 0;
  for (let y = 0; y < img.height; y += 2) {
    const w = Math.cos(((y + 0.5) / img.height - 0.5) * Math.PI);
    for (let x = 0; x < img.width; x += 2) {
      const i = (y * img.width + x) * stride;
      sum += w * lum(v(i), v(i + 1), v(i + 2));
      wsum += w;
    }
  }
  return wsum > 0 ? sum / wsum : 0;
}

/** How much to scale the sky environment so its overall level matches the HDR the lighting was tuned on
 *  (LIGHTING-01, #132): colour and direction come from the sky, brightness stays where it was. Capped so a
 *  near-black night sky is not amplified into grey. */
export const SKY_ENV_MAX_GAIN = 6;
export function skyEnvGain(hdrMean: number, skyMean: number) {
  if (!(hdrMean > 0) || !(skyMean > 0)) return 1;
  return Math.min(SKY_ENV_MAX_GAIN, hdrMean / skyMean);
}

/** Daylight lift on top of the level match. Matching mean luminance leaves the sky darker on lit surfaces than the
 *  HDR's sun lobe was (Medium measured 2-7 points under main by day); x1.5 brings every day hour back within ~2.
 *  Eases in with the same curve as iblIntensity, so nights (dayK 0) keep the plain match. */
export const SKY_ENV_DAY_LIFT = 1.5;
export function skyEnvLift(dayK: number) {
  const t = Math.min(1, Math.max(0, dayK / 0.5));
  return 1 + (SKY_ENV_DAY_LIFT - 1) * t * t * (3 - 2 * t);
}

/** Size of the sky environment cube. Matches the HDR's PMREM (256 from a 1k equirect), so switching between the
 *  two (entering an interior, dropping to Low) never changes the cube-UV defines and never recompiles a material. */
export const SKY_ENV_SIZE = 256;
/** Game hours between sky re-renders (one game hour is 90 s, so about every 18 s). */
export const SKY_ENV_STEP_H = 0.2;
/** Strength of the sky environment before the HDR has loaded (no level to match yet). */
export const SKY_ENV_INTENSITY = 0.18;

/** Hours apart on a 24 h clock (23.9 and 0.1 are 0.2 apart). */
export function hoursApart(a: number, b: number) {
  const d = Math.abs(a - b) % 24;
  return Math.min(d, 24 - d);
}

/** Whether the sky environment is stale: first use, another zone sky or cloud bucket, or the clock moved a step. */
export function skyEnvStale(last: { hour: number; key: string } | null, hour: number, key: string, step = SKY_ENV_STEP_H) {
  return !last || last.key !== key || hoursApart(last.hour, hour) >= step - 1e-6;
}

/** Medium/High (VISUAL_AUDIT Q2): light from the sky actually overhead instead of a fixed sunset photograph.
 *  Renders the existing sky dome and cloud deck (shared geometry and materials, nothing new to build) into a
 *  PMREM, only when skyEnvStale says so. Low and interiors keep the HDR (installIbl), so Low's cost is unchanged. */
export function createSkyEnv(renderer: THREE.WebGLRenderer, dome: THREE.Mesh, deck: THREE.Mesh) {
  const gen = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const envDome = new THREE.Mesh(dome.geometry, dome.material);
  envDome.scale.copy(dome.scale);
  envDome.frustumCulled = false;
  envDome.renderOrder = -2;
  const envDeck = new THREE.Mesh(deck.geometry, deck.material);
  envDeck.frustumCulled = false;
  envDeck.renderOrder = -1;
  envScene.add(envDome, envDeck);
  // a 4 px cube of the same sky, read back once per re-render (96 pixels, every ~18 s) for its mean brightness
  const probe = new THREE.WebGLCubeRenderTarget(4, { type: THREE.HalfFloatType });
  const probeCam = new THREE.CubeCamera(0.1, 1000, probe);
  const px = new Uint16Array(4 * 4 * 4);
  let rt: THREE.WebGLRenderTarget | null = null;
  let last: { hour: number; key: string } | null = null;
  let meanLum = 0;
  const measure = () => {
    probeCam.update(renderer, envScene);
    let sum = 0;
    for (let face = 0; face < 6; face++) {
      renderer.readRenderTargetPixels(probe, 0, 0, 4, 4, px, face);
      for (let i = 0; i < 16; i++) sum += lum(THREE.DataUtils.fromHalfFloat(px[i * 4]), THREE.DataUtils.fromHalfFloat(px[i * 4 + 1]), THREE.DataUtils.fromHalfFloat(px[i * 4 + 2]));
    }
    return sum / 96;
  };
  return {
    /** mean luminance of the sky at the last re-render (linear, before exposure) */
    /** clock hour of the last re-render (test hook) */
    get hour() {
      return last?.hour ?? null;
    },
    get meanLum() {
      return meanLum;
    },
    /** The current sky environment, re-rendered first if stale. `key` names the zone sky and cloud state. */
    /** settled: false while the sky is still easing towards a new sun (after a clock jump); the old capture is kept
     *  until it settles, so the environment never holds a half-moved sun for the next ~18 s */
    update(hour: number, key: string, settled = true): THREE.Texture {
      if (rt && (!skyEnvStale(last, hour, key) || !settled)) return rt.texture;
      envDeck.visible = deck.visible;
      const next = gen.fromScene(envScene, 0, 0.1, 1000, { size: SKY_ENV_SIZE });
      next.texture.name = "sky-env";
      meanLum = measure();
      rt?.dispose();
      rt = next;
      last = { hour, key };
      return rt.texture;
    },
    dispose() {
      rt?.dispose();
      rt = null;
      last = null;
      probe.dispose();
      gen.dispose();
    },
  };
}
