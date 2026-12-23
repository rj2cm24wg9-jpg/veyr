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
export function alignEnvironment(scene: THREE.Scene, sunDir: THREE.Vector3) {
  if (Math.abs(sunDir.x) + Math.abs(sunDir.z) < 1e-3) return;
  scene.environmentRotation.y = HDR_SUN_AZIMUTH - Math.atan2(sunDir.z, sunDir.x);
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
  scene.environment = env;
  // LIGHTING-01: was 0.28 — the sunset HDR already adds warm ambient on top of
  // the hemisphere light, so a lower intensity keeps PBR reflections without
  // double-lighting every sunlit surface.
  scene.environmentIntensity = IBL_DAY;
  hdr.dispose();
  pmrem.dispose();
  return env;
}
