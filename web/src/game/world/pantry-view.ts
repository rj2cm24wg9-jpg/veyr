import * as THREE from "three";
import { tag } from "../engine/tag";
import { loadModel } from "../engine/models";
import { type Homestead, pieceKey, piecePoint } from "../systems/homestead";
import { PANTRY, PANTRY_JARS, jarSpot, jarsOn } from "../systems/pantry";
import { pieceGeometry } from "./piece-model";
import type { createHomesteadView } from "./homestead-view";

/** Jars drawn at once, over every shelf: one batch, one draw. */
const MOST = PANTRY_JARS * 16;

/** The pantry shelves' loaded look, and the jars standing on them. Nothing is fetched or drawn until a shelf stands. */
export function createPantryView(home: ReturnType<typeof createHomesteadView>) {
  let seen: Homestead | null = null;
  let asked = false, gone = false;
  let jars: THREE.InstancedMesh | null = null;
  const at = new THREE.Matrix4(), spot = new THREE.Matrix4();

  function draw() {
    if (!jars || !seen) return;
    let n = 0;
    for (const p of seen.pieces) {
      if (p.kind !== PANTRY) continue;
      const w = piecePoint(p);
      at.makeRotationY(p.turn * Math.PI / 2).setPosition(w.x, home.heightOf(p), w.z);
      for (let k = 0, on = jarsOn(seen, pieceKey(p)); k < on && n < MOST; k++) {
        const s = jarSpot(k);
        spot.makeRotationY(k * 2.1).setPosition(s.x, s.y, s.z).premultiply(at);
        jars.setMatrixAt(n++, spot);
      }
    }
    jars.count = n;
    jars.visible = n > 0;
    jars.instanceMatrix.needsUpdate = true;
    jars.computeBoundingSphere();
  }

  async function load() {
    const { scene } = await loadModel("/models/shared_prop_pantry_a.glb");
    if (gone) return;
    const parts: Record<"shelf" | "jar", THREE.Mesh[]> = { shelf: [], jar: [] };
    scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) parts[o.name.startsWith("jar") || o.parent?.name.startsWith("jar") ? "jar" : "shelf"].push(o as THREE.Mesh); });
    home.dress(PANTRY, pieceGeometry(parts.shelf));
    jars = tag(new THREE.InstancedMesh(pieceGeometry(parts.jar), home.material, MOST), "building", "homestead");
    jars.name = "Pantry jars";
    jars.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    home.root.add(jars);
    draw();
  }

  return {
    /** Call when the homestead may have changed; cheap when it has not. `soon`: a shelf is about to be placed. */
    sync(plot: Homestead, soon = false) {
      if (!asked && (soon || plot.pieces.some((p) => p.kind === PANTRY))) {
        asked = true;
        load().catch((e) => { asked = false; console.warn("veyrmarch: the pantry shelf did not load", e); });
      }
      if (plot === seen) return;
      seen = plot;
      draw();
    },
    /** jars drawn now, for the tests */
    drawn: () => jars?.count ?? 0,
    dispose() {
      gone = true;
      jars?.geometry.dispose();
      jars?.dispose();
    },
  };
}
