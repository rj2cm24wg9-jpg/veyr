import * as THREE from "three";
import { CAVE_SKETCHES, inSight, RIME_BLOOMS, RIME_CURTAIN, RIME_WAY_LENGTH, rimeWayAt, STILLED_FALL } from "../data/caveSketch";
import type { CaveLayout } from "../data/caves";
import type { Audio } from "../engine/audio";
import { WATER } from "../engine/kit";
import { rng } from "../engine/noise";
import type { CaveLight, CaveShell } from "./cave";
import { caveAir, dripSounds, type Drop, type Mote } from "./caveAir";
import type { Colliders } from "./collide";
import type { Glow } from "./props";
import { bloom, FROST, ICE, iceMaker, lightPools, wakingIce, type Uniform } from "./rimeIce";

/**
 * What Rimefall's ice does with the warmth it takes from your lamp (data/caveSketch.ts says where it all stands). It runs on
 * down the cave from one frost bloom to the next, amber in the blue, always a little ahead of you, to the Black Pool, where it climbs the
 * Stilled Fall. One number drives it: how many metres down the way the light has run; past the end, how far up the ice.
 */

/** How far ahead of you the light waits, how fast it runs, and how fast it climbs. */
const AHEAD = 11, RUN = 8, CLIMB = 2.6;
const NOTES = [523, 587, 698, 784, 880, 1047];

/** `uHome` is 1 once the light has been sent home (world/warmHollow.ts): from then on it runs back toward the mouth. */
export function rimeTrail(ox: number, L: CaveLayout, low: boolean, col: Colliders, audio: Audio, uHome: Uniform) {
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
      for (const b of RIME_BLOOMS) bloom(ice, L, b, low, r);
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
      const mesh = wakingIce(ice.geometry(), uReach, uHome, RIME_WAY_LENGTH);
      mesh.name = "rime-trail";
      root.add(mesh, pools(ox, L, base, spot, uReach, uHome));

      const motes: Mote[] = [];
      for (let i = 0, k = low ? 16 : 34; i < k; i++) {
        const [x, z] = spot((r() * 2 - 1) * 2.4, 0.4 + r() * 2.6);
        if (L.inside(x, z)) motes.push({ x: ox + x, y: base + 0.3 + r() * 3, z, phase: r() * 40, period: 8 + r() * 7, size: 0.014 + r() * 0.014 });
      }
      sound = dripSounds(audio, drops, 740);
      root.add(caveAir("rime-fall-air", drops, motes, FROST.getHex()));
    },

    /** Whether the fall has taken all the light it can hold, and the rest runs on past it. */
    full: () => uReach.value > RIME_WAY_LENGTH + 4,

    /** Local player, cave-local. Asleep until they walk under the ice at the mouth, and again once they are back outside it. */
    update(x: number, z: number) {
      sound?.(ox + x, z);
      const t = WATER.uWTime.value, dt = Math.min(0.1, Math.max(0, t - last)), at = rimeWayAt(x, z);
      last = t;
      // sent home, the light stands along the whole way, on this visit and every one after
      if (uHome.value > 0) { uReach.value = Math.max(uReach.value, RIME_WAY_LENGTH); next = RIME_BLOOMS.length; awake = true; }
      else if (z < RIME_CURTAIN.z - 1.5) { awake = false; next = 0; sung = false; uReach.value = 0; return; }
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

/** The light each bloom throws on the floor, and the fall's on the pool and the air before it. */
function pools(ox: number, L: CaveLayout, base: number, spot: (u: number, v: number) => [number, number], uReach: Uniform, uHome: Uniform) {
  const p = lightPools(ox, L.floor);
  for (const b of RIME_BLOOMS) p.floor(b.x, b.z, 1.6, b.at, 0.75);
  p.quad([[-3.2, -0.3], [3.2, -0.3], [3.2, 4.6], [-3.2, 4.6]].map(([u, v]) => { const [x, z] = spot(u, v); return [x, base + 0.05, z]; }), RIME_WAY_LENGTH + 2, 0.7);
  p.quad([[-3, 0], [3, 0], [3, 6], [-3, 6]].map(([u, h]) => { const [x, z] = spot(u, 0.75); return [x, base + h - 0.6, z]; }), RIME_WAY_LENGTH + 3.5, 0.3);
  const mesh = p.mesh(uReach, uHome, RIME_WAY_LENGTH);
  mesh.name = "rime-trail-light";
  return mesh;
}
