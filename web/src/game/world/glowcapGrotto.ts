import * as THREE from "three";
import { CAPLETS, CAVE_SKETCHES, DRIPS, GLOWCAPS, inSight } from "../data/caveSketch";
import type { CaveLayout } from "../data/caves";
import type { Audio } from "../engine/audio";
import { WATER } from "../engine/kit";
import { rng } from "../engine/noise";
import { tag } from "../engine/tag";
import type { CaveLight, CaveShell } from "./cave";
import type { Dressing } from "./caveKit";
import type { Colliders } from "./collide";
import type { Glow } from "./props";

/**
 * The Glowcap Grotto in Moss Hollow (data/caveSketch.ts says where everything stands): tall amber
 * glowcaps whose light pools on the violet rock, and stone that drips into still water. The caps
 * and the dripstone are merged into the cave's own dressing and their light is baked into the rock,
 * so the grotto adds two draw calls on any tier: the pools, and the drops and spores in the air.
 */

const AMBER = 0xffa038, HONEY = 0xffb95c, SKIN = 0xffa51c, POOL = 0x3fb7c4;
const GRAVITY = 9.8;

/** A glowcap one metre tall. `color.x` is how brightly each part burns: gills hottest, crown dimmest. */
function capGeometry(segments: number) {
  const profile: [r: number, y: number, burn: number][] = [
    [0.11, -0.04, 0.22], [0.07, 0.3, 0.4], [0.075, 0.78, 0.8], [0.3, 0.74, 1], [0.47, 0.64, 0.92],
    [0.5, 0.67, 0.72], [0.43, 0.82, 0.42], [0.27, 0.94, 0.28], [0.001, 1, 0.22],
  ];
  const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments);
  const n = g.getAttribute("position").count, burn = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const ring = i % profile.length, around = Math.floor(i / profile.length) % segments;
    burn.fill(profile[ring][2] * (0.93 + 0.07 * Math.sin(around * 2.4 + ring)), i * 3, i * 3 + 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(burn, 3));
  const flat = g.toNonIndexed();
  g.dispose();
  return flat;
}

type Placer = (x: number, y: number, z: number, yaw: number, sx: number, sy?: number, tiltX?: number, tiltZ?: number) => THREE.Matrix4;

export function glowcapGrotto(ox: number, L: CaveLayout, low: boolean, col: Colliders, audio: Audio) {
  const sketch = CAVE_SKETCHES.find((s) => s.id === "glowcaps")!;
  const lights: CaveLight[] = [], glows: Glow[] = [];
  for (const c of GLOWCAPS) {
    const y = L.floor(c.x, c.z) + c.h * 0.6;
    lights.push({ x: ox + c.x, y, z: c.z, color: AMBER, reach: 2.7 + c.h * 1.25, power: 1.9 + c.h * 0.8 });
    glows.push({ x: ox + c.x, y, z: c.z, size: 1.2 + c.h * 0.9, color: AMBER });
    col.circle(ox + c.x, c.z, 0.16 + c.h * 0.14);
  }
  for (const c of CAPLETS) {
    const y = L.floor(c.x, c.z) + 0.3;
    lights.push({ x: ox + c.x, y, z: c.z, color: HONEY, reach: 2.2, power: 1.1 });
    glows.push({ x: ox + c.x, y, z: c.z, size: 0.9 * c.s, color: AMBER });
  }
  for (const d of DRIPS) if (d.r) lights.push({ x: ox + d.x, y: L.floor(d.x, d.z) + 0.5, z: d.z, color: POOL, reach: 3.2, power: 0.7 });

  /** How long the stalactite over a drip is, and where its tip hangs. */
  const stone = (shell: CaveShell, d: (typeof DRIPS)[number]) => {
    const roof = shell.roofAt(d.x, d.z), scale = Math.max(0.5, Math.min(1.5, (roof - L.floor(d.x, d.z) - 2.1) / 2.1));
    return { scale, foot: roof + 0.3 - 2.1 * scale };
  };
  const falls: number[] = DRIPS.map(() => 0);
  const landed = DRIPS.map(() => -1);

  return {
    sketch, lights, glows,
    /** spots the cave's scattered stone and crystal keep off */
    spots: [...GLOWCAPS, ...CAPLETS, ...DRIPS].map((c): [number, number] => [c.x, c.z]),
    inSight: (x: number, z: number) => inSight(sketch, x, z),

    /** The pools, and the drops and drifting spores above them. */
    build(root: THREE.Object3D, shell: CaveShell) {
      const water = { pos: [] as number[], at: [] as number[], drip: [] as number[], index: [] as number[] };
      const air = { base: [] as number[], corner: [] as number[], kind: [] as number[], index: [] as number[] };
      const quad = (base: [number, number, number], kind: [number, number, number, number]) => {
        const n = air.base.length / 3;
        for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { air.base.push(...base); air.corner.push(u, v); air.kind.push(...kind); }
        air.index.push(n, n + 1, n + 2, n, n + 2, n + 3);
      };
      DRIPS.forEach((d, i) => {
        const f = L.floor(d.x, d.z), drop = stone(shell, d).foot - f - 0.05;
        falls[i] = Math.sqrt(2 * drop / GRAVITY);
        quad([ox + d.x, f + 0.05 + drop, d.z], [1, d.phase, d.every, drop]);
        if (!d.r) return;
        // the second drip over the big pool lands in the same water
        const other = DRIPS.findIndex((o, k) => k !== i && Math.hypot(o.x - d.x, o.z - d.z) < d.r);
        const o = other < 0 ? d : DRIPS[other];
        const rings = 5, seg = 26, n = water.pos.length / 3;
        for (let j = 0; j <= rings; j++) for (let k = 0; k < seg; k++) {
          const a = k / seg * Math.PI * 2, r = d.r * j / rings, x = d.x + Math.cos(a) * r, z = d.z + Math.sin(a) * r;
          water.pos.push(ox + x, L.floor(x, z) + 0.055, z);
          water.at.push(x - d.x, z - d.z, d.r, 0);
          water.drip.push(d.phase, d.every, falls[i], i, o.x - d.x, o.z - d.z, o.phase, o.every);
          if (j < rings) {
            const p = n + j * seg + k, q = n + j * seg + (k + 1) % seg;
            water.index.push(p, q, p + seg, q, q + seg, p + seg);
          }
        }
      });
      const r = rng(90210);
      for (let i = 0, n = low ? 26 : 54; i < n; i++) {
        const c = GLOWCAPS[i % GLOWCAPS.length], a = r() * 6.28, d = 0.3 + r() * 1.5;
        quad([ox + c.x + Math.cos(a) * d, L.floor(c.x, c.z) + 0.3 + r() * c.h, c.z + Math.sin(a) * d], [0, r() * 40, 7 + r() * 6, 0.018 + r() * 0.02]);
      }

      const wg = new THREE.BufferGeometry();
      wg.setAttribute("position", new THREE.Float32BufferAttribute(water.pos, 3));
      wg.setAttribute("aAt", new THREE.Float32BufferAttribute(water.at, 4));
      const wd = new THREE.InterleavedBuffer(new Float32Array(water.drip), 8);
      wg.setAttribute("aDripA", new THREE.InterleavedBufferAttribute(wd, 4, 0));
      wg.setAttribute("aDripB", new THREE.InterleavedBufferAttribute(wd, 4, 4));
      wg.setIndex(water.index);
      const pools = tag(new THREE.Mesh(wg, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        uniforms: { uWTime: WATER.uWTime, uDeep: { value: new THREE.Color(0x0d2a33) }, uWarm: { value: new THREE.Color(AMBER) }, uCool: { value: new THREE.Color(POOL) } },
        vertexShader: `attribute vec4 aAt; attribute vec4 aDripA; attribute vec4 aDripB;
          varying vec4 vAt; varying vec4 vA; varying vec4 vB;
          void main(){ vAt = aAt; vA = aDripA; vB = aDripB; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `uniform float uWTime; uniform vec3 uDeep; uniform vec3 uWarm; uniform vec3 uCool;
          varying vec4 vAt; varying vec4 vA; varying vec4 vB;
          float ring(vec2 p, float phase, float every, float fall){
            float age = mod(uWTime + phase - fall, every), d = length(p), front = age * 0.75;
            return (exp(-pow((d - front) * 13.0, 2.0)) + 0.6 * exp(-pow((d - front * 0.62) * 15.0, 2.0))) * exp(-age * 1.35);
          }
          void main(){
            vec2 p = vAt.xy; float a = atan(p.y, p.x);
            float edge = length(p) / (vAt.z * (0.86 + 0.08 * sin(a * 3.0 + vA.w) + 0.05 * sin(a * 7.0)));
            float rip = ring(p, vA.x, vA.y, vA.z) + ring(p - vB.xy, vB.z, vB.w, vA.z);
            float sway = sin(p.x * 5.0 + uWTime * 0.6) * sin(p.y * 4.2 - uWTime * 0.5);
            // the caps' light lies on the water inside a dark wet rim
            float warm = smoothstep(0.35, 0.95, edge) * max(0.0, 0.16 + 0.5 * sway);
            vec3 c = uDeep * (1.0 - 0.6 * smoothstep(0.8, 1.0, edge)) + uWarm * warm * 0.5 + uCool * (0.16 + 0.08 * sway) * smoothstep(1.02, 0.8, edge) + (uWarm * 0.5 + 0.35) * rip;
            gl_FragColor = vec4(c, smoothstep(1.0, 0.95, edge) * 0.92);
          }`,
      })), "water");
      pools.name = "grotto-pools";
      pools.renderOrder = 2;

      const ag = new THREE.BufferGeometry();
      ag.setAttribute("position", new THREE.Float32BufferAttribute(air.base, 3));
      ag.setAttribute("aCorner", new THREE.Float32BufferAttribute(air.corner, 2));
      ag.setAttribute("aKind", new THREE.Float32BufferAttribute(air.kind, 4));
      ag.setIndex(air.index);
      ag.computeBoundingSphere();
      ag.boundingSphere!.radius += 3;
      const drops = tag(new THREE.Mesh(ag, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        uniforms: { uWTime: WATER.uWTime, uWarm: { value: new THREE.Color(HONEY) } },
        // aKind: a drop is (1, phase, every, how far it falls), a spore (0, phase, period, size)
        vertexShader: `attribute vec2 aCorner; attribute vec4 aKind; uniform float uWTime; varying vec2 vC; varying float vA; varying float vDrop;
          void main(){
            vec3 p = position; vC = aCorner; vDrop = aKind.x; vec2 s;
            if (aKind.x > 0.5) {
              float t = mod(uWTime + aKind.y, aKind.z), y = 0.5 * ${GRAVITY.toFixed(1)} * t * t;
              // hangs and swells at the tip for the last part of the wait, then lets go
              float swell = smoothstep(aKind.z * 0.55, aKind.z, t);
              bool falling = y < aKind.w;
              p.y -= falling ? y : 0.03 * swell;
              s = falling ? vec2(0.022, 0.05 + 0.02 * t * 9.8 * 0.5) : vec2(0.03) * swell;
              vA = 1.0;
            } else {
              float t = uWTime / aKind.z + aKind.y, up = fract(t);
              p += vec3(sin(t * 5.1 + aKind.y) * 0.22, up * 1.3, cos(t * 4.3 + aKind.y) * 0.22);
              s = vec2(aKind.w); vA = 0.85 * sin(up * 3.1416);
            }
            vec4 v = modelViewMatrix * vec4(p, 1.0); v.xy += aCorner * s;
            gl_Position = projectionMatrix * v;
          }`,
        fragmentShader: `uniform vec3 uWarm; varying vec2 vC; varying float vA; varying float vDrop;
          void main(){ float k = smoothstep(1.0, 0.1, length(vC)); gl_FragColor = vec4(mix(uWarm, vec3(0.85, 0.95, 1.0), vDrop) * k * vA, 1.0); }`,
      })), "fx");
      drops.name = "grotto-air";
      drops.renderOrder = 4;
      root.add(pools, drops);
    },

    /** Caps and dripstone, into the cave's merged stone and glow meshes. `set` places a piece (cave-local). */
    dress(o: { stone: Dressing; glow: Dressing; rock: (k: string) => THREE.BufferGeometry; caplet: THREE.BufferGeometry; set: Placer; tint: (x: number, z: number) => THREE.Color; shell: CaveShell }) {
      const r = rng(4417), cap = capGeometry(low ? 11 : 18), skin = new THREE.Color(SKIN);
      for (const c of GLOWCAPS)
        o.glow.add(cap, o.set(c.x, L.floor(c.x, c.z), c.z, r() * 6.28, c.h * 0.95, c.h, (r() - 0.5) * 0.16, (r() - 0.5) * 0.16), skin, null, 0.95);
      for (const c of CAPLETS)
        o.glow.add(o.caplet, o.set(c.x, L.floor(c.x, c.z) - 0.02, c.z, r() * 6.28, c.s), skin, null, 0.52);
      cap.dispose();
      for (const d of DRIPS) {
        const s = stone(o.shell, d);
        o.stone.add(o.rock("stalactite_a"), o.set(d.x, s.foot, d.z, r() * 6.28, s.scale * 1.15, s.scale), o.tint(d.x, d.z), o.shell.lightAt);
        for (let i = 0; i < 3; i++) {
          const a = r() * 6.28, x = d.x + Math.cos(a) * (0.35 + r() * 0.3), z = d.z + Math.sin(a) * (0.35 + r() * 0.3), k = s.scale * (0.45 + r() * 0.3);
          o.stone.add(o.rock("stalactite_a"), o.set(x, o.shell.roofAt(x, z) + 0.3 - 2.1 * k, z, r() * 6.28, k * 1.2, k), o.tint(x, z), o.shell.lightAt);
        }
        if (!d.r) continue;
        // a rim of low stone on the side away from the path
        const side = Math.sign(d.x + 5.3);
        for (let i = 0; i < 5; i++) {
          const a = (side > 0 ? 0 : Math.PI) + (i - 2) * 0.5, x = d.x + Math.cos(a) * d.r * 0.98, z = d.z + Math.sin(a) * d.r * 0.98;
          if (o.shell.wallDist(x, z) < 0.1) continue;
          o.stone.add(o.rock(i % 2 ? "stalagmite_b" : "rubble_a"), o.set(x, L.floor(x, z) - 0.06, z, r() * 6.28, 0.4 + r() * 0.35), o.tint(x, z), o.shell.lightAt);
        }
      }
    },

    /** A soft note as each drop lands, quieter the further you stand from it. */
    update(x: number, z: number) {
      const t = WATER.uWTime.value;
      DRIPS.forEach((d, i) => {
        const n = Math.floor((t + d.phase - falls[i]) / d.every);
        if (n === landed[i]) return;
        const first = landed[i] < 0;
        landed[i] = n;
        const near = 1 - Math.hypot(x - d.x, z - d.z) / 13;
        if (first || near <= 0) return;
        const f = 620 + ((n * 7 + i * 3) % 5) * 95;
        audio.tone(f, 0.1, "sine", 0.07 * near, { to: f * 1.7 });
      });
    },
  };
}
