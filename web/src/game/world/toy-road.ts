import * as THREE from "three";
import { loadModel } from "../engine/models";
import type { Colliders } from "./collide";
import { roomy, type Disc, type makeWay, type Way } from "./make-way";
import { BENT, RUN, TOYS } from "./toy-road-line";
import { creeper, living } from "./warden-door";
import type { Spot } from "./warden-line";

/**
 * W10: the road between the two bosses. Come out of Cookie's door and a root has lifted beside the step; the sap in its
 * seam runs away from you in pulses, down the road, round the fork and in under the root door to Bram. Along it stand the
 * pull-along toys Cookie sent that way: whole by the castle, tipped and grown over further on. The last still faces him.
 * As a pulse passes under a toy it lights and is thrown forward, the way Bram is, and rocks to a stand: harder the nearer
 * it is to him, one after the other down the road, and the same for everyone (the pulse goes by the clock). Beaten, he
 * lets them go: the last by his door first, and the one at the castle's step last.
 *
 * Scenery and small colliders only, the same for every player. It is drawn in warden-door.ts's one mesh, so it adds no
 * draw call; on Low it leaves out the bent roots and one horse, and the ferns along the root pay for the rest.
 * Where a player has built, the root goes under and the toys are gone (make-way.ts).
 */
export const TOY_KIT = "/models/over_prop_toy_road_a.glb";

type Root = (name: string, p: Spot, size: number) => THREE.BufferGeometry;
export type Part = { g: THREE.BufferGeometry; way?: Way };

/** A bent root: solid at its foot, and leaning out over a little more. */
export const clawWay = (p: Spot & { size: number }): Disc[] => [...roomy({ ...p, r: 0.35 * p.size }), { x: p.x, z: p.z, r: 1.1 * p.size }];

/** Sets the colliders down now; the pieces themselves once the kit is in (none of the toys if it never comes). */
export async function toyRoad(h: (x: number, z: number) => number, col: Colliders, low: boolean, way: ReturnType<typeof makeWay>): Promise<(root: Root) => Part[]> {
  const toys = TOYS.filter((p, i) => !(low && i === 3) && !col.hit(p.x, p.z, p.r));
  const bent = BENT.filter((p) => !low && !col.hit(p.x, p.z, 0.4));
  for (const p of toys) col.circle(p.x, p.z, p.r, way.solid(roomy(p)));
  for (const p of bent) col.circle(p.x, p.z, 0.35 * p.size, way.solid(clawWay(p)));
  // on the slope it stands on, tipped and sunk as far as the roots have it
  const standing = (p: (typeof TOYS)[number]) => {
    const sx = Math.sin(p.yaw) * 0.6, cz = Math.cos(p.yaw) * 0.6, back = h(p.x - sx, p.z - cz), front = h(p.x + sx, p.z + cz), left = h(p.x + cz, p.z - sx), right = h(p.x - cz, p.z + sx);
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.atan2(back - front, 1.2) + p.tip * 0.35, p.yaw, Math.atan2(left - right, 1.2) + p.tip, "YXZ"));
    return new THREE.Matrix4().compose(new THREE.Vector3(p.x, (back + front + left + right) / 4 - p.sink, p.z), turn, new THREE.Vector3(1, 1, 1));
  };
  const kit = await loadModel(TOY_KIT).catch(() => null);
  // on the one mesh a toy's vertices carry its number, below 0, where the root's carry their metres
  return (root) => [
    ...creeper({ pts: RUN, heave: 0 }, h, low).map((g) => ({ g, way: "strand" as const })),
    ...bent.flatMap((p) => [living(root("claw", p, p.size)), living(root("claw_sap", p, p.size), 1, 1)].map((g) => ({ g, way: clawWay(p) }))),
    ...(kit ? toys.map((p) => ({ g: living((kit.scene.getObjectByName(p.part) as THREE.Mesh).geometry.clone().applyMatrix4(standing(p)), 0, 0, undefined, () => -1 - TOYS.indexOf(p)), way: roomy(p) })) : []),
  ];
}
