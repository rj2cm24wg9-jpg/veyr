/**
 * The wind the plants stand in: one travelling gust field, shared by every swaying material and by the
 * drifting leaves, so a gust can be watched crossing a wood. Shader source and per-plant variation only;
 * it adds no draw calls, no geometry and no per-frame work on the CPU.
 */

/** Unit downwind direction (x, z). Matches the way rain is raked in atmosphere.ts. */
export const WIND_DIR = [-0.952, -0.305] as const;

/** `vGust` is 0..1: broad gusts about 57 m apart rolling downwind at 10 m/s, with a smaller ripple on top. */
export const WIND_GLSL = /* glsl */ `
const vec2 VWIND = vec2(${WIND_DIR[0]}, ${WIND_DIR[1]});
float vGust(vec2 p, float t) {
  float d = dot(p, VWIND), c = dot(p, vec2(VWIND.y, -VWIND.x));
  return 0.5 + 0.32 * sin(d * 0.11 - t * 1.15 + sin(c * 0.07) * 1.3) + 0.18 * sin(d * 0.27 - t * 2.1 + c * 0.13);
}
/** how far a plant is pushed downwind: a standing lean, the gust, and its own slow rocking */
float vPush(vec2 p, float t) {
  return 0.2 + 1.35 * vGust(p, t) + 0.28 * sin(t * 1.9 + p.x * 0.31 + p.y * 0.23);
}
/** a world-space push along the ground, in the space of a (rotated, scaled) plant */
vec3 vLocal(mat3 m, vec2 w) {
  return (vec3(w.x, 0.0, w.y) * m) / max(1e-4, dot(m[0], m[0]));
}
`;

/** kit.ts's `vFront` for the game's own use: 0 in the calm, up to 1 as a gust crosses (x, z), at the same moment the plants there bend. */
export function gustFront(x: number, z: number, t: number): number {
  const [wx, wz] = WIND_DIR, d = x * wx + z * wz, c = x * wz - z * wx;
  const g = 0.5 + 0.32 * Math.sin(d * 0.11 - t * 1.15 + Math.sin(c * 0.07) * 1.3) + 0.18 * Math.sin(d * 0.27 - t * 2.1 + c * 0.13);
  const k = Math.min(1, Math.max(0, (g - 0.42) / 0.34));
  return k * k * (3 - 2 * k) * (0.74 + 0.26 * Math.sin(d * 0.023 - t * 0.23));
}

/** A repeatable 0..1 for the plant at (x, z), stream `n`. Same on every device, so realms agree. */
export function plantHash(x: number, z: number, n = 0): number {
  const v = Math.sin(x * 12.9898 + z * 78.233 + n * 37.719) * 43758.5453;
  return v - Math.floor(v);
}

export type Tint = readonly [number, number, number];

/** Painted Dusk leaf tones, multiplied over the atlas: moss, sage, honey, antique gold, copper. */
const BROADLEAF: readonly (readonly [number, Tint])[] = [
  [0.3, [1, 1, 1]],
  [0.24, [0.78, 0.92, 0.74]],
  [0.14, [0.9, 1, 0.92]],
  [0.18, [1.22, 1.06, 0.66]],
  [0.09, [1.42, 1, 0.5]],
  [0.05, [1.5, 0.78, 0.46]],
];
const CONIFER: readonly (readonly [number, Tint])[] = [
  [0.4, [1, 1, 1]],
  [0.35, [0.8, 0.92, 0.86]],
  [0.25, [1.08, 1.08, 0.84]],
];

/** The leaf tone of the plant at (x, z). Conifers never turn. */
export function leafTint(x: number, z: number, conifer: boolean): Tint {
  const table = conifer ? CONIFER : BROADLEAF;
  let u = plantHash(x, z, 1);
  let tone: Tint = table[0][1];
  for (const [w, t] of table) {
    tone = t;
    if ((u -= w) < 0) break;
  }
  const lum = 0.9 + plantHash(x, z, 2) * 0.2;
  return [tone[0] * lum, tone[1] * lum, tone[2] * lum];
}

/** Height multiplier for a tree. The girth is left alone, so trunk collision stays exact. */
export const treeHeight = (x: number, z: number) => 0.84 + plantHash(x, z, 3) * 0.36;
