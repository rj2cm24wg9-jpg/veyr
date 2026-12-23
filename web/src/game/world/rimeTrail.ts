import * as THREE from "three";
import { CAVE_SKETCHES, inSight, RIME_BLOOMS, RIME_CURTAIN, RIME_WAY_LENGTH, rimeWayAt, STILLED_FALL } from "../data/caveSketch";
import type { CaveLayout } from "../data/caves";
import type { Audio } from "../engine/audio";
import { WATER } from "../engine/kit";
import { rng } from "../engine/noise";
import { tag } from "../engine/tag";
import type { CaveLight, CaveShell } from "./cave";
import { caveAir, dripSounds, type Drop, type Mote } from "./caveAir";
import type { Colliders } from "./collide";
import type { Glow } from "./props";
import { FROST, ICE, iceMaker } from "./rimeIce";

/**
 * What Rimefall's ice does with the warmth it takes from your lamp (data/caveSketch.ts says where it all stands). It runs on
 * down the cave from one frost bloom to the next, amber in the blue, always a little ahead of you, to the Black Pool, where it climbs the
 * Stilled Fall. One number drives it: how many metres down the way the light has run; past the end, how far up the ice.
 */

/** How far ahead of you the light waits, how fast it runs, and how fast it climbs. */
const AHEAD = 11, RUN = 8, CLIMB = 2.6;
const NOTES = [523, 587, 698, 784, 880, 1047];

export function rimeTrail(ox: number, L: CaveLayout, low: boolean, col: Colliders, audio: Audio) {
  const sketch = CAVE_SKETCHES.find((s) => s.id === "stilledfall")!, F = STILLED_FALL;
  const ux = Math.cos(F.yaw), uz = -Math.sin(F.yaw), vx = Math.sin(F.yaw), vz = Math.cos(F.yaw);
  /** `u` across the fall, `v` out of it toward the pool */
  const spot = (u: number, v: number): [number, number] => [F.x + ux * u + vx * v, F.z + uz * u + vz * v];
  const base = Math.min(L.lakeLevel.get(sketch.room)!, L.floor(F.x, F.z)), lights: CaveLight[] = [], glows: Glow[] = [];
  for (const u of [-1.3, 1.3]) {
    const [x, z] = spot(u, 0.9);
    lights.push({ x: ox + x, y: base + 2, z, color: 0x5fa8ff, reach: 6.5, power: 1 });
  }
  const spots: [number, number][] = RIME_BLOOMS.map((b) => [b.x, b.z]);
  for (let u = -F.half; u <= F.half + 0.01; u += 0.5) {
    const [x, z] = spot(u, 0);
    col.circle(ox + x, z, 0.35);
    spots.push([x, z]);
  }
  const uReach = { value: 0 };
  let top = RIME_WAY_LENGTH + 8, awake = false, last = 0, next = 0, sung = false;
  let sound: ((x: number, z: number) => void) | null = null;

  return {
    sketch, lights, glows, spots,
    inSight: (x: number, z: number) => inSight(sketch, x, z),

    build(root: THREE.Object3D, shell: CaveShell) {
      const r = rng(4409), ice = iceMaker(ox, shell, r);
      // the blooms: a tall blade in a ring of leaning ones
      for (const b of RIME_BLOOMS) {
        ice.wakeAt = () => b.at;
        const y = L.floor(b.x, b.z) - 0.05, turn = r() * 6.28, k = low ? 6 : 8, big = 1.25 + r() * 0.45;
        ice.spike([b.x, y, b.z], [b.x, y + 0.6 * big, b.z], 0.1, 4, FROST, [0.12, 0.6]);
        for (let i = 0; i < k; i++) {
          const t = turn + i / k * 6.28, out = (0.2 + r() * 0.14) * big;
          ice.spike([b.x + Math.cos(t) * 0.04, y, b.z + Math.sin(t) * 0.04], [b.x + Math.cos(t) * out, y + (0.26 + r() * 0.2) * big, b.z + Math.sin(t) * out], 0.075, 3, i % 2 ? ICE : FROST, [0.08, 0.5]);
        }
      }
      // the fall: ribs of ice from the roof into the pool, bellied where the water once leapt, ragged at the hem
      ice.wakeAt = (y) => RIME_WAY_LENGTH + 1 + Math.max(0, y - base);
      const drops: Drop[] = [], ribs = low ? 13 : 19;
      let high = 0;
      for (let rank = 0; rank < 2; rank++) for (let i = 0; i < ribs; i++) {
        const u = ((i + (rank ? 0.5 : 0)) / (ribs - 1) * 2 - 1) * F.half + (r() - 0.5) * 0.1, edge = Math.abs(u) / F.half;
        const [x0, z0] = spot(u, -0.25 + rank * 0.35);
        if (!L.inside(x0, z0)) continue;
        const roof = shell.roofAt(x0, z0) + 0.2, foot = L.floor(x0, z0) - 0.1, tall = roof - foot;
        if (tall < 1.2) continue;
        high = Math.max(high, roof - base);
        const at = (h: number, out: number): [number, number, number] => { const [x, z] = spot(u, -0.25 + rank * 0.35 + out); return [x, foot + tall * h, z]; };
        const w = 0.2 + r() * 0.09, sides = low ? 5 : 6;
        // the front rank breaks off in the air toward the middle: the river stopped there
        const hem = rank ? 0.16 + 0.3 * (1 - edge) + r() * 0.12 : 0;
        ice.spike(at(1, 0), at(0.5, 0.2), w * 1.25, sides, ICE, [0.1, 0.34]);
        ice.spike(at(0.78, 0.08), at(hem, 0.26), w * 1.15, sides, i % 3 ? ICE : FROST, [0.16, 0.5]);
        if (!rank) ice.spike(at(-0.02, 0.12), at(0.45 + r() * 0.2, 0.1), w * 1.5, sides, ICE, [0.3, 0.24]);
        else if (i % 4 === 1) {
          const [x, y, z] = at(hem, 0.26);
          drops.push({ x: ox + x, y, z, fall: y - Math.max(base, L.floor(x, z)), every: 3 + r() * 2.5, phase: r() * 5 });
        }
      }
      // frozen spray where it meets the pool
      for (let i = 0, k = low ? 14 : 24; i < k; i++) {
        const [x, z] = spot((r() * 2 - 1) * F.half * 1.05, 0.25 + r() * 0.45), t = r() * 6.28, y = Math.min(base, L.floor(x, z)) - 0.1;
        if (L.inside(x, z)) ice.spike([x, y, z], [x + Math.cos(t) * 0.16, y + 0.35 + r() * 0.5, z + Math.sin(t) * 0.16], 0.09, 3, FROST, [0.1, 0.5]);
      }
      top = RIME_WAY_LENGTH + 2 + high;
      const mesh = tag(new THREE.Mesh(ice.geometry(), new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: { uWTime: WATER.uWTime, uReach },
        vertexShader: `attribute vec3 aIce; attribute vec2 aShine; attribute float aWake; varying vec3 vIce; varying vec2 vShine; varying float vWake; varying float vFar;
          void main(){ vIce = aIce; vShine = aShine; vWake = aWake; vec4 v = modelViewMatrix * vec4(position, 1.0); vFar = -v.z; gl_Position = projectionMatrix * v; }`,
        fragmentShader: `uniform float uWTime; uniform float uReach; varying vec3 vIce; varying vec2 vShine; varying float vWake; varying float vFar;
          const float END = ${RIME_WAY_LENGTH.toFixed(1)};
          void main(){
            // asleep it is dull ice; the light flares as it arrives, then stays and breathes
            float d = uReach - vWake, lit = smoothstep(0.0, 1.2, d), flare = lit * exp(-d * 0.55);
            float breath = 0.85 + 0.15 * sin(uWTime * 1.3 - vWake * 0.8);
            float twinkle = pow(max(0.0, sin(uWTime * (0.5 + vShine.x) + vShine.x * 61.0)), 24.0) * step(0.6, vShine.x);
            vec3 c = vIce * mix(0.6 * exp(-vFar * 0.03), 1.0, lit);
            float amber = 1.0 - smoothstep(END + 2.5, END + 6.5, vWake);
            // the warmth thins as it climbs the fall, and the last of the ice stays blue
            vec3 warm = mix(vec3(0.3, 0.5, 0.8), vec3(0.95, 0.36, 0.05), amber);
            c = mix(c, c * vec3(0.62, 0.3, 0.1), lit * amber);
            c += warm * lit * breath * (0.2 + 0.8 * vShine.y) * (0.55 + 0.45 * vShine.x);
            c += mix(warm, vec3(1.0, 0.85, 0.55), 0.4) * (flare * 0.6 + twinkle * 0.3 * lit) * (0.3 + vShine.y);
            gl_FragColor = vec4(c, 1.0);
          }`,
      })), "prop");
      mesh.name = "rime-trail";
      root.add(mesh, pools(ox, L, base, spot, uReach));

      const motes: Mote[] = [];
      for (let i = 0, k = low ? 16 : 34; i < k; i++) {
        const [x, z] = spot((r() * 2 - 1) * 2.4, 0.4 + r() * 2.6);
        if (L.inside(x, z)) motes.push({ x: ox + x, y: base + 0.3 + r() * 3, z, phase: r() * 40, period: 8 + r() * 7, size: 0.014 + r() * 0.014 });
      }
      sound = dripSounds(audio, drops, 740);
      root.add(caveAir("rime-fall-air", drops, motes, FROST.getHex()));
    },

    /** Local player, cave-local. Asleep until they walk under the ice at the mouth, and again once they are back outside it. */
    update(x: number, z: number) {
      sound?.(ox + x, z);
      const t = WATER.uWTime.value, dt = Math.min(0.1, Math.max(0, t - last)), at = rimeWayAt(x, z);
      last = t;
      if (z < RIME_CURTAIN.z - 1.5) { awake = false; next = 0; sung = false; uReach.value = 0; return; }
      if (!awake) {
        awake = true;
        // set down part way in: it wakes from where you stand
        uReach.value = Math.max(0, at - 4);
        next = RIME_BLOOMS.filter((b) => b.at <= uReach.value).length;
      }
      const goal = inSight(sketch, x, z) ? top : at < 0 ? 0 : Math.min(RIME_WAY_LENGTH, at + AHEAD);
      if (goal > uReach.value) uReach.value = Math.min(goal, uReach.value + dt * (uReach.value < RIME_WAY_LENGTH ? RUN : CLIMB));
      while (next < RIME_BLOOMS.length && RIME_BLOOMS[next].at <= uReach.value) {
        const b = RIME_BLOOMS[next], near = 1 - Math.hypot(b.x - x, b.z - z) / 18;
        if (near > 0) audio.tone(NOTES[next % NOTES.length] * 2, 0.5, "sine", 0.03 * near, { attack: 0.01 });
        next++;
      }
      if (!sung && uReach.value > RIME_WAY_LENGTH + 0.5) {
        sung = true;
        [262, 392, 523, 784, 1175, 1568].forEach((f, i) => audio.tone(f, 2.6 - i * 0.2, "sine", 0.06 - i * 0.007, { delay: i * 0.3, attack: 0.05 }));
      }
    },
  };
}

/** The light each bloom throws on the floor, and the fall's on the pool and the air before it: one draw call. */
function pools(ox: number, L: CaveLayout, base: number, spot: (u: number, v: number) => [number, number], uReach: { value: number }) {
  const pos: number[] = [], corner: number[] = [], glow: number[] = [], index: number[] = [];
  const quad = (p: [number, number, number][], wake: number, power: number) => {
    const n = pos.length / 3;
    p.forEach((v, i) => { pos.push(ox + v[0], v[1], v[2]); corner.push(i === 0 || i === 3 ? -1 : 1, i < 2 ? -1 : 1); glow.push(wake, power); });
    index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  };
  for (const b of RIME_BLOOMS) {
    const s = 1.6;
    quad([[-s, -s], [s, -s], [s, s], [-s, s]].map(([a, c]) => [b.x + a, L.floor(b.x + a, b.z + c) + 0.07, b.z + c]), b.at, 0.75);
  }
  quad([[-3.2, -0.3], [3.2, -0.3], [3.2, 4.6], [-3.2, 4.6]].map(([u, v]) => { const [x, z] = spot(u, v); return [x, base + 0.05, z]; }), RIME_WAY_LENGTH + 2, 0.7);
  quad([[-3, 0], [3, 0], [3, 6], [-3, 6]].map(([u, h]) => { const [x, z] = spot(u, 0.75); return [x, base + h - 0.6, z]; }), RIME_WAY_LENGTH + 3.5, 0.3);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aCorner", new THREE.Float32BufferAttribute(corner, 2));
  g.setAttribute("aGlow", new THREE.Float32BufferAttribute(glow, 2));
  g.setIndex(index);
  const mesh = tag(new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uReach },
    vertexShader: `attribute vec2 aCorner; attribute vec2 aGlow; uniform float uReach; varying vec2 vC; varying float vK;
      void main(){ float d = uReach - aGlow.x, lit = smoothstep(0.0, 1.2, d); vC = aCorner; vK = aGlow.y * lit * (1.0 + 1.2 * exp(-d * 0.55)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec2 vC; varying float vK; void main(){ float k = max(0.0, 1.0 - length(vC)); gl_FragColor = vec4(vec3(1.0, 0.47, 0.12) * k * k * vK, 1.0); }`,
  })), "fx");
  mesh.name = "rime-trail-light";
  mesh.renderOrder = 3;
  return mesh;
}
