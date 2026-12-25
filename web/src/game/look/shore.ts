/**
 * The wet margin of a stream: a band of dark pebbles and mud draped over the ground from just under the water to half a
 * metre above it. The stones are the same ones, in the same places, as the water shows on its bed (look/water.ts), so
 * the bank runs down into the stream with no seam. One draw for all the streams, and none on Low.
 */
import * as THREE from "three";
import { tag } from "../engine/tag.ts";
import { pebbleTex } from "./watertex.ts";
import { SKYLESS } from "./weathered.ts";

type Line = readonly { x: number; z: number; y: number }[];
/** columns from the shallows outward, on each side */
const COLS = 9;

export function shoreGeometry(courses: readonly { line: Line; half: number; keep?: (x: number, z: number) => number }[], heightAt: (x: number, z: number) => number): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], wet: number[] = [], idx: number[] = [];
  for (const { line, half, keep } of courses) for (const side of [-1, 1]) {
    const first = pos.length / 3;
    line.forEach((s, i) => {
      const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const nx = (-(b.z - a.z) / l) * side, nz = ((b.x - a.x) / l) * side;
      // find the waterline, and lay the columns evenly either side of it
      let edge = half * 0.35;
      while (edge < half + 2 && heightAt(s.x + nx * edge, s.z + nz * edge) < s.y) edge += 0.15;
      for (let k = 0; k < COLS; k++) {
        const off = edge - 0.7 + (k / (COLS - 1)) * 2.9, x = s.x + nx * off, z = s.z + nz * off, y = heightAt(x, z), up = y - s.y;
        pos.push(x, y + 0.035, z);
        const dx = heightAt(x + 0.4, z) - heightAt(x - 0.4, z), dz = heightAt(x, z + 0.4) - heightAt(x, z - 0.4), n = Math.hypot(dx, 0.8, dz);
        nor.push(-dx / n, 0.8 / n, -dz / n);
        const ends = Math.min(1, i / 2, (line.length - 1 - i) / 2);
        wet.push(up, (k === 0 || k === COLS - 1 ? 0 : 1) * ends * (keep?.(x, z) ?? 1));
        if (i && k) {
          const q = first + i * COLS + k, quad = [q, q - 1, q - COLS - 1, q, q - COLS - 1, q - COLS];
          idx.push(...(side > 0 ? quad : quad.reverse()));
        }
      }
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("aWet", new THREE.Float32BufferAttribute(wet, 2));
  g.setIndex(idx);
  return g;
}

export function shore(courses: Parameters<typeof shoreGeometry>[0], heightAt: (x: number, z: number) => number): THREE.Mesh {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uPebble = { value: pebbleTex() };
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 aWet; varying vec2 vWet; varying vec3 vSP;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWet = aWet; vSP = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    shader.fragmentShader = SKYLESS + shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vWet; varying vec3 vSP; uniform sampler2D uPebble; float shWet, shHigh;")
      .replace("#include <color_fragment>", /* glsl */ `#include <color_fragment>
        vec4 sm = texture2D(uPebble, vSP.xz * 0.52), lg = texture2D(uPebble, vSP.zx * 0.19 + 0.31), br = texture2D(uPebble, vSP.xz * 0.043 + 0.17);
        shHigh = max(sm.a, lg.a * smoothstep(0.25, 0.7, lg.a));
        // the wet reaches higher in some places than in others
        float reach = vWet.x + (br.a - 0.5) * 0.22 + (lg.a - 0.5) * 0.08;
        shWet = smoothstep(0.34, 0.06, reach);
        vec3 mud = vec3(0.085, 0.064, 0.038);
        vec3 st = mix(sm.rgb, lg.rgb, smoothstep(0.25, 0.7, lg.a) * 0.75);
        diffuseColor.rgb = mix(mud, st, smoothstep(0.08, 0.42, shHigh + (br.g - 0.3) * 0.4)) * mix(1.05, 0.5, shWet);
        // it breaks up into single stones before it gives way to the turf
        float a = smoothstep(0.55, 0.2, reach);
        diffuseColor.a = vWet.y * clamp(smoothstep(0.0, 0.35, a * 1.35 - (1.0 - shHigh) * 0.75 - (br.a - 0.35) * 0.5), 0.0, 1.0);`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(0.85, mix(0.42, 0.2, shHigh), shWet);")
      .replace("#include <normal_fragment_maps>", /* glsl */ `#include <normal_fragment_maps>
        {
          vec2 g = vec2(texture2D(uPebble, vSP.xz * 0.52 + vec2(0.004, 0.0)).a - sm.a, texture2D(uPebble, vSP.xz * 0.52 + vec2(0.0, 0.004)).a - sm.a);
          normal = normalize(normal - (viewMatrix * vec4(g.x, 0.0, g.y, 0.0)).xyz * 1.6);
        }`);
  };
  mat.customProgramCacheKey = () => "shore2";
  const mesh = tag(new THREE.Mesh(shoreGeometry(courses, heightAt), mat), "terrain");
  mesh.name = "shore";
  mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  return mesh;
}
