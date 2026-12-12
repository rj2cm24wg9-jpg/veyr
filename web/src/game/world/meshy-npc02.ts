import * as THREE from "three";
import { loadGobkit } from "../play/gobkit";
import { tag } from "../engine/tag";
import type { ModelTemplate } from "../engine/models";
import type { Colliders } from "./collide";
import { ZONES } from "../data/zones";

/**
 * MESHY-NPC-02 (visuals only): ten static Meshy library NPCs (CC-BY-4.0, CREDITS.md) placed
 * where people already stand, work or drink. Same pattern as MESHY-20's Silent Exorcist:
 * no dialogue, no quest role, no new spawn logic, no interaction — they are scenery people,
 * hidden on Low (as is everything here: the tier is over budget, so nothing is added there
 * that does not replace a model in the same role).
 *
 *   barmiad     behind the Gilded Ox serving trestle (Harrenvale)
 *   iron forger at Holt's smithy, by the forge (Harrenvale)
 *   warden      at the west gate, with the watch (Harrenvale)
 *   ironbound   at Brannoc's armoury, by the counter (Harrenvale)
 *   friar       by the Church of the March (Harrenvale)
 *   craftsman   in Tanic's workshop lane (Hearthfen)
 *   peasant     in the village, by the forge road (Hearthfen)
 *   maiden      in the village, by the well lane (Hearthfen)
 *   apprentice  at the forest edge, west of the village (Hearthfen)
 *   villager    at the forest edge, west of the village (Hearthfen)
 *
 * The three T-pose models (maiden, apprentice, villager) had their arms lowered in Blender
 * before shipping; if that ever regresses they stand with arms at their sides, never in a T.
 * All ten ship rescaled to adult height with the pivot on y = 0 (web/scripts/build-meshy-npc.mjs).
 */
export const MESHY_NPC02 = {
  barmiad: "/models/shared_npc_barmaid_a.glb",
  ironForger: "/models/shared_npc_ironforger_a.glb",
  warden: "/models/shared_npc_warden_a.glb",
  ironbound: "/models/shared_npc_ironbound_a.glb",
  friar: "/models/shared_npc_friar_a.glb",
  craftsman: "/models/shared_npc_jovial_a.glb",
  peasant: "/models/shared_npc_weary_a.glb",
  maiden: "/models/shared_npc_maiden_a.glb",
  apprentice: "/models/shared_npc_apprentice_a.glb",
  villager: "/models/shared_npc_forest_a.glb",
} as const;

/** the cached template's geometry and materials are shared by every clone: never disposed with a zone */
function share(t: ModelTemplate) {
  t.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry.userData.owner = "shared";
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) mat.userData.owner = "shared";
  });
}

type At = { x: number; z: number; yaw?: number; scale?: number };

export function buildMeshyNpc02(
  parent: THREE.Object3D,
  groundAt: (x: number, z: number) => number,
  col: Colliders,
  quality: "low" | "medium" | "high",
  zone: "over" | "kingdom" | "mire",
) {
  if (quality === "low") return; // see the header: Low shows none of them
  const root = new THREE.Group();
  root.name = "meshy-npc02";
  const place = (o: THREE.Object3D, p: At, lift = 0) => {
    o.position.set(p.x, groundAt(p.x, p.z) + lift, p.z);
    o.rotation.y = p.yaw ?? 0;
    if (p.scale) o.scale.multiplyScalar(p.scale);
    return o;
  };
  const single = (url: string, p: At, radius = 0, lift = 0) =>
    loadGobkit(url).then((t) => {
      share(t);
      const o = place(tag(t.scene.clone(true), "prop", zone), p, lift);
      root.add(o);
      if (radius) col.circle(p.x, p.z, radius);
      return o;
    }, () => null);

  if (zone === "over") {
    // Hearthfen: Tanic's workshop lane, the forge road, the well lane, the forest edge
    void single(MESHY_NPC02.craftsman, { x: -9.0, z: 7.5, yaw: 0.95 }, 0.4);
    void single(MESHY_NPC02.peasant, { x: 12.5, z: 11.5, yaw: 2.6 }, 0.4);
    void single(MESHY_NPC02.maiden, { x: 4.5, z: 16.5, yaw: -2.53 }, 0.4);
    void single(MESHY_NPC02.apprentice, { x: -14.0, z: -2.0, yaw: 1.43 }, 0.4);
    void single(MESHY_NPC02.villager, { x: -14.5, z: 18.0, yaw: 2.08 }, 0.4);
  }
  if (zone === "kingdom") {
    const K = ZONES.kingdom.ox;
    // Harrenvale: the Gilded Ox trestle, Holt's smithy, the west gate, Brannoc's armoury, the church
    void single(MESHY_NPC02.barmiad, { x: K + 17.0, z: 16.3, yaw: 0.1 }, 0.4);
    void single(MESHY_NPC02.ironForger, { x: K - 20.8, z: 19.6, yaw: 2.12 }, 0.4);
    void single(MESHY_NPC02.warden, { x: K - 36.5, z: 0.0, yaw: -Math.PI / 2 }, 0.4);
    void single(MESHY_NPC02.ironbound, { x: K - 19.0, z: -14.5, yaw: -1.24 }, 0.4);
    void single(MESHY_NPC02.friar, { x: K + 8.5, z: -16.5, yaw: 2.15 }, 0.4);
  }
  parent.add(root);
}
