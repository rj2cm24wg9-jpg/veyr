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
  scene.environment = env;
  // LIGHTING-01: was 0.28 — the sunset HDR already adds warm ambient on top of
  // the hemisphere light, so a lower intensity keeps PBR reflections without
  // double-lighting every sunlit surface.
  scene.environmentIntensity = 0.18;
  hdr.dispose();
  pmrem.dispose();
  return env;
}

/** Size of the sky environment cube. Matches the HDR's PMREM (256 from a 1k equirect), so switching between the
 *  two (entering an interior, dropping to Low) never changes the cube-UV defines and never recompiles a material. */
export const SKY_ENV_SIZE = 256;
/** Game hours between sky re-renders (one game hour is 90 s, so about every 18 s). */
export const SKY_ENV_STEP_H = 0.2;
/** Strength of the sky environment. The sky is dimmer than the sunset HDR, which was photographed facing the sun. */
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
  let rt: THREE.WebGLRenderTarget | null = null;
  let last: { hour: number; key: string } | null = null;
  return {
    /** The current sky environment, re-rendered first if stale. `key` names the zone sky and cloud state. */
    update(hour: number, key: string): THREE.Texture {
      if (rt && !skyEnvStale(last, hour, key)) return rt.texture;
      envDeck.visible = deck.visible;
      const next = gen.fromScene(envScene, 0, 0.1, 1000, { size: SKY_ENV_SIZE });
      next.texture.name = "sky-env";
      rt?.dispose();
      rt = next;
      last = { hour, key };
      return rt.texture;
    },
    dispose() {
      rt?.dispose();
      rt = null;
      last = null;
      gen.dispose();
    },
  };
}
