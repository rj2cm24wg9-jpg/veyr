import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { tag } from "../engine/tag";
import { BUILD, BUILD_LIMIT, isWall, PLOT, pieceKinds, piecePoint, pointInPlot, type Homestead, type Piece, type PieceKind } from "../systems/homestead";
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
    }
  });
}

export function createHomesteadView(col: Colliders) {
  const root = new THREE.Group();
  root.name = "Hearthfen homestead";
  const solid = tag(new THREE.MeshLambertMaterial({ vertexColors: true }), "building");
  const preview = tag(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.58, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), "building");
  const border = model((box) => {
    const n = PLOT.cells * PLOT.step;
    for (let i = 0; i <= n; i += 2) {
      for (const a of [-0.35, n + 0.35]) {
        box(a, 0.53, i, 0.18, 1.1, 0.18, timber);
        if (i < n) for (const y of [0.34, 0.73]) box(a, y, i + 1, 0.12, 0.15, 2, oak);
        if (a > 0 && i <= 4) continue;
        box(i, 0.53, a, 0.18, 1.1, 0.18, timber);
        if (i < n) for (const y of [0.34, 0.73]) box(i + 1, y, a, 2, 0.15, 0.12, oak);
      }
    }
    box(5, 1.62, n + 0.35, 1.4, 0.49, 0.12, timber);
    box(5, 1.62, n + 0.425, 1.22, 0.36, 0.045, 0xd4a760);
    box(5, 1.62, n + 0.46, 0.32, 0.067, 0.042, timber, 0.7);
    box(5, 1.62, n + 0.46, 0.32, 0.067, 0.042, timber, -0.7);
  });
  const boundary = tag(new THREE.Mesh(border, solid), "building", "homestead");
  boundary.position.set(PLOT.x, 0, PLOT.z);
  root.add(boundary);
  const lines: number[] = [];
  for (let i = 0; i <= PLOT.cells; i++) {
    const v = i * PLOT.step;
    const end = PLOT.cells * PLOT.step;
    lines.push(v, 0.027, 0, v, 0.027, end, 0, 0.027, v, end, 0.027, v);
  }
  const grid = tag(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(lines, 3)),
    new THREE.LineBasicMaterial({ color: 0xe2c77f, transparent: true, opacity: 0.48 })), "building", "homestead");
  grid.position.copy(boundary.position);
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
  function yOf(p: Piece) {
    return BUILD[p.kind].footprint === "prop" && floorCells.has(`${p.i}:${p.j}`) && p.kind !== "stairs" ? deckY : 0;
  }
  return {
    root,
    refresh(plot: Homestead, enabled: boolean) {
      active = enabled;
      root.visible = enabled;
      col.drop("homestead");
      for (const batch of batches.values()) { batch.mesh.count = 0; batch.pieces = []; }
      floorCells.clear();
      surfaces = enabled ? plot.pieces.filter((p) => BUILD[p.kind].footprint === "floor" || p.kind === "roof" || p.kind === "stairs") : [];
      for (const p of surfaces) if (BUILD[p.kind].footprint === "floor") floorCells.add(`${p.i}:${p.j}`);
      if (!enabled) return;
      const scoped = col.scoped("homestead");
      const n = PLOT.cells * PLOT.step;
      for (const off of [-0.35, n + 0.35]) scoped.box(PLOT.x + off, PLOT.z + n / 2, 0.19, n);
      scoped.box(PLOT.x + n / 2, PLOT.z - 0.35, n, 0.19);
      scoped.box(PLOT.x + (n + 6) / 2, PLOT.z + n + 0.35, n - 6, 0.19);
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
      ghost.geometry = geometry(p.kind);
      ghost.position.set(x, yOf(p) + 0.022, z);
      ghost.rotation.y = radians(p);
      preview.color.setHex(ok ? removing ? 0xffba54 : 0x70ed9a : 0xff5c54);
    },
    walkHeight(x: number, z: number, previous: number, base: number) {
      if (!active || !pointInPlot(x, z)) return base;
      let y = base;
      for (const p of surfaces) {
        const at = piecePoint(p);
        const dx = x - at.x;
        const dz = z - at.z;
        if (Math.max(Math.abs(dx), Math.abs(dz)) > 1.01) continue;
        if (BUILD[p.kind].footprint === "floor") y = Math.max(y, deckY);
        else if (p.kind === "roof" && previous >= PLOT.height - 0.3) y = Math.max(y, PLOT.height + 0.1);
        else if (p.kind === "stairs") {
          const localZ = dx * Math.sin(radians(p)) + dz * Math.cos(radians(p));
          const step = THREE.MathUtils.clamp(Math.ceil((localZ + 1) * stairSteps / stairRun), 1, stairSteps) * (PLOT.height + 0.1) / stairSteps;
          if (step <= previous + 0.42) y = Math.max(y, step);
        }
      }
      return y;
    },
    dispose() {
      col.drop("homestead");
      root.removeFromParent();
      border.dispose();
      grid.geometry.dispose();
      grid.material.dispose();
      for (const batch of batches.values()) batch.mesh.dispose();
      for (const geo of geos.values()) geo.dispose();
      solid.dispose();
      preview.dispose();
    },
  };
}
