/**
 * Rain standing on paving: one draw for a whole yard. Each pool is a flat square whose edge is drawn by the shader, so it
 * creeps along the joints with a soft wet margin instead of ending in the sides of a polygon.
 */
import * as THREE from "three";
import { SKYLESS } from "./weathered.ts";

export type Puddle = { x: number; z: number; r: number; turn: number };

export function puddles(spots: readonly Puddle[], y: number): THREE.Mesh {
  const pos: number[] = [], uv: number[] = [], own: number[] = [], idx: number[] = [];
  spots.forEach(({ x, z, r, turn }, i) => {
    const c = Math.cos(turn) * r * 1.5, s = Math.sin(turn) * r * 1.5;
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      pos.push(x + u * c - v * s * 0.7, y, z + u * s + v * c * 0.7);
      uv.push(u, v);
      own.push(r * 1.5, i * 7.31 + 3);
    }
    const b = i * 4;
    idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("aPool", new THREE.Float32BufferAttribute(own, 2));
  g.setIndex(idx);
  const mat = new THREE.MeshStandardMaterial({ color: 0x0f1216, roughness: 0.1, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, envMapIntensity: 0.4 });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec2 aPool; varying vec4 vPool;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPool = vec4(uv, aPool);");
    shader.fragmentShader = SKYLESS + shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec4 vPool; float poolWet;")
      .replace("#include <color_fragment>", /* glsl */ `#include <color_fragment>
        vec2 pm = vPool.xy * vPool.z * vec2(1.0, 0.7) + vPool.w;
        float lobes = vkMottle(pm * 1.1) * 0.55 + vkMottle(pm * 2.7 + 9.0) * 0.3 + vkMottle(pm * 8.0 + 4.0) * 0.15;
        float fill = 0.92 - length(vPool.xy) - (lobes - 0.36) * 0.95;
        float rim = smoothstep(1.0, 0.72, max(abs(vPool.x), abs(vPool.y)));
        // damp stone first, then a skin of water, then the pool
        poolWet = smoothstep(0.1, 0.3, fill) * rim;
        diffuseColor.a = smoothstep(-0.06, 0.16, fill) * 0.42 * rim + poolWet * 0.42;
        if (diffuseColor.a < 0.01) discard;`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(0.55, roughnessFactor, poolWet);");
  };
  mat.customProgramCacheKey = () => "puddles2";
  const m = new THREE.Mesh(g, mat);
  m.name = "puddles";
  m.receiveShadow = true;
  m.renderOrder = 1;
  return m;
}
