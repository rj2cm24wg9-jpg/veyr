import * as THREE from "three";
import { ORES, SEAMS, type Ore } from "../data/mining";
import { ZONES, type ZoneId } from "../data/zones";
import { rockGeo } from "../engine/kit";
import { tag } from "../engine/tag";
import { loadGobkit } from "../play/gobkit";
import type { Colliders } from "./collide";
import type { SeamNode } from "./nodes";

/**
 * PROG-02: the rarer ores wear a crown of their own crystal so they read apart at a glance, from the Meshy
 * library models already shipped for MESHY-ENV-01 (CC-BY-4.0, CREDITS.md; through the asset gate, no new files).
 * `size` is the crystal's height on a loose rock (a wall takes it larger); `glow` is how much of its own colour it
 * gives off; `tint` colours a shared model for a second ore. Common ores keep the stripes the rock shader draws.
 */
const CROWNS: Partial<Record<Ore, { url: string; size: number; glow?: number; tint?: number }>> = {
  amethyst: { url: "/models/over_crystal_amethyst_a.glb", size: 0.55 },
  ruby: { url: "/models/over_crystal_inferno_a.glb", size: 0.5, tint: 0xff5a6a },
  emberstone: { url: "/models/over_crystal_inferno_a.glb", size: 0.75, glow: 0.55 },
  mirecrystal: { url: "/models/over_crystal_teal_a.glb", size: 0.7, glow: 0.3 },
  sapphire: { url: "/models/over_gem_sapphire_a.glb", size: 0.5, glow: 0.15 },
  lanternglass: { url: "/models/over_crystal_yellow_a.glb", size: 0.8, glow: 0.9 },
  veyrite: { url: "/models/over_crystal_amethyst_b.glb", size: 0.9, glow: 0.5, tint: 0xb59cff },
};
/** crystals per seam: one on the crown of the rock, one lower on its flank */
const PER_SEAM = 2;
/** a dormant seam's rock: its ore only hinted through the grey */
const DORMANT = new THREE.Color(0x5a5856);

/** Two instanced meshes per zone: loose rocks and tall deposits. Crack depth is per instance. */
export function seamNodes(root: THREE.Object3D, zone: ZoneId, ground: (x: number, z: number) => number, col?: Colliders): SeamNode[] {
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
    geo.computeBoundingBox();
    const top = geo.boundingBox!.max.y;
    const mesh = new THREE.InstancedMesh(geo, mat, seams.length);
    mesh.name = face ? "mining-rock-faces" : "mining-rocks";
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.receiveShadow = true;
    root.add(mesh);
    const transform = new THREE.Object3D();
    // crowns, one instanced mesh per crystal model in this zone; each seam keeps its slots and redraws them itself
    const crownSeams = new Map<Ore, number[]>();
    for (const [i, s] of seams.entries()) if (CROWNS[s.ore]) crownSeams.set(s.ore, [...(crownSeams.get(s.ore) ?? []), i]);
    const crownDraw: ((() => void) | null)[] = seams.map(() => null);
    const crownMeshes = new Map<Ore, THREE.InstancedMesh>();
    for (const [ore, idx] of crownSeams) {
      const c = CROWNS[ore]!;
      void loadGobkit(c.url).then((t) => {
        let src: THREE.Mesh | undefined;
        t.scene.traverse((o) => { if (!src && (o as THREE.Mesh).isMesh) src = o as THREE.Mesh; });
        if (!src) return;
        src.updateWorldMatrix(true, false);
        // the template is shared with MESHY-ENV-01: a glowing ore gets its own copy of the material
        let crownMat = src.material as THREE.Material;
        crownMat.userData.owner = "shared";
        src.geometry.userData.owner = "shared";
        if (c.glow && (crownMat as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
          const m = (crownMat as THREE.MeshStandardMaterial).clone();
          delete m.userData.owner; // this copy is the zone's own, and goes with it
          m.emissive = new THREE.Color(c.tint ?? ORES[ore].color);
          m.emissiveIntensity = c.glow;
          if (m.map) m.emissiveMap = m.map;
          crownMat = m;
        }
        const im = tag(new THREE.InstancedMesh(src.geometry, crownMat, idx.length * PER_SEAM), "prop", zone);
        im.name = "mining-crowns-" + ore;
        im.receiveShadow = true;
        im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        im.userData.base = src.matrixWorld.clone();
        // height as the model stands, with its own node scale (Meshy exports carry 0.3 to 0.6), so `size` is metres
        src.geometry.computeBoundingBox();
        const stood = src.geometry.boundingBox!.clone().applyMatrix4(src.matrixWorld);
        im.userData.h = Math.max(0.01, stood.max.y - stood.min.y);
        crownMeshes.set(ore, im);
        root.add(im);
        for (const i of idx) crownDraw[i]?.();
        im.computeBoundingSphere();
      }, () => {});
    }
    for (const [i, s] of seams.entries()) {
      const data = ORES[s.ore];
      const x = ZONES[zone].ox + s.x, z = s.z, y = ground(x, z);
      let shown = -1;
      let awake = true;
      const sz = (face ? 1.75 : 1.25) * (1 + (i % 5) * 0.035);
      const yaw = zone === "mine" ? 0.18 * i : i * 2.399;
      const slot = (crownSeams.get(s.ore) ?? []).indexOf(i);
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v3 = new THREE.Vector3(), sc = new THREE.Vector3();
      // the crystals sit on the rock, so they follow its damage: whole on a whole seam, gone with a spent or sleeping one
      crownDraw[i] = () => {
        const im = crownMeshes.get(s.ore);
        if (!im || slot < 0) return;
        const c = CROWNS[s.ore]!;
        const show = shown > 0 && awake;
        const rockTop = (face ? 0.95 : 0.42) + top * sz * (face ? 2.1 : 1.4);
        const k = (c.size * (face ? 1.35 : 1)) / (im.userData.h as number);
        for (let j = 0; j < PER_SEAM; j++) {
          const flank = j === 1;
          const a = yaw + (flank ? 2.2 : 0.4) + (i % 3) * 0.5;
          const r = flank ? sz * 0.62 : sz * 0.18;
          v3.set(x + Math.cos(a) * r, y + rockTop * (flank ? 0.42 : 0.86), z + Math.sin(a) * r);
          e.set(flank ? Math.cos(a) * 0.5 : 0.12, a, flank ? -Math.sin(a) * 0.5 : -0.1);
          sc.setScalar(show ? k * (flank ? 0.7 : 1) * (1 - (shown < data.hits ? 0.18 * (1 - shown / data.hits) : 0)) : 0);
          m4.compose(v3, q.setFromEuler(e), sc).multiply(im.userData.base as THREE.Matrix4);
          im.setMatrixAt(slot * PER_SEAM + j, m4);
          if (c.tint) im.setColorAt(slot * PER_SEAM + j, new THREE.Color(c.tint));
        }
        im.instanceMatrix.needsUpdate = true;
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
        // the bounds were taken while every crystal was hidden (scale 0); a waking seam must widen them or it is culled
        im.computeBoundingSphere();
      };
      const setAwake = (on: boolean) => {
        if (on === awake) return;
        awake = on;
        mesh.setColorAt(i, on ? new THREE.Color(data.color) : new THREE.Color(data.color).lerp(DORMANT, 0.78));
        mesh.instanceColor!.needsUpdate = true;
        crownDraw[i]?.();
      };
      const showDamage = (left: number) => {
        if (shown === left) return;
        shown = left;
        crownDraw[i]?.();
        const intact = left > 0;
        transform.position.set(x, y + (intact ? (face ? 0.95 : 0.42) : 0.08), z);
        transform.rotation.y = yaw;
        transform.scale.set(sz, intact ? sz * (face ? 2.1 : 1.4) : 0.32, intact ? sz * (face ? 0.75 : 0.92) : 0.8);
        if (!intact) transform.scale.x *= 0.54;
        transform.updateMatrix();
        mesh.setMatrixAt(i, transform.matrix);
        mesh.instanceMatrix.needsUpdate = true;
        damage.setX(i, 1 - left / data.hits);
        damage.needsUpdate = true;
      };
      mesh.setColorAt(i, new THREE.Color(data.color));
      showDamage(data.hits);
      col?.circle(x, z, face ? 1.35 : 1, () => shown > 0);
      out.push({ id: s.id, item: data.item, kind: s.ore, tier: data.tier, max: data.hits, seal: null, x, y, z, seam: s, showDamage, setAwake });
    }
    mesh.computeBoundingSphere();
  }
  return out;
}
