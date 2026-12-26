import * as THREE from "three";
import { CAVE_SKETCHES, HOLLOW_BLOOMS, HOLLOW_CAPLETS, HOLLOW_CAPS, HOLLOW_WAY_LENGTH, hollowWayAt, inSight, RIME_CURTAIN } from "../data/caveSketch";
import type { CaveLayout } from "../data/caves";
import type { Audio } from "../engine/audio";
import { WATER } from "../engine/kit";
import { rng } from "../engine/noise";
import type { CaveLight, CaveShell } from "./cave";
import { caveAir, dripSounds, type Drop, type Mote } from "./caveAir";
import type { Dressing } from "./caveKit";
import type { Colliders } from "./collide";
import { AMBER, capGeometry, HONEY, SKIN, type Placer } from "./glowcapGrotto";
import type { Glow } from "./props";
import { bloom, FROST, ICE, iceMaker, lightPools, wakingIce, type Uniform } from "./rimeIce";

/**
 * The Warm Hollow, where the warmth Rimefall takes from every lamp ends up (data/caveSketch.ts says where it all stands).
 * What the Stilled Fall cannot hold runs on through the shaft and up the crawl, to a ring of glowcaps grown tall on it round
 * a cache. Open the cache and the light turns: from then on it runs home, all the way to the mouth.
 */
const AHEAD = 9, RUN = 7;

export function warmHollow(ox: number, L: CaveLayout, low: boolean, col: Colliders, audio: Audio, found: (id: string) => boolean, uHome: Uniform) {
  const sketch = CAVE_SKETCHES.find((s) => s.id === "warmhollow")!, room = L.rooms[sketch.room];
  const lights: CaveLight[] = [], glows: Glow[] = [];
  for (const c of HOLLOW_CAPS) {
    const y = L.floor(c.x, c.z) + c.h * 0.6;
    lights.push({ x: ox + c.x, y, z: c.z, color: AMBER, reach: 2.6 + c.h, power: 1.1 + c.h * 0.5 });
    glows.push({ x: ox + c.x, y, z: c.z, size: 1 + c.h * 0.8, color: AMBER });
    col.circle(ox + c.x, c.z, 0.16 + c.h * 0.14);
  }
  // up the crawl they light the rock more and more, so from the shaft it is a warm crack in a cold wall
  HOLLOW_CAPLETS.forEach((c, i) => {
    const y = L.floor(c.x, c.z) + 0.3;
    if (i % 2 === 0) lights.push({ x: ox + c.x, y: y + 0.3, z: c.z, color: HONEY, reach: 2.8, power: 1.2 });
    glows.push({ x: ox + c.x, y, z: c.z, size: 0.8 * c.s, color: AMBER });
  });
  const uReach: Uniform = { value: 0 };
  let last = 0, sung = found(sketch.find!);
  uHome.value = sung ? 1 : 0;
  let sound: ((x: number, z: number) => void) | null = null;

  return {
    sketch, lights, glows,
    spots: [...HOLLOW_BLOOMS, ...HOLLOW_CAPS, ...HOLLOW_CAPLETS].map((c): [number, number] => [c.x, c.z]),
    inSight: (x: number, z: number) => inSight(sketch, x, z),

    build(root: THREE.Object3D, shell: CaveShell) {
      const r = rng(8801), ice = iceMaker(ox, shell, r), light = lightPools(ox, L.floor);
      for (const b of HOLLOW_BLOOMS) { bloom(ice, L, b, low, r); light.floor(b.x, b.z, 1.6, b.at, 0.75); }
      HOLLOW_CAPLETS.forEach((c, i) => { if (i % 2) light.floor(c.x, c.z, 1.3, c.at, 0.5); });
      light.floor(room.x, room.z, 2.6, HOLLOW_WAY_LENGTH - 0.5, 0.5);
      // the last of the cold hangs from the hollow's roof, thawing
      ice.wakeAt = () => HOLLOW_WAY_LENGTH + 9;
      const drops: Drop[] = [];
      for (let i = 0, n = low ? 9 : 15; i < n; i++) {
        const a = r() * 6.28, d = 0.5 + r() * 1.7, x = room.x + Math.cos(a) * d, z = room.z + Math.sin(a) * d, roof = shell.roofAt(x, z) + 0.15, tip = roof - 0.5 - r() * 0.7;
        ice.spike([x, roof, z], [x, tip, z], 0.09 + r() * 0.05, low ? 4 : 5, i % 2 ? ICE : FROST, [0.12, 0.5]);
        if (i % 3 === 0) drops.push({ x: ox + x, y: tip, z, fall: tip - L.floor(x, z), every: 2.4 + r() * 2.2, phase: r() * 4 });
      }
      const frost = wakingIce(ice.geometry(), uReach, uHome, HOLLOW_WAY_LENGTH + 1), pools = light.mesh(uReach, uHome, HOLLOW_WAY_LENGTH + 1);
      frost.name = "warm-hollow-frost";
      pools.name = "warm-hollow-light";
      const motes: Mote[] = [];
      for (let i = 0, n = low ? 22 : 46; i < n; i++) {
        const c = HOLLOW_CAPS[i % HOLLOW_CAPS.length], a = r() * 6.28, d = 0.2 + r() * 1.2;
        motes.push({ x: ox + c.x + Math.cos(a) * d, y: L.floor(c.x, c.z) + 0.3 + r() * c.h, z: c.z + Math.sin(a) * d, phase: r() * 40, period: 7 + r() * 6, size: 0.016 + r() * 0.018 });
      }
      sound = dripSounds(audio, drops);
      root.add(frost, pools, caveAir("warm-hollow-air", drops, motes, HONEY));
    },

    /** The glowcaps, into the cave's merged glow mesh. */
    dress(o: { glow: Dressing; caplet: THREE.BufferGeometry; set: Placer }) {
      const r = rng(5521), cap = capGeometry(low ? 11 : 18), skin = new THREE.Color(SKIN);
      for (const c of HOLLOW_CAPS) {
        // they lean in over the cache
        const a = Math.atan2(room.z - c.z, room.x - c.x), lean = 0.1 + r() * 0.08;
        o.glow.add(cap, o.set(c.x, L.floor(c.x, c.z), c.z, 0, c.h * 0.85, c.h, Math.sin(a) * lean, -Math.cos(a) * lean), skin, null, 0.95);
      }
      for (const c of HOLLOW_CAPLETS) o.glow.add(o.caplet, o.set(c.x, L.floor(c.x, c.z) - 0.02, c.z, r() * 6.28, c.s), skin, null, 0.52);
      cap.dispose();
    },

    /** Local player, cave-local. `full`: the fall has all the light it can hold, so the rest comes on this way. */
    update(x: number, z: number, full: boolean) {
      sound?.(ox + x, z);
      const t = WATER.uWTime.value, dt = Math.min(0.1, Math.max(0, t - last)), at = hollowWayAt(x, z);
      last = t;
      const home = found(sketch.find!);
      // once it runs home it stays lit; before that it goes cold again with the rest when you leave
      if (z < RIME_CURTAIN.z - 1.5) uReach.value = 0;
      const goal = home ? HOLLOW_WAY_LENGTH + 2 : at >= 0 && (full || at > 6) ? Math.min(HOLLOW_WAY_LENGTH + 2, at + AHEAD) : 0;
      if (goal > uReach.value) uReach.value = Math.min(goal, uReach.value + dt * RUN);
      uHome.value = Math.min(1, Math.max(0, uHome.value + (home ? dt : -dt) * 0.8));
      if (home && !sung) [1568, 1175, 784, 523, 392].forEach((f, i) => audio.tone(f, 2.2, "sine", 0.045, { delay: 0.5 + i * 0.28, attack: 0.04 }));
      sung = home;
    },
  };
}
