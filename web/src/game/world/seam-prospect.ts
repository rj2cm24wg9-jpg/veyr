/**
 * Prospecting: a blow on any seam sounds the rock, and the next one worth walking to answers. Darts of its ore's colour
 * run over the ground toward it, and motes rise over it. Only a picture, for the player who struck; the realm hears nothing.
 */
import * as THREE from "three";
import { mineCenter, ORES, seamDamage, type Ore } from "../data/mining.ts";
import { tag } from "../engine/tag.ts";
import { sinceBreak } from "./seam-memory.ts";
import { call, clock, now } from "./seam-rock.ts";

export type Dig = { id: string; ore: Ore; x: number; y: number; z: number; left: number };
type Spot = { x: number; z: number };

/** The hardest ore a blow proves the pick can break: `took` hits off an ore of this tier. */
export const proven = (tier: number, took: number) => tier + Math.max(1, took) - 1;

/**
 * The next dig after `from`: the nearest seam that is ready and that a pick of this tier can break, or, with every one
 * of them spent, the one that has been regrowing longest. `ago` tells how many seconds since a seam broke.
 */
export function nextDig(digs: readonly Dig[], from: Dig, tier: number, ago: (id: string) => number | null = sinceBreak): Dig | null {
  const far = (d: Dig) => Math.hypot(d.x - from.x, d.z - from.z);
  const others = digs.filter((d) => d !== from && seamDamage(d.ore, tier) > 0);
  const ready = others.filter((d) => d.left > 0);
  const best = (all: Dig[], worth: (d: Dig) => number) => all.reduce<Dig | null>((b, d) => (!b || worth(d) > worth(b) ? d : b), null);
  return best(ready, (d) => -far(d)) ?? best(others, (d) => ago(d.id) ?? -1);
}

/** How many threads the darts run in: common ore one, good ore two, the deep ores and gems three. */
export const threads = (ore: Ore) => (ORES[ore].item.startsWith("gem_") || ORES[ore].tier > 4 ? 3 : ORES[ore].tier > 2 ? 2 : 1);

export const STEP = 0.62, DARTS = 26;
const CLEAR = 1.7; // from the middle of a rock to open floor

/** Metres between darts: close together, or spread to reach a far rock. */
const stepFor = (a: Spot, b: Spot) => Math.max(STEP, (Math.hypot(b.x - a.x, b.z - a.z) - CLEAR * 2) / DARTS);

/** Where the darts lie, from one rock toward another: straight over open land, along the gallery in the mine (`ox` is its offset). */
export function trail(a: Spot, b: Spot, ox: number | null): Spot[] {
  const long = Math.hypot(b.x - a.x, b.z - a.z), step = stepFor(a, b), out: Spot[] = [];
  for (let s = CLEAR; s < long - CLEAR && out.length < DARTS; s += step) {
    const t = s / long, z = a.z + (b.z - a.z) * t;
    let x = a.x + (b.x - a.x) * t;
    if (ox !== null) { const mid = ox + mineCenter(z); x = Math.max(mid - 2.2, Math.min(mid + 2.2, x)); }
    out.push({ x, z });
  }
  return out;
}

/** Seconds the cue lasts once it has arrived: a glance after a blow, and long enough to walk by once the rock is broken. */
export const GLANCE = 4, WALK = 40;
const MOTES = 9, PACE = 8;

/** One mesh a zone, hidden (and so free) unless a rock was sounded in the last moments. */
export function prospector(root: THREE.Object3D, ground: (x: number, z: number) => number, ox: number | null) {
  const max = DARTS * 3 + MOTES;
  const geo = new THREE.OctahedronGeometry(1, 0);
  const go = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("aGo", go); // metres along the trail, or for a mote -1 and its turn
  const cue = { value: new THREE.Vector4(-1e6, 0, 0, 0) }; // when it began, how long it lasts, the trail's length, 1 for a seam not yet back
  const mat = new THREE.MeshBasicMaterial();
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uClock = clock;
    shader.uniforms.uCue = cue;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec2 aGo;\nuniform float uClock;\nuniform vec4 uCue;\nvarying float vLit;")
      .replace("#include <begin_vertex>", /* glsl */ `#include <begin_vertex>
  float age = uClock - uCue.x, size, fade = 1.0 - smoothstep(uCue.y - 0.8, uCue.y, age);
  if (aGo.x >= 0.0) {
    // a wave runs out along the darts, again and again, and leaves them low behind it
    float gone = mod(age * ${PACE.toFixed(1)}, uCue.z + 7.0) - aGo.x, lit = step(0.0, gone) * exp(-gone * 0.6);
    size = step(aGo.x, age * ${PACE.toFixed(1)}) * (0.6 + 0.4 * lit) * mix(1.0, 0.7, uCue.w);
    vLit = lit;
    transformed = transformed * vec3(0.13, 0.07, 0.3) * size * fade;
    transformed.y += 0.16 * lit;
  } else {
    // motes climb over the rock that answers, once the wave has reached it
    float t = fract(age * mix(0.38, 0.2, uCue.w) + aGo.y), turn = 6.283 * (aGo.y * 2.0 + t * 0.6);
    size = sin(3.1416 * t) * smoothstep(0.0, 0.5, age - uCue.z / ${PACE.toFixed(1)});
    vLit = 1.0 - t;
    transformed = transformed * vec3(0.13, 0.22, 0.13) * size * fade + vec3(cos(turn) * 0.85, 2.3 + 2.4 * t, sin(turn) * 0.85);
  }`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec4 uCue;\nvarying float vLit;")
      .replace("#include <color_fragment>", "#include <color_fragment>\n  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.86, 0.6), 0.5 * vLit) * (0.75 + 0.6 * vLit) * mix(1.0, 0.45, uCue.w);");
  };
  const mesh = tag(new THREE.InstancedMesh(geo, mat, max), "fx");
  mesh.name = "seam-prospect";
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.onBeforeRender = () => {
    clock.value = now();
    if (clock.value > cue.value.x + cue.value.y) mesh.visible = false;
  };
  root.add(mesh);
  const at = new THREE.Object3D();
  /** Sounds the rock at `from`: the cue runs from it to `to`. */
  const sound = (from: Dig, to: Dig, lasts: number) => {
    const path = trail(from, to, ox), wide = threads(to.ore), step = stepFor(from, to);
    // over a dip or water the darts run level, just under the lower rock's foot
    const low = Math.min(from.y, to.y) - 0.35;
    let n = 0;
    for (const [i, p] of path.entries()) {
      const next = path[i + 1] ?? to, turn = Math.atan2(next.x - p.x, next.z - p.z);
      for (let k = 0; k < wide; k++) {
        const aside = (k - (wide - 1) / 2) * 0.3, x = p.x + Math.cos(turn) * aside, z = p.z - Math.sin(turn) * aside;
        at.position.set(x, Math.max(low, ground(x, z)) + 0.14, z);
        at.rotation.y = turn;
        at.updateMatrix();
        mesh.setMatrixAt(n, at.matrix);
        go.setXY(n++, CLEAR + i * step, 0);
      }
    }
    at.position.set(to.x, to.y, to.z);
    at.rotation.y = 0;
    at.updateMatrix();
    for (let k = 0; k < MOTES; k++) { mesh.setMatrixAt(n, at.matrix); go.setXY(n++, -1, k / MOTES); }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = go.needsUpdate = true;
    mat.color.set(ORES[to.ore].color);
    const t = now(), length = CLEAR + path.length * step, until = lasts + length / PACE; // a long way off is given time to answer
    cue.value.set(t, until, length, to.left > 0 ? 0 : 1);
    call.value.set(to.x, to.z, t + length / PACE, t + until);
    mesh.visible = true;
  };
  return { mesh, sound };
}
