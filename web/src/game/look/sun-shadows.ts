import * as THREE from "three";

/**
 * The sun's shadows, by the "Shadows" setting (engine/gfx.ts).
 *
 * "Near" and "Far" are one map that follows the player. From "Sharp" up there are two: a close one with texels of a
 * centimetre or two, and a wide one that reaches across the valley. They are redrawn in turn, so a picture pays for one.
 * The wide map is carried by a second directional light that is black: engine/shading.ts reads both maps for the sun and
 * leaves that light out of the sum, so it costs a depth pass and no shading.
 *
 * A third black light looks straight down. Its map says how much of the sky a place can see, which dims the sky's light
 * under trees, eaves and market awnings (the "Contact shading" setting). The land changes slowly, so it is drawn only when
 * the player has gone some way or every few seconds, on a turn the wide map gives up. People and beasts are left out of it:
 * they would leave a dark patch behind wherever they last stood.
 */
export type ShadowPlan = {
  /** half the width of the square the map covers, in metres, and its size in texels */
  half: number; texels: number;
  /** texels of softness, and taps to draw it with */
  radius: number; taps: number;
  /** drawn with every how-manieth picture; the two maps take turns, so no picture pays for both */
  every: number;
  wide?: { half: number; texels: number; every: number };
};

export const SHADOW_PLANS: readonly ShadowPlan[] = [
  { half: 34, texels: 1024, radius: 1, taps: 5, every: 2 }, // off: never drawn
  { half: 34, texels: 1024, radius: 1.2, taps: 5, every: 2 },
  { half: 55, texels: 2048, radius: 1.4, taps: 5, every: 2 },
  { half: 15, texels: 2048, radius: 2.6, taps: 5, every: 2, wide: { half: 85, texels: 2048, every: 4 } },
  { half: 17, texels: 2048, radius: 3.4, taps: 10, every: 1, wide: { half: 120, texels: 3072, every: 3 } },
];

/** The sky map: half its width in metres, its texels, how far the player goes before it is drawn again, and how many pictures it may age. */
export const SKY_MAP = { half: 90, texels: 640, step: 7, age: 260 };

const right = new THREE.Vector3(), up = new THREE.Vector3(), fwd = new THREE.Vector3(), at = new THREE.Vector3();
const WORLD_UP = new THREE.Vector3(0, 1, 0);

/**
 * PERF-FLICKER: the frustum moves in whole shadow-map texels measured in the light's own plane. Snapping world x and z
 * does not line up with the texel grid of a slanted sun, so every step re-sampled the map half a texel off and shadow
 * edges crawled while walking.
 */
export function snapToTexels(x: number, z: number, sunDir: THREE.Vector3, texel: number, out: THREE.Vector3) {
  fwd.copy(sunDir).negate();
  right.crossVectors(fwd, WORLD_UP);
  if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
  right.normalize();
  up.crossVectors(right, fwd).normalize();
  at.set(x, 0, z);
  const a = Math.round(at.dot(right) / texel) * texel, b = Math.round(at.dot(up) / texel) * texel, c = at.dot(fwd);
  return out.copy(right).multiplyScalar(a).addScaledVector(up, b).addScaledVector(fwd, c);
}

/** How far ahead of the player the close map is centred, as a share of its half width: little of it is spent behind the lens. */
const AHEAD = 0.5;

type ShadowDrawer = { render: (lights: THREE.Light[], scene: THREE.Scene, camera: THREE.Camera) => void };

export function createSunShadows(scene: THREE.Scene, sun: THREE.DirectionalLight, drawer?: ShadowDrawer) {
  const black = (name: string) => {
    const l = new THREE.DirectionalLight(0x000000, 0);
    l.name = name;
    l.shadow.autoUpdate = false;
    l.visible = false;
    scene.add(l, l.target);
    return l;
  };
  const far = black("sun-wide-shadow"), sky = black("sky-map");
  let plan = SHADOW_PLANS[0], tick = 0, fresh = true, wasX = 0, wasZ = 0, skyX = 1e9, skyZ = 0, skyAge = 0, atX = 0, atZ = 0;
  if (drawer) {
    // the sky map is drawn by itself, with everyone hidden
    const draw = drawer.render, hidden: THREE.Object3D[] = [];
    drawer.render = (lights, world, camera) => {
      const below = sky.shadow.needsUpdate && lights.includes(sky);
      if (below) {
        world.traverseVisible((o) => { if (o.userData.cat === "actor") hidden.push(o); });
        for (const o of hidden) o.visible = false;
        draw.call(drawer, [sky], world, camera);
        for (const o of hidden) o.visible = true;
        hidden.length = 0;
        (drawer as { needsUpdate?: boolean }).needsUpdate = true; // the first call cleared it
      }
      draw.call(drawer, lights, world, camera);
    };
  }
  const fit = (light: THREE.DirectionalLight, half: number, texels: number, radius: number) => {
    const c = light.shadow.camera;
    c.left = c.bottom = -half;
    c.right = c.top = half;
    c.near = 1;
    c.far = 260;
    c.updateProjectionMatrix();
    light.shadow.radius = radius;
    // the offsets follow the texel: a fine map needs little, and with little a boot's shadow meets the boot
    const texel = (2 * half) / texels;
    light.shadow.normalBias = Math.max(0.012, texel * 0.95);
    light.shadow.bias = -Math.max(0.00012, texel * 0.009);
    if (light.shadow.mapSize.x !== texels) {
      light.shadow.mapSize.set(texels, texels);
      light.shadow.map?.dispose();
      light.shadow.map = null;
    }
  };
  const put = (light: THREE.DirectionalLight, half: number, texels: number, sunDir: THREE.Vector3, x: number, z: number) => {
    snapToTexels(x, z, sunDir, (2 * half) / texels, light.target.position);
    light.position.copy(light.target.position).addScaledVector(sunDir, 130);
  };
  return {
    far,
    sky,
    get plan() {
      return plan;
    },
    /** Takes a new "Shadows" setting (0 to 4), and whether "Contact shading" is on. */
    set(level: number, contact = false) {
      plan = SHADOW_PLANS[level] ?? SHADOW_PLANS[0];
      sun.castShadow = level > 0;
      fit(sun, plan.half, plan.texels, plan.radius);
      const w = plan.wide;
      far.visible = far.castShadow = level > 0 && !!w;
      if (w) fit(far, w.half, w.texels, 1.5);
      else {
        far.shadow.map?.dispose();
        far.shadow.map = null;
      }
      // its place among the lights is fixed (sun, wide, sky), so it is only there when the wide map is
      sky.visible = sky.castShadow = far.visible && contact;
      if (sky.visible) {
        fit(sky, SKY_MAP.half, SKY_MAP.texels, 1);
        sky.shadow.bias = 0;
        sky.shadow.normalBias = 0;
      } else {
        sky.shadow.map?.dispose();
        sky.shadow.map = null;
      }
      sun.shadow.autoUpdate = !w; // one map: drawn whenever the renderer is told to
      fresh = true;
    },
    /** Centres the maps for this frame; (lx, lz) is the way the camera looks along the ground. */
    follow(sunDir: THREE.Vector3, x: number, z: number, lx: number, lz: number) {
      const l = Math.hypot(lx, lz) || 1, a = plan.wide ? (plan.half * AHEAD) / l : 0;
      put(sun, plan.half, plan.texels, sunDir, x + lx * a, z + lz * a);
      // three keeps the matrix a map was last drawn with, so between redraws the picture still reads it from the right place
      if (plan.wide) put(far, plan.wide.half, plan.wide.texels, sunDir, x, z);
      if (Math.abs(x - wasX) + Math.abs(z - wasZ) > 6) fresh = true; // a jump: both maps are of another place
      wasX = atX = x;
      wasZ = atZ = z;
    },
    /** Call once per picture: whether any map is to be drawn for it. `all` draws both (scripted runs, where frames must match). */
    tick(all: boolean) {
      const every = all || fresh;
      const near = every || tick % plan.every === 0;
      let wide = !!plan.wide && (every || tick % plan.wide.every === 1);
      let above = false;
      if (sky.visible) {
        skyAge++;
        const due = fresh || Math.hypot(atX - skyX, atZ - skyZ) > SKY_MAP.step || (!all && skyAge > SKY_MAP.age);
        above = due && (wide || fresh);
        if (above) {
          wide = every; // it takes the wide map's turn
          skyAge = 0;
          skyX = atX;
          skyZ = atZ;
          sky.target.position.set(Math.round(atX), 0, Math.round(atZ));
          sky.position.copy(sky.target.position).setY(130);
          sky.updateMatrixWorld();
          sky.target.updateMatrixWorld();
        }
        sky.shadow.needsUpdate = above;
      }
      if (plan.wide) {
        sun.shadow.needsUpdate = near;
        far.shadow.needsUpdate = wide;
      }
      fresh = false;
      tick++;
      return near || wide || above;
    },
    dispose() {
      far.shadow.map?.dispose();
      sky.shadow.map?.dispose();
      scene.remove(far, far.target, sky, sky.target);
    },
  };
}
