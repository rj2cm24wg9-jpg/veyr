import * as THREE from "three";
import { ORES, SEAMS } from "../data/mining";
import { ZONES, type ZoneId } from "../data/zones";
import { rockGeo } from "../engine/kit";
import type { Colliders } from "./collide";
import type { SeamNode } from "./nodes";

/** Two instanced meshes per zone: loose rocks and tall deposits. Crack depth is per instance. */
export function seamNodes(root: THREE.Object3D, zone: ZoneId, ground: (x: number, z: number) => number, col?: Colliders, revealed?: (id: string) => boolean): SeamNode[] {
  const out: SeamNode[] = [];
  const at = SEAMS.filter((s) => s.zone === zone);
  for (const face of [false, true]) {
    const seams = at.filter((s) => s.face === face);
    if (!seams.length) continue;
    const geo = rockGeo(face ? 963 : 337, false, 0x938683);
    const damage = new THREE.InstancedBufferAttribute(new Float32Array(seams.length), 1).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("aCrack", damage);
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>
          attribute float aCrack;
          varying float vCrack;
          varying vec3 vRock, vOre;`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          vCrack = aCrack;
          vRock = position;
          vOre = instanceColor;`);
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>
          varying float vCrack;
          varying vec3 vRock, vOre;`)
        .replace("#include <color_fragment>", `
          vec3 p = vRock;
          float u = atan(p.z, p.x);
          float stripe = sin(13.0*p.y + 3.0*u + 0.7*sin(u*7.0));
          float flecks = sin(19.0*p.x + p.z*3.0) * cos(17.0*p.z - p.y*14.0);
          float ore = smoothstep(0.75, 0.96, stripe) * smoothstep(-0.5, 0.2, flecks);
          float crackA = abs(sin(3.0*u + p.y*3.0 + 0.4*sin(p.y*26.0 + u*3.0)));
          float crackB = abs(p.y - 0.33*sin(u*3.0) - 0.09*sin(u*17.0));
          float crackC = abs(sin(5.0*u - p.y*8.0 + 0.4*sin(u*13.0)));
          float fissure = min(crackA, min(vCrack > 0.45 ? crackB*4.0 : 1.0, vCrack > 0.65 ? crackC : 1.0));
          float crack = step(0.01, vCrack) * (1.0 - smoothstep(0.04, 0.09 + vCrack*0.15, fissure));
          vec3 base = mix(vec3(0.22, 0.19, 0.18), vOre, ore*0.94);
          diffuseColor.rgb *= mix(base, vec3(0.021, 0.014, 0.013), crack*0.95);
        `);
    };
    const mesh = new THREE.InstancedMesh(geo, mat, seams.length);
    mesh.name = face ? "mining-rock-faces" : "mining-rocks";
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.receiveShadow = true;
    root.add(mesh);
    const transform = new THREE.Object3D();
    for (const [i, s] of seams.entries()) {
      const data = ORES[s.ore];
      const x = ZONES[zone].ox + s.x, z = s.z, y = ground(x, z);
      let shown = -1;
      const showDamage = (left: number) => {
        if (revealed && !revealed(s.id)) left = -2;
        if (shown === left) return;
        shown = left;
        const intact = left > 0;
        const sz = (face ? 1.75 : 1.25) * (1 + (i % 5) * 0.035);
        transform.position.set(x, y + (intact ? (face ? 0.95 : 0.42) : 0.08), z);
        transform.rotation.y = zone === "mine" ? 0.18 * i : i * 2.399;
        transform.scale.set(sz, intact ? sz * (face ? 2.1 : 1.4) : 0.32, intact ? sz * (face ? 0.75 : 0.92) : 0.8);
        if (left === -2) transform.scale.setScalar(0.0001);
        else if (!intact) transform.scale.x *= 0.54;
        transform.updateMatrix();
        mesh.setMatrixAt(i, transform.matrix);
        mesh.instanceMatrix.needsUpdate = true;
        damage.setX(i, 1 - Math.max(0, left) / data.hits);
        damage.needsUpdate = true;
      };
      mesh.setColorAt(i, new THREE.Color(data.color));
      showDamage(data.hits);
      col?.circle(x, z, face ? 1.35 : 1, () => shown > 0);
      out.push({ id: s.id, item: data.item, kind: s.ore, tier: data.tier, max: data.hits, seal: null, x, y, z, seam: s, showDamage });
    }
    mesh.computeBoundingSphere();
  }
  return out;
}
