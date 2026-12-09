import * as THREE from "three";
import { RGBELoader } from "three/examples/jsm/loaders/RGBELoader.js";

// One small, local CC0 environment keeps the browser independent of an asset CDN.
const HDR_URL = new URL("../assets/toposcope_sunset_1k.hdr", import.meta.url).href;

/** Installs a filtered HDR environment for MeshStandardMaterial without replacing the physical sky backdrop. */
export async function installIbl(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
  const hdr = await new RGBELoader().loadAsync(HDR_URL);
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const env = pmrem.fromEquirectangular(hdr).texture;
  env.name = "polyhaven-toposcope-sunset-ibl";
  scene.environment = env;
  scene.environmentIntensity = 0.28;
  hdr.dispose();
  pmrem.dispose();
  return env;
}
