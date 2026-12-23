import * as THREE from "three";

/**
 * Plants make way for the player: they lean off whoever wades through, shiver while they are being stirred, and close
 * again behind. Three points do it, the hero and two that trail after, so nothing is ever dropped or switched and a
 * plant can only move smoothly. Shader and uniforms only: no draw calls, no geometry, and it looks the same on every tier.
 */

/** How far from the hero a plant feels it, in metres. */
export const BRUSH_REACH = 1.5;
/** Seconds each point takes to catch up: the hero, and the two in the wake. */
const LAG = [0, 0.28, 0.75] as const;
/** Further than this in one step is a teleport or a new land, not a walk. */
const JUMP = 6;

/** x, z, and the height of the feet. */
const at = LAG.map(() => new THREE.Vector3(0, 0, -1e4));
export const brush = { at: { value: at }, stir: { value: 0 } };

/** Moves the wake after the hero. Call once a frame. */
export function stepBrush(dt: number, hero: { x: number; y: number; z: number }) {
  const h = at[0], gone = Math.hypot(hero.x - h.x, hero.z - h.y), jumped = !(gone < JUMP) || Math.abs(hero.y - h.z) > JUMP;
  const speed = jumped || dt <= 0 ? 0 : gone / dt;
  at.forEach((p, i) => {
    const k = jumped || !LAG[i] ? 1 : 1 - Math.exp(-dt / LAG[i]);
    p.set(p.x + (hero.x - p.x) * k, p.y + (hero.z - p.y) * k, p.z + (hero.y - p.z) * k);
  });
  // quick to start, slow to settle
  const want = Math.min(1, speed / 5);
  brush.stir.value = jumped ? 0 : brush.stir.value + (want - brush.stir.value) * (1 - Math.exp(-dt * (want > brush.stir.value ? 12 : 2.2)));
}

export const BRUSH_GLSL = /* glsl */ `
uniform vec3 uBrush[${LAG.length}]; uniform float uStir;
/** the world-space push on a leaf at w that stands h metres above its root */
vec3 vBrush(vec3 w, float h, float t) {
  vec3 o = vec3(0.0);
  float up = w.y - uBrush[0].z;
  if (h <= 0.0 || up < -1.0 || up > 2.8) return o;
  float near = 0.0;
  for (int i = 0; i < ${LAG.length}; i++) {
    vec2 d = w.xz - uBrush[i].xy;
    float r = length(d), f = 1.0 - smoothstep(0.15, ${BRUSH_REACH.toFixed(1)}, r);
    o.xz += d / max(r, 0.2) * f;
    near += f;
  }
  // overhead leaves are left alone; the rest give more the taller they stand
  float give = min(h * 1.9, 1.0) * (1.0 - smoothstep(1.9, 2.8, up)) / ${LAG.length.toFixed(1)};
  o.xz = o.xz * 0.8 * give + near * give * uStir * 0.09 * vec2(sin(t * 17.0 + w.x * 5.0 + w.y * 4.0), sin(t * 14.0 + w.z * 5.0 + w.y * 3.0));
  o.y = -near * give * min(0.3, h * 0.45);
  return o;
}
`;
