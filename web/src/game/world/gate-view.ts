import * as THREE from "three";
import { tag } from "../engine/tag";
import { BUILD, GATE, gateGeometry, pieceKey, piecePoint, type Homestead, type Piece } from "../systems/homestead";
import type { createHomesteadView } from "./homestead-view";

const MOST = 24;
type Swing = { piece: Piece; x: number; z: number; y: number; at: number };

/** The two leaves of every gate, in one batch; the posts are ordinary homestead pieces. */
export function createGateView(home: ReturnType<typeof createHomesteadView>) {
  home.dress("gate", gateGeometry("posts"), gateGeometry("whole"));
  const leaves = tag(new THREE.InstancedMesh(gateGeometry("leaf"), home.material, MOST * 2), "building", "homestead");
  leaves.name = "Homestead gate leaves";
  leaves.count = 0;
  leaves.visible = false;
  leaves.frustumCulled = false; // a few hundred triangles, and only drawn while one stands
  leaves.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  home.root.add(leaves);
  let swings = new Map<string, Swing>();
  let seen: Homestead | null = null, dirty = false;
  const m = new THREE.Matrix4();
  return {
    /** A gate opened or shut swings there; one that was already so when the plot loaded just stands so. */
    update(plot: Homestead, dt: number) {
      if (plot !== seen) {
        const was = swings;
        swings = new Map(plot.pieces.filter((p) => BUILD[p.kind].gate).slice(0, MOST).map((piece) => {
          const key = pieceKey(piece);
          return [key, { piece, ...piecePoint(piece), y: home.heightOf(piece), at: was.get(key)?.at ?? (piece.open ? 1 : 0) }];
        }));
        seen = plot;
        dirty = true;
      }
      for (const s of swings.values()) {
        const to = s.piece.open ? 1 : 0;
        if (s.at === to) continue;
        s.at = to > s.at ? Math.min(to, s.at + dt * 2.6) : Math.max(to, s.at - dt * 3.4);
        dirty = true;
      }
      if (!dirty) return;
      dirty = false;
      let n = 0;
      for (const s of swings.values()) {
        const yaw = s.piece.turn * Math.PI / 2, a = s.at * s.at * (3 - 2 * s.at) * Math.PI / 2;
        for (const side of [-1, 1]) {
          m.makeRotationY(side < 0 ? yaw - a : yaw + Math.PI + a);
          m.setPosition(s.x + Math.cos(yaw) * GATE.hinge * side, s.y, s.z - Math.sin(yaw) * GATE.hinge * side);
          leaves.setMatrixAt(n++, m);
        }
      }
      leaves.count = n;
      leaves.visible = n > 0;
      leaves.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      leaves.removeFromParent();
      leaves.geometry.dispose();
      leaves.dispose();
    },
  };
}
