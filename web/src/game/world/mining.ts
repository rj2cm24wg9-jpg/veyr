import * as THREE from "three";
import { mineCenter, ORES, SEAMS } from "../data/mining";
import { ZONES, type ZoneId } from "../data/zones";
import type { Colliders } from "./collide";
import type { SeamNode } from "./nodes";
import { GLANCE, nextDig, proven, prospector, WALK, type Dig } from "./seam-prospect";
import { lens, seamMesh, slopeAt, type SeamShape } from "./seam-rock";
import { struck } from "./seam-state";

/** An instanced mesh for each shape a zone uses: loose rocks and tall deposits, or a mine's own walls. */
export function seamNodes(root: THREE.Object3D, zone: ZoneId, ground: (x: number, z: number) => number, col?: Colliders): SeamNode[] {
  const out: SeamNode[] = [];
  const at = SEAMS.filter((s) => s.zone === zone);
  const digs: Dig[] = [], sounding = at.length > 1 ? prospector(root, ground, zone === "mine" ? ZONES.mine.ox : null) : null;
  for (const face of [false, true]) {
    const seams = at.filter((s) => s.face === face);
    if (!seams.length) continue;
    const shape: SeamShape = !face ? "boulder" : zone === "mine" ? "wall" : "pillar";
    const { mesh, seam } = seamMesh(shape, seams.length);
    mesh.name = face ? "mining-rock-faces" : "mining-rocks";
    root.add(mesh);
    const transform = new THREE.Object3D();
    for (const [i, s] of seams.entries()) {
      const data = ORES[s.ore];
      const x = ZONES[zone].ox + s.x, z = s.z, y = ground(x, z);
      transform.position.set(x, y, z);
      // a wall's ore looks into the gallery
      transform.rotation.y = zone === "mine" ? Math.sign(mineCenter(s.z) - s.x) * (Math.PI / 2) + Math.sin(i * 5.1) * 0.25 : i * 2.399;
      transform.scale.setScalar(1 + (i % 5) * 0.035);
      transform.updateMatrix();
      mesh.setMatrixAt(i, transform.matrix);
      mesh.setColorAt(i, new THREE.Color(data.color));
      const show = seam(s.id, i, data.hits, data.yield, data.item.startsWith("gem_"), slopeAt(transform.matrix, ground));
      const dig: Dig = { id: s.id, ore: s.ore, x, y, z, left: data.hits };
      digs.push(dig);
      const showDamage = (left: number) => {
        const was = dig.left;
        dig.left = left;
        show(left);
        // a blow, not a saved seam read in from across the land: it sounds the rock
        if (!sounding || !struck(was, left) || Math.hypot(lens.x - x, lens.z - z) > 14) return;
        const to = nextDig(digs, dig, proven(data.tier, was - left));
        if (to) sounding.sound(dig, to, left > 0 ? GLANCE : WALK);
      };
      col?.circle(x, z, face ? 1.35 : 1, () => dig.left > 0);
      out.push({ id: s.id, item: data.item, kind: s.ore, tier: data.tier, max: data.hits, seal: null, x, y, z, seam: s, showDamage });
    }
    mesh.computeBoundingSphere();
    mesh.boundingSphere!.radius += 1.5; // room for the ore thrown clear
  }
  return out;
}
