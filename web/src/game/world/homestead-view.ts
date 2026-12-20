import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { tag } from "../engine/tag";
import { loadModel } from "../engine/models";
import { BUILD, BUILD_LIMIT, isWall, PLOT, pieceKinds, piecePoint, type Homestead, type Piece, type PieceKind } from "../systems/homestead";
import { cropStage, FARM_PLOT } from "../systems/farming";
import type { Colliders } from "./collide";

const timber = 0x805033;
const oak = 0xc89152;
const iron = 0x454d50;
const stone = 0x8f8e7d;
const cloth = 0x286a64;
const radians = (p: Piece) => p.turn * Math.PI / 2;
const deckY = 0.16;
const stairSteps = 8;
const stairRun = 1.6;
const farmModels = {
  plot: "/models/over_farm_plot_a.glb",
  sprout: "/models/over_farm_sprout_a.glb",
  ripe: "/models/over_farm_ripe_a.glb",
} as const;

async function farmGeometry(stage: keyof typeof farmModels) {
  const { scene } = await loadModel(farmModels[stage]);
  scene.updateMatrixWorld(true);
  const parts: THREE.BufferGeometry[] = [];
  scene.traverse((object) => {
    const mesh = object as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    if (!mesh.isMesh) return;
    const source = mesh.geometry;
    const expanded = source.index ? source.toNonIndexed() : source;
    const pos = expanded.attributes.position, nrm = expanded.attributes.normal;
    const position = new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3);
    const normal = new THREE.BufferAttribute(new Float32Array(nrm.count * 3), 3);
    for (let i = 0; i < pos.count; i++) {
      position.setXYZ(i, pos.getX(i), pos.getY(i), pos.getZ(i));
      normal.setXYZ(i, nrm.getX(i), nrm.getY(i), nrm.getZ(i));
    }
    const g = new THREE.BufferGeometry().setAttribute("position", position).setAttribute("normal", normal);
    if (expanded !== source) expanded.dispose();
    g.applyMatrix4(mesh.matrixWorld);
    g.scale(stage === "plot" ? 1.9 : 1.6, stage === "plot" ? 1.6 : 1.35, stage === "plot" ? 1.9 : 1.6);
    if (stage !== "plot") g.translate(0, 0.085, 0);
    const tint = new THREE.Color(stage === "sprout" ? 0x5d8744 : stage === "ripe" ? 0xc99542 :
      mesh.material.name === "dirtDark" ? 0x563529 : 0x785341);
    const rgb = new Float32Array(position.count * 3);
    for (let i = 0; i < rgb.length; i += 3) tint.toArray(rgb, i);
    g.setAttribute("color", new THREE.BufferAttribute(rgb, 3));
    parts.push(g);
  });
  const merged = mergeGeometries(parts);
  parts.forEach((g) => g.dispose());
  return merged;
}

function model(draw: (box: (x: number, y: number, z: number, w: number, h: number, d: number, color: number, rot?: number) => void,
  cylinder: (x: number, y: number, z: number, top: number, base: number, h: number, color: number, sides?: number, tip?: number) => void) => void) {
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, color: number, x: number, y: number, z: number) => {
    const rgb = new THREE.Color(color);
    const buf = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < buf.length; i += 3) rgb.toArray(buf, i);
    g.setAttribute("color", new THREE.BufferAttribute(buf, 3));
    g.translate(x, y, z);
    parts.push(g);
  };
  draw((x, y, z, w, h, d, color, rot = 0) => add(new THREE.BoxGeometry(w, h, d).rotateZ(rot), color, x, y, z),
    (x, y, z, top, base, h, color, sides = 6, tip = 0) => add(new THREE.CylinderGeometry(top, base, h, sides).rotateZ(tip), color, x, y, z));
  const merged = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return merged;
}

function builtin(kind: PieceKind): THREE.BufferGeometry {
  return model((box, cylinder) => {
    if (kind === "floor" || kind === "roof") {
      const y = kind === "roof" ? PLOT.height : deckY - 0.1;
      box(0, y - 0.07, 0, 1.98, 0.17, 1.98, timber);
      for (let i = 0; i < 5; i++) box((i - 2) * 0.4, y + 0.045, 0, 0.38, 0.11, 1.97, kind === "roof" ? [0x444d49, 0x576058][i % 2] : [oak, 0xbb8048][i % 2]);
    } else if (kind === "wall" || kind === "doorway" || kind === "fence") {
      const wall = kind !== "fence";
      for (const x of [-0.9, 0.9]) box(x, wall ? 1.2 : 0.52, 0, 0.17, wall ? 2.4 : 1.04, 0.24, timber);
      if (wall) {
        box(0, 2.31, 0, 2, 0.18, 0.25, timber);
        if (kind === "wall") {
          for (let i = 0; i < 7; i++) box(0, 0.28 + i * 0.3, 0, 1.7, 0.28, 0.12, i % 2 ? 0xb8844e : oak);
          box(0, 1.25, 0.085, 2.18, 0.14, 0.09, timber, 0.82);
        } else {
          for (const x of [-0.78, 0.78]) box(x, 1.04, 0, 0.43, 2.1, 0.2, stone);
          box(0, 2.16, 0, 1.72, 0.16, 0.22, oak);
        }
      } else for (const y of [0.36, 0.72]) box(0, y, 0, 1.98, 0.12, 0.14, oak);
    } else if (kind === "stairs") {
      for (let i = 1; i <= stairSteps; i++) {
        const y = i * (PLOT.height + 0.1) / stairSteps;
        const start = -1 + (i - 1) * stairRun / stairSteps;
        const end = i === stairSteps ? 1 : start + stairRun / stairSteps;
        const z = (start + end) / 2;
        box(0, y - 0.06, z, 1.76, 0.12, end - start, oak);
        for (const x of [-0.75, 0.75]) box(x, y / 2 - 0.06, z, 0.17, y, end - start, timber);
      }
    } else if (kind === "chest") {
      box(0, 0.35, 0, 1.12, 0.58, 0.68, oak);
      box(0, 0.7, 0, 1.19, 0.14, 0.73, timber);
      for (const x of [-0.42, 0.42]) box(x, 0.4, 0, 0.12, 0.78, 0.71, iron);
      box(0, 0.57, 0.36, 0.16, 0.18, 0.065, 0xd4a755);
    } else if (kind === "campfire") {
      for (let i = 0; i < 8; i++) cylinder(Math.cos(i * Math.PI / 4) * 0.38, 0.12, Math.sin(i * Math.PI / 4) * 0.38, 0.14, 0.17, 0.24, stone);
      box(0, 0.16, 0, 0.6, 0.1, 0.15, timber);
      box(0, 0.16, 0, 0.15, 0.1, 0.6, timber);
      cylinder(0, 0.37, 0, 0, 0.24, 0.59, 0xef701c, 5, 0.17);
      cylinder(-0.08, 0.3, 0.08, 0, 0.105, 0.39, 0xffd261, 5, -0.24);
    } else if (kind === "bed") {
      box(0, 0.15, 0, 1.1, 0.17, 1.8, timber);
      box(0, 0.27, 0, 1.0, 0.17, 1.73, 0xb7a784);
      box(0, 0.36, -0.23, 1.04, 0.1, 1.24, cloth);
      box(0, 0.39, 0.61, 0.79, 0.11, 0.34, 0xe9d5ac);
      box(0, 0.42, -0.62, 1.04, 0.03, 0.15, 0xd8a84e);
    } else if (kind === "bench") {
      for (const x of [-0.6, 0.6]) for (const z of [-0.22, 0.22]) box(x, 0.44, z, 0.13, 0.88, 0.13, timber);
      box(0, 0.39, 0.06, 1.32, 0.1, 0.55, timber);
      box(0, 0.93, 0, 1.52, 0.15, 0.69, oak);
      box(-0.5, 1.07, 0.15, 0.38, 0.16, 0.27, iron);
      box(0.4, 1.05, -0.1, 0.33, 0.065, 0.27, 0xeee0bd);
    } else if (kind === FARM_PLOT) box(0, 0.025, 0, 1.9, 0.05, 1.9, 0x563529);
  });
}

export function createHomesteadView(col: Colliders, groundAt: (x: number, z: number) => number, farmClock?: () => number) {
  const root = new THREE.Group();
  root.name = "Hearthfen homestead";
  const solid = tag(new THREE.MeshLambertMaterial({ vertexColors: true }), "building");
  const preview = tag(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.58, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), "building");
  // A single 2 m cell outline that follows the ghost, showing the snap cell.
  const grid = tag(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([
    -1, 0.027, -1, 1, 0.027, -1, 1, 0.027, -1, 1, 0.027, 1,
    1, 0.027, 1, -1, 0.027, 1, -1, 0.027, 1, -1, 0.027, -1,
  ], 3)),
    new THREE.LineBasicMaterial({ color: 0xe2c77f, transparent: true, opacity: 0.48 })), "building", "homestead");
  grid.visible = false;
  root.add(grid);
  const geos = new Map<PieceKind, THREE.BufferGeometry>();
  function geometry(kind: PieceKind) {
    let geo = geos.get(kind);
    if (!geo) {
      geo = BUILD[kind].geometry?.() ?? builtin(kind);
      geos.set(kind, geo);
    }
    return geo;
  }
  const ghost = tag(new THREE.Mesh(geometry("floor"), preview), "building", "homestead");
  ghost.visible = false;
  root.add(ghost);
  const batches = new Map<PieceKind, { mesh: THREE.InstancedMesh; pieces: Piece[] }>();
  const matrix = new THREE.Matrix4();
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hit = new THREE.Vector3();
  const floorCells = new Set<string>();
  let surfaces: Piece[] = [];
  let active = false;
  let current: Homestead | undefined;
  let loadingFarm = false;
  let disposed = false;
  let cropTick = -1;
  const crops = new Map<"sprout" | "ripe", THREE.InstancedMesh>();
  function yOf(p: Piece) {
    const at = piecePoint(p);
    const ground = groundAt(at.x, at.z);
    return ground + (BUILD[p.kind].footprint === "prop" && floorCells.has(`${p.i}:${p.j}`) && p.kind !== "stairs" ? deckY : 0);
  }
  const view = {
    root,
    refresh(plot: Homestead, enabled: boolean) {
      current = plot;
      cropTick = -1;
      active = enabled;
      root.visible = enabled;
      col.drop("homestead");
      for (const batch of batches.values()) { batch.mesh.count = 0; batch.pieces = []; }
      floorCells.clear();
      surfaces = enabled ? plot.pieces.filter((p) => BUILD[p.kind].footprint === "floor" || p.kind === "roof" || p.kind === "stairs") : [];
      for (const p of surfaces) if (BUILD[p.kind].footprint === "floor") floorCells.add(`${p.i}:${p.j}`);
      if (!enabled) return;
      if (!loadingFarm && (farmClock || plot.pieces.some((p) => p.kind === FARM_PLOT))) {
        loadingFarm = true;
        void Promise.all(Object.keys(farmModels).map(async (key) => {
          const stage = key as keyof typeof farmModels;
          const geo = await farmGeometry(stage);
          if (disposed) { geo.dispose(); return; }
          if (stage === "plot") {
            const old = geos.get(FARM_PLOT);
            geos.set(FARM_PLOT, geo);
            const batch = batches.get(FARM_PLOT);
            if (batch) {
              batch.mesh.geometry = geo;
              batch.mesh.computeBoundingSphere();
            }
            if (old && ghost.geometry === old) ghost.geometry = geo;
            old?.dispose();
          } else {
            const mesh = tag(new THREE.InstancedMesh(geo, solid, BUILD_LIMIT * 2), "building", "homestead");
            mesh.name = "Farm wheat " + stage;
            mesh.count = 0;
            root.add(mesh);
            crops.set(stage, mesh);
          }
        })).then(() => { cropTick = -1; view.grow(); })
          .catch((error) => console.error("Could not load wheat plot art", error));
      }
      const scoped = col.scoped("homestead");
      for (const kind of pieceKinds()) {
        const pieces = plot.pieces.filter((p) => p.kind === kind);
        if (!pieces.length) continue;
        let batch = batches.get(kind);
        if (!batch) {
          const mesh = tag(new THREE.InstancedMesh(geometry(kind), solid, BUILD_LIMIT), "building", "homestead");
          mesh.name = "Homestead " + kind;
          mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          batch = { mesh, pieces };
          batches.set(kind, batch);
          root.add(mesh);
        }
        batch.pieces = pieces;
        batch.mesh.count = pieces.length;
        for (const [index, p] of pieces.entries()) {
          const at = piecePoint(p);
          const yaw = radians(p);
          matrix.makeRotationY(yaw).setPosition(at.x, yOf(p), at.z);
          batch.mesh.setMatrixAt(index, matrix);
          const top = isWall(p.kind) ? PLOT.height : undefined;
          for (const [dx, dz, w, d] of BUILD[p.kind].collision ?? []) scoped.box(at.x + dx * Math.cos(yaw) + dz * Math.sin(yaw), at.z - dx * Math.sin(yaw) + dz * Math.cos(yaw), w, d, yaw, undefined, undefined, top);
        }
        batch.mesh.instanceMatrix.needsUpdate = true;
        batch.mesh.computeBoundingSphere();
      }
      view.grow();
    },
    grow() {
      if (!active || !current || !crops.size) return;
      const now = Math.floor(farmClock?.() ?? 0);
      if (now === cropTick) return;
      cropTick = now;
      for (const mesh of crops.values()) mesh.count = 0;
      for (const p of current.pieces) {
        if (p.kind !== FARM_PLOT) continue;
        const stage = cropStage(p.plantedAt, now);
        const mesh = stage === "sprout" || stage === "ripe" ? crops.get(stage) : undefined;
        if (!mesh) continue;
        const { x, z } = piecePoint(p);
        const yaw = radians(p);
        for (const offset of [-0.42, 0.42]) {
          matrix.makeRotationY(yaw).setPosition(x + offset * Math.cos(yaw), yOf(p), z - offset * Math.sin(yaw));
          mesh.setMatrixAt(mesh.count++, matrix);
        }
      }
      for (const mesh of crops.values()) {
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.count) mesh.computeBoundingSphere();
      }
    },
    aim(camera: THREE.Camera, ndc: THREE.Vector2, remove: boolean) {
      ray.setFromCamera(ndc, camera);
      if (remove) {
        const results = ray.intersectObjects([...batches.values()].filter((b) => b.mesh.count).map((b) => b.mesh), false);
        const first = results[0];
        const batch = first && [...batches.values()].find((b) => b.mesh === first.object);
        if (batch && first.instanceId !== undefined) return { point: first.point, piece: batch.pieces[first.instanceId] };
      }
      const point = ray.ray.intersectPlane(plane, hit);
      return point ? { point, piece: undefined } : null;
    },
    preview(p: Piece | null, ok: boolean, removing = false) {
      grid.visible = !!p;
      ghost.visible = !!p;
      if (!p) return;
      const { x, z } = piecePoint(p);
      const y = yOf(p);
      grid.position.set(x, y + 0.005, z);
      ghost.geometry = geometry(p.kind);
      ghost.position.set(x, y + 0.022, z);
      ghost.rotation.y = radians(p);
      preview.color.setHex(ok ? removing ? 0xffba54 : 0x70ed9a : 0xff5c54);
    },
    walkHeight(x: number, z: number, previous: number, base: number) {
      if (!active) return base;
      let y = base;
      for (const p of surfaces) {
        const at = piecePoint(p);
        const dx = x - at.x;
        const dz = z - at.z;
        if (Math.max(Math.abs(dx), Math.abs(dz)) > 1.01) continue;
        const ground = groundAt(at.x, at.z);
        if (BUILD[p.kind].footprint === "floor") y = Math.max(y, ground + deckY);
        else if (p.kind === "roof" && previous >= ground + PLOT.height - 0.3) y = Math.max(y, ground + PLOT.height + 0.1);
        else if (p.kind === "stairs") {
          const localZ = dx * Math.sin(radians(p)) + dz * Math.cos(radians(p));
          const step = THREE.MathUtils.clamp(Math.ceil((localZ + 1) * stairSteps / stairRun), 1, stairSteps) * (PLOT.height + 0.1) / stairSteps;
          if (ground + step <= previous + 0.42) y = Math.max(y, ground + step);
        }
      }
      return y;
    },
    dispose() {
      disposed = true;
      col.drop("homestead");
      root.removeFromParent();
      grid.geometry.dispose();
      grid.material.dispose();
      for (const batch of batches.values()) batch.mesh.dispose();
      for (const mesh of crops.values()) { mesh.geometry.dispose(); mesh.dispose(); }
      for (const geo of geos.values()) geo.dispose();
      solid.dispose();
      preview.dispose();
    },
  };
  return view;
}
