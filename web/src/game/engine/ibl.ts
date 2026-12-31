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
  const x = Number.isNaN(dayK) ? 0 : Math.min(1, Math.max(0, dayK / 0.5));
  const k = x * x * (3 - 2 * x);
  return IBL_DAY * (IBL_NIGHT_SHARE + (1 - IBL_NIGHT_SHARE) * k);
}

/** Where the sun sits in the HDR (measured from its brightest pixel), as an angle from +x toward +z. */
export const HDR_SUN_AZIMUTH = 0.684;
/** Turn the environment so its sun stands where the game's does: highlights and reflections then agree with the shadows. */
export function alignEnvironment(scene: THREE.Scene, sunDir: THREE.Vector3, envSunAzimuth = HDR_SUN_AZIMUTH) {
  if (Math.abs(sunDir.x) + Math.abs(sunDir.z) < 1e-3) return;
  scene.environmentRotation.y = envSunAzimuth - Math.atan2(sunDir.z, sunDir.x);
}
/**
 * The diffuse share of the HDR is held low (IBL_DAY) because the hemisphere light already fills the shade. A mirror
 * direction has no such stand-in, so under the open sky reflections get the light back. The HDR is a bright sunset, so
 * they follow the brightness of the air really there: a storm or the Keep's black court must not have shining puddles.
 */
export function iblSpecular(roofed: boolean, air: THREE.Color) {
  if (roofed) return 1;
  const light = air.r * 0.2126 + air.g * 0.7152 + air.b * 0.0722;
  return 2.4 * THREE.MathUtils.clamp(light / 0.3, 0.2, 1);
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
  scene.environmentIntensity = IBL_DAY;
  hdr.dispose();
  pmrem.dispose();
  return env;
}

/** No light at all, in the shape of a real environment: what stands in until that has arrived. */
export function blackEnv(renderer: THREE.WebGLRenderer) {
  const gen = new THREE.PMREMGenerator(renderer), empty = new THREE.Scene();
  empty.background = new THREE.Color(0);
  const rt = gen.fromScene(empty, 0, 0.1, 10, { size: SKY_ENV_SIZE });
  gen.dispose();
  return rt;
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

/** Daylight lift on top of the level match: matching mean luminance alone leaves lit surfaces a little darker than the
 *  HDR's sun lobe did. Eases in with the same curve as iblIntensity, so nights (dayK 0) keep the plain match. */
export const SKY_ENV_DAY_LIFT = 1.2;
export function skyEnvLift(dayK: number) {
  const t = Math.min(1, Math.max(0, dayK / 0.5));
  return 1 + (SKY_ENV_DAY_LIFT - 1) * t * t * (3 - 2 * t);
}

/** Size of the sky environment cube. Matches the HDR's PMREM (256 from a 1k equirect), so switching between the
 *  two (entering an interior, dropping to Low) never changes the cube-UV defines and never recompiles a material. */
export const SKY_ENV_SIZE = 256;
/** Game hours between sky re-renders while the sun is near the horizon and the colours move fast (a game hour is 90 s). */
export const SKY_ENV_STEP_H = 0.2;
/** The same under a high sun or a full night, where only the sun's place changes and alignEnvironment turns the sky to it. */
export const SKY_ENV_STEADY_STEP_H = 0.6;
export const skyEnvStep = (dayK: number) => (dayK > 0 && dayK < 1 ? SKY_ENV_STEP_H : SKY_ENV_STEADY_STEP_H);

/** Moon and starlight for the capture (linear radiance over the upper half). The drawn night sky is all but black, and
 *  lit by it alone the ground away from a lamp could not be read; this keeps night at the level it had, in cool violet. */
export const MOONLIGHT = [0.27, 0.255, 0.57] as const;
export function moonlight(dayK: number, out: THREE.Color) {
  const k = 1 - Math.min(1, Math.max(0, dayK));
  return out.setRGB(MOONLIGHT[0] * k, MOONLIGHT[1] * k, MOONLIGHT[2] * k);
}

/** Hours apart on a 24 h clock (23.9 and 0.1 are 0.2 apart). */
export function hoursApart(a: number, b: number) {
  const d = Math.abs(a - b) % 24;
  return Math.min(d, 24 - d);
}

/** Whether the sky environment is stale: first use, another zone sky or cloud bucket, or the clock moved a step. */
export function skyEnvStale(last: { hour: number; key: string } | null, hour: number, key: string, step = SKY_ENV_STEP_H) {
  return !last || last.key !== key || hoursApart(last.hour, hour) >= step - 1e-6;
}

/** One capture of the sky: its light, and the state it was taken in (it is turned from the sun it was taken under). */
export type SkyCapture = { texture: THREE.Texture; hour: number; key: string; sunAzimuth: number; meanLum: number };
type SkyNow = { hour: number; key: string; dayK: number; sunDir: THREE.Vector3; ground: THREE.Color; settled: boolean };

/** Medium/High (VISUAL_AUDIT Q2): light from the sky actually overhead instead of a fixed sunset photograph.
 *  Renders the existing sky dome and cloud deck (shared geometry and materials) over a plain ground into a PMREM, only
 *  when skyEnvStale says so. Low and interiors keep the HDR (installIbl), so Low's cost is unchanged. The sky's
 *  brightness is read back without waiting for the GPU, and a capture is handed out only once its brightness is known. */
export function createSkyEnv(renderer: THREE.WebGLRenderer, dome: THREE.Mesh, deck: THREE.Mesh) {
  const gen = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const envDome = new THREE.Mesh(dome.geometry, dome.material);
  envDome.scale.copy(dome.scale);
  envDome.frustumCulled = false;
  envDome.renderOrder = -3;
  const envDeck = new THREE.Mesh(deck.geometry, deck.material);
  envDeck.frustumCulled = false;
  envDeck.renderOrder = -2;
  // the dome runs on below the horizon; without a ground, undersides and puddle edges would be lit by a second sky
  const groundMat = new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, depthTest: false, depthWrite: false, transparent: true });
  const ground = new THREE.Mesh(new THREE.SphereGeometry(100, 16, 4, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), groundMat);
  ground.frustumCulled = false;
  ground.renderOrder = -1;
  // added over the deck too: a clouded night is dim, not blind
  const moonMat = new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, depthTest: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending });
  const moon = new THREE.Mesh(new THREE.SphereGeometry(100, 16, 4, 0, Math.PI * 2, 0, Math.PI / 2), moonMat);
  moon.frustumCulled = false;
  moon.renderOrder = -1.5;
  envScene.add(envDome, envDeck, moon, ground);
  // a 4 px cube of the same sky, read back once per capture (96 pixels) for its mean brightness
  const probe = new THREE.WebGLCubeRenderTarget(4, { type: THREE.HalfFloatType });
  const probeCam = new THREE.CubeCamera(0.1, 1000, probe);
  const faces = Array.from({ length: 6 }, () => new Uint16Array(4 * 4 * 4));
  let shown: { rt: THREE.WebGLRenderTarget; cap: SkyCapture } | null = null;
  let pending = false;
  let waiting = false;
  let failed = false;
  let dead = false;
  const mean = () => {
    let sum = 0;
    for (const px of faces) for (let i = 0; i < 64; i += 4) sum += lum(THREE.DataUtils.fromHalfFloat(px[i]), THREE.DataUtils.fromHalfFloat(px[i + 1]), THREE.DataUtils.fromHalfFloat(px[i + 2]));
    return sum / 96;
  };
  return {
    get current(): SkyCapture | null {
      return shown?.cap ?? null;
    },
    /** The sky has moved on and its capture is not in hand yet. */
    get waiting() {
      return waiting;
    },
    /** The current capture (null until the first is ready), starting a new one if it is stale. `key` names the zone sky
     *  and cloud state. settled: false while the sky is still easing towards a new sun (after a clock jump); the old
     *  capture is kept until it settles, so the light never holds a half-moved sun. */
    update({ hour, key, dayK, sunDir, ground: groundColor, settled }: SkyNow): SkyCapture | null {
      waiting = !failed && skyEnvStale(shown?.cap ?? null, hour, key, skyEnvStep(dayK));
      if (!pending && settled && skyEnvStale(shown?.cap ?? null, hour, key, skyEnvStep(dayK))) {
        pending = true;
        envDeck.visible = deck.visible;
        groundMat.color.copy(groundColor);
        moonlight(dayK, moonMat.color);
        moon.visible = dayK < 1;
        const rt = gen.fromScene(envScene, 0, 0.1, 1000, { size: SKY_ENV_SIZE });
        rt.texture.name = "sky-env";
        probeCam.update(renderer, envScene);
        const cap = { texture: rt.texture, hour, key, sunAzimuth: Math.atan2(sunDir.z, sunDir.x), meanLum: 0 };
        void Promise.all(faces.map((px, face) => renderer.readRenderTargetPixelsAsync(probe, 0, 0, 4, 4, px, face))).then(
          () => {
            if (dead) return rt.dispose();
            const old = shown;
            shown = { rt, cap: { ...cap, meanLum: mean() } };
            pending = false;
            old?.rt.dispose();
          },
          () => { failed = true; rt.dispose(); }, // a device that cannot read it back stays on the HDR (pending is left set: no retry every frame)
        );
      }
      return shown?.cap ?? null;
    },
    dispose() {
      dead = true;
      shown?.rt.dispose();
      shown = null;
      ground.geometry.dispose();
      groundMat.dispose();
      moon.geometry.dispose();
      moonMat.dispose();
      probe.dispose();
      gen.dispose();
    },
  };
}
