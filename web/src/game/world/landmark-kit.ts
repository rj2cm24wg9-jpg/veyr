import * as THREE from "three";
import { tag } from "../engine/tag.ts";
import type { Mats } from "../engine/materials.ts";
import type { Colliders } from "./collide.ts";
import { wiredLandmarkPlacements, type LandmarkPlacement } from "./landmark-placement.ts";
import { buildWaylights } from "./waylights.ts";

export type LandmarkKitContext = { M: Mats; col?: Colliders; h: (x: number, z: number) => number };
export type LandmarkInstance = { x: number; z: number; rot?: number; scale?: number };

function instanced(ctx: LandmarkKitContext, root: THREE.Group, kind: string, items: LandmarkInstance[], geo: THREE.BufferGeometry, mat: THREE.Material) {
  if (!items.length) return;
  const mesh = tag(new THREE.InstancedMesh(geo, mat, items.length), "building", kind);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  items.forEach((p, i) => { s.setScalar(p.scale ?? 1); m.compose(new THREE.Vector3(p.x, ctx.h(p.x, p.z), p.z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.rot ?? 0), s); mesh.setMatrixAt(i, m); });
  mesh.instanceMatrix.needsUpdate = true; mesh.castShadow = true; mesh.receiveShadow = true; root.add(mesh);
}

/** Low-cost, readable landmark silhouettes. Repeated pieces are true GPU instances. */
export function buildLandmarkKit(ctx: LandmarkKitContext, stones: LandmarkInstance[], towers: LandmarkInstance[], shrines: LandmarkInstance[], waystones: LandmarkInstance[], bells: LandmarkInstance[]) {
  const root = new THREE.Group(); root.name = "landmark-kit";
  root.userData.lodDistance = 180;
  instanced(ctx, root, "standing-stones", stones, new THREE.ConeGeometry(0.7, 3.8, 5), ctx.M.stoneGrey);
  instanced(ctx, root, "waystones", waystones, new THREE.BoxGeometry(0.8, 1.8, 0.42), ctx.M.stone);
  instanced(ctx, root, "bell-posts", bells, new THREE.CylinderGeometry(0.18, 0.24, 3.4, 6), ctx.M.planksDark);
  for (const p of bells) {
    const y = ctx.h(p.x, p.z); const bell = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 5), ctx.M.metal);
    bell.position.set(p.x, y + 3.0, p.z); bell.scale.y = 0.75; root.add(bell);
  }
  for (const p of shrines) {
    const y = ctx.h(p.x, p.z), g = new THREE.Group(); g.position.set(p.x, y, p.z); g.rotation.y = p.rot ?? 0; const s = p.scale ?? 1;
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.8 * s, 0.45 * s, 1.2 * s), ctx.M.stone); base.position.y = 0.23 * s; g.add(base);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.05 * s, 1.3 * s, 4), ctx.M.shingle); roof.position.y = 2.0 * s; roof.rotation.y = Math.PI / 4; g.add(roof);
    const icon = new THREE.Mesh(new THREE.BoxGeometry(0.42 * s, 0.62 * s, 0.08 * s), ctx.M.window); icon.position.set(0, 1.25 * s, 0.43 * s); g.add(icon); root.add(g);
  }
  for (const p of towers) {
    const y = ctx.h(p.x, p.z), g = new THREE.Group(); g.position.set(p.x, y, p.z); g.rotation.y = p.rot ?? 0; const s = p.scale ?? 1;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(1.5 * s, 1.8 * s, 6.5 * s, 8, 1, true), ctx.M.stoneDark); body.position.y = 3.25 * s; g.add(body);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(1.75 * s, 1.4 * s, 8), ctx.M.stone); cap.position.y = 6.9 * s; g.add(cap);
    for (const a of [0, 2.1, 4.2]) { const gap = new THREE.Mesh(new THREE.BoxGeometry(0.3 * s, 1.1 * s, 0.5 * s), ctx.M.flat); gap.position.set(Math.sin(a) * 1.35 * s, 4.2 * s, Math.cos(a) * 1.35 * s); g.add(gap); }
    root.add(g);
  }
  return root;
}

export type LandmarkRegion = LandmarkPlacement["region"];

/**
 * Build the shipped Batch 7 placements for one region into a group, in WORLD
 * coordinates (placement x is local, so it is shifted by the zone origin `ox`).
 * The context `h` must take world coordinates, as every zone's `groundAt` does.
 * Returns null when the region has no wired placements. Skipped rows (see
 * LANDMARK_SKIP) are never built, and `grave-king-arena` rows never build.
 */
export function buildPlacedLandmarks(region: LandmarkRegion, ctx: LandmarkKitContext, ox: number): THREE.Group | null {
  const rows = wiredLandmarkPlacements().filter((p) => p.region === region);
  if (!rows.length) return null;
  const byKind = (kind: LandmarkPlacement["kind"]): LandmarkInstance[] =>
    rows.filter((p) => p.kind === kind).map((p) => ({ x: p.x + ox, z: p.z, rot: p.rot, scale: p.scale }));
  const kit = buildLandmarkKit(ctx, byKind("standing-stones"), byKind("ruined-tower"), byKind("roadside-shrine"), byKind("waystones"), byKind("bell-posts"));
  // solid posts on the paths, not surveyed placements: they come with a world that can be walked
  if (region === "hearthfen" && ctx.col) kit.add(buildWaylights(ctx));
  return kit;
}
