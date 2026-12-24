import * as THREE from "three";
import type { Audio } from "../engine/audio";
import { WATER } from "../engine/kit";
import { tag } from "../engine/tag";

/** What moves in a cave's air, in one draw call: drops that swell, let go and fall, and motes that drift. World coordinates. */
export type Drop = { x: number; y: number; z: number; fall: number; every: number; phase: number };
export type Mote = { x: number; y: number; z: number; phase: number; period: number; size: number };

const GRAVITY = 9.8;
export const fallTime = (fall: number) => Math.sqrt(2 * fall / GRAVITY);

export function caveAir(name: string, drops: readonly Drop[], motes: readonly Mote[], moteColor: number): THREE.Mesh {
  const base: number[] = [], corner: number[] = [], kind: number[] = [], index: number[] = [];
  const quad = (p: { x: number; y: number; z: number }, k: [number, number, number, number]) => {
    const n = base.length / 3;
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { base.push(p.x, p.y, p.z); corner.push(u, v); kind.push(...k); }
    index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  };
  for (const d of drops) quad(d, [1, d.phase, d.every, d.fall]);
  for (const m of motes) quad(m, [0, m.phase, m.period, m.size]);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(base, 3));
  g.setAttribute("aCorner", new THREE.Float32BufferAttribute(corner, 2));
  g.setAttribute("aKind", new THREE.Float32BufferAttribute(kind, 4));
  g.setIndex(index);
  g.computeBoundingSphere();
  g.boundingSphere!.radius += 3;
  const mesh = tag(new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uWTime: WATER.uWTime, uMote: { value: new THREE.Color(moteColor) } },
    // aKind: a drop is (1, phase, every, how far it falls), a mote (0, phase, period, size)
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
    fragmentShader: `uniform vec3 uMote; varying vec2 vC; varying float vA; varying float vDrop;
      void main(){ float k = smoothstep(1.0, 0.1, length(vC)); gl_FragColor = vec4(mix(uMote, vec3(0.85, 0.95, 1.0), vDrop) * k * vA, 1.0); }`,
  })), "fx");
  mesh.name = name;
  mesh.renderOrder = 4;
  return mesh;
}

/** Plays a soft note as each drop lands, quieter the further you stand from it. Call every frame with where the listener stands. */
export function dripSounds(audio: Audio, drops: readonly Drop[], pitch = 620) {
  const landed = drops.map(() => -1);
  return (x: number, z: number) => {
    drops.forEach((d, i) => {
      const n = Math.floor((WATER.uWTime.value + d.phase - fallTime(d.fall)) / d.every);
      if (n === landed[i]) return;
      const first = landed[i] < 0;
      landed[i] = n;
      const near = 1 - Math.hypot(x - d.x, z - d.z) / 13;
      if (first || near <= 0) return;
      const f = pitch + ((n * 7 + i * 3) % 5) * 95;
      audio.tone(f, 0.1, "sine", 0.07 * near, { to: f * 1.7 });
    });
  };
}
