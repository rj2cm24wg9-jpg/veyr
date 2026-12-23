import * as THREE from "three";
import { CAVE_SKETCHES, curtainTip, inSight, RIME_COLUMNS, RIME_CURTAIN } from "../data/caveSketch";
import { onRoomWall, type CaveLayout } from "../data/caves";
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
 * The way into Rimefall (data/caveSketch.ts says where the ice hangs): a curtain of dripping icicles
 * across the first chamber, frozen falls either side and hoarfrost up the walls. Walking under it is
 * how the cave's name is learned: the ice rings and the light runs out through the frost from where
 * you stand. Two draw calls on any tier: the ice, and the drops and ice-dust in the air.
 */

/** How fast the light runs through the frost, and how long before it has passed out of the chamber. */
const RUN = 7.5, SPENT = 4;

export function rimeGate(ox: number, L: CaveLayout, low: boolean, col: Colliders, audio: Audio) {
  const sketch = CAVE_SKETCHES.find((s) => s.id === "rimefall")!, room = L.rooms[sketch.room];
  const lights: CaveLight[] = [], glows: Glow[] = [];
  for (const c of RIME_COLUMNS) {
    lights.push({ x: ox + c.x, y: L.floor(c.x, c.z) + 1.6, z: c.z, color: 0x5fa8ff, reach: 5.5, power: 1.3 });
    glows.push({ x: ox + c.x, y: L.floor(c.x, c.z) + 1.2, z: c.z, size: 2.2, color: 0x6fb6ff });
    col.circle(ox + c.x, c.z, 0.55 * c.s);
  }
  const uRun = { value: SPENT * RUN }, uFrom = { value: new THREE.Vector3() };
  let sound: ((x: number, z: number) => void) | null = null;
  let armed = true, rang = -99;

  return {
    sketch, lights, glows,
    spots: RIME_COLUMNS.map((c): [number, number] => [c.x, c.z]),
    inSight: (x: number, z: number) => inSight(sketch, x, z),

    build(root: THREE.Object3D, shell: CaveShell) {
      const r = rng(7331), ice = iceMaker(ox, shell, r), spike = ice.spike, deep = ICE, white = FROST;

      // the curtain: two ranks of icicles, long at the sides and high over the way through
      const drops: Drop[] = [], hang = (x: number, z: number, lift: number, w: number) => {
        if (shell.wallDist(x, z) < 0.15) return;
        const f = L.floor(x, z), roof = shell.roofAt(x, z) + 0.15, tip = f + curtainTip(x) + lift;
        if (roof - tip < 0.35) return;
        spike([x, roof, z], [x + (r() - 0.5) * 0.06, tip, z], w, low ? 5 : 7, deep, [0.12, 0.62]);
        return { x: ox + x, y: tip, z, fall: tip - f - 0.04 };
      };
      const step = low ? 0.34 : 0.26;
      for (let x = -RIME_CURTAIN.half; x <= RIME_CURTAIN.half; x += step) {
        const at = hang(x + (r() - 0.5) * 0.16, RIME_CURTAIN.z + (r() - 0.5) * 0.3, r() * 0.8, 0.07 + r() * 0.07);
        if (at && at.fall > 1.2 && drops.length < 7 && r() < 0.35) drops.push({ ...at, every: 2.3 + r() * 2.6, phase: r() * 5 });
        hang(x + r() * step, RIME_CURTAIN.z + 0.6 + r() * 0.3, 0.7 + r() * 0.8, 0.05 + r() * 0.06);
      }
      // the frozen falls: ribs of ice from roof to floor, flared where they meet it
      for (const c of RIME_COLUMNS) for (let i = 0; i < 9; i++) {
        const t = i / 9 * 6.28, d = (i ? 0.34 : 0) * c.s, x = c.x + Math.cos(t) * d, z = c.z + Math.sin(t) * d, f = L.floor(x, z), roof = shell.roofAt(x, z) + 0.2;
        spike([x, roof, z], [x, f + 0.3 + r() * 0.5, z], 0.26 * c.s, 6, deep, [0.1, 0.42]);
        spike([x + Math.cos(t) * 0.12, f - 0.1, z + Math.sin(t) * 0.12], [x, f + 1.1 + r() * 1.1, z], 0.3 * c.s, 6, deep, [0.3, 0.2]);
      }
      // hoarfrost: sprays of blades along the foot of the walls, thickest near the curtain, and a few up the rock
      const spray = (x: number, y: number, z: number, out: number, size: number, up: number) => {
        for (let i = 0, k = low ? 6 : 9; i < k; i++) {
          const t = out + (r() - 0.5) * 2.4, len = size * (0.5 + r() * 0.7), lean = 0.25 + r() * 0.7;
          spike([x, y, z], [x + Math.cos(t) * len * lean, y + len * up * (1.1 - lean * 0.5), z + Math.sin(t) * len * lean], 0.022 + size * 0.05, 3, white, [0.05, 0.55]);
        }
      };
      for (let i = 0, k = low ? 34 : 56; i < k; i++) {
        const t = i / k * Math.PI * 2 + r() * 0.12, at = onRoomWall(L, room, t, 0.12 + r() * 0.25);
        if (!at) continue;
        spray(at[0], L.floor(at[0], at[1]) - 0.03, at[1], t + Math.PI, 0.28 + r() * 0.34, 1);
      }

      const mesh = tag(new THREE.Mesh(ice.geometry(), new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: { uWTime: WATER.uWTime, uRun, uFrom },
        vertexShader: `attribute vec3 aIce; attribute vec2 aShine; varying vec3 vIce; varying vec2 vShine; varying vec3 vAt;
          void main(){ vIce = aIce; vShine = aShine; vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `uniform float uWTime; uniform float uRun; uniform vec3 uFrom; varying vec3 vIce; varying vec2 vShine; varying vec3 vAt;
          void main(){
            // a facet here and there catches the lamp; when the ice rings, the light runs through all of it
            float twinkle = pow(max(0.0, sin(uWTime * (0.5 + vShine.x) + vShine.x * 61.0)), 24.0) * step(0.6, vShine.x);
            float d = distance(vAt, uFrom) - uRun;
            float run = d > 0.0 ? exp(-d * d * 3.0) : exp(d * 0.9);
            vec3 c = vIce + vec3(0.7, 0.85, 1.0) * twinkle * 0.35 * vShine.y;
            gl_FragColor = vec4(c + vec3(0.55, 0.8, 1.0) * run * (0.35 + 0.65 * vShine.x) * (0.4 + vShine.y), 1.0);
          }`,
      })), "prop");
      mesh.name = "rime-ice";
      const motes: Mote[] = [];
      for (let i = 0, k = low ? 22 : 44; i < k; i++) {
        const x = (r() - 0.5) * 8, z = 3 + r() * 6;
        if (L.inside(x, z)) motes.push({ x: ox + x, y: L.floor(x, z) + 0.3 + r() * 2.4, z, phase: r() * 40, period: 9 + r() * 7, size: 0.012 + r() * 0.014 });
      }
      sound = dripSounds(audio, drops, 980);
      root.add(mesh, caveAir("rime-air", drops, motes, FROST.getHex()));
    },

    /** Local player, cave-local: rings the ice as they pass under it, once each time they come in. */
    update(x: number, z: number) {
      sound?.(ox + x, z);
      const t = WATER.uWTime.value;
      if (z < RIME_CURTAIN.z - 1.5) armed = true;
      else if (armed && inSight(sketch, x, z)) {
        armed = false;
        rang = t;
        uFrom.value.set(ox + x, L.floor(x, z) + 1.4, z);
        [1318, 1760, 1976, 2637, 3520].forEach((f, i) => audio.tone(f, 1.5 - i * 0.12, "sine", 0.055 - i * 0.007, { delay: i * 0.11, attack: 0.01 }));
      }
      uRun.value = Math.min(SPENT, Math.max(0, t - rang)) * RUN;
    },
  };
}
