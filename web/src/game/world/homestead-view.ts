import * as THREE from "three";
import { surface } from "../engine/surface";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { tag } from "../engine/tag";
import { BUILD, BUILD_LIMIT, emptyHomestead, isWall, PLOT, pieceKey, pieceKinds, piecePoint, terrainSamples, WOOD_DECK_BOTTOM, WOOD_DECK_TOP, woodDeckFit, type Homestead, type Piece, type PieceKind } from "../systems/homestead";
import { groundAlongRay } from "../systems/build-site";
import { bedrollGeometry, createHomeBed } from "./bedroll";
import { candlelit, kindle } from "./candlelight";
import type { Colliders } from "./collide";
import { clearUnder } from "./scatter-overworld";

const timber = 0x805033;
const oak = 0xc89152;
const seam = 0x875a37;
/** Honey, oak and weathered plank in turn, and where each ceiling board is butted, if it is. */
const CEILING_PLANKS = [0xcf9a5c, 0xb9834a, 0xc48e54, 0xac7a48];
const CEILING_BUTTS = [-0.52, null, 0.34, null, -0.16, 0.6, null];
const iron = 0x454d50;
const stone = 0x8f8e7d;
const radians = (p: Piece) => p.turn * Math.PI / 2;
const deckY = WOOD_DECK_TOP;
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

/** `bare` leaves off what is only seen from indoors. */
function builtin(kind: PieceKind, bare = false): THREE.BufferGeometry {
  if (kind === "bed") return bedrollGeometry();
  return model((box, cylinder) => {
    if (kind === "floor" || kind === "roof") {
      const roof = kind === "roof", y = roof ? PLOT.height : deckY - 0.1;
      // the roof fills its whole cell (a hair past the posts' outer faces), or the sky shows between neighbouring panels;
      // its slab is dark, and is what shows between the ceiling boards
      box(0, roof ? y - 0.07 : WOOD_DECK_BOTTOM + 0.085, 0, roof ? 2.004 : 1.98, 0.17, roof ? 2.004 : 1.98, roof ? seam : timber);
      for (let i = 0; i < 5; i++) box((i - 2) * 0.4, y + 0.045, 0, 0.38, 0.11, 1.97, roof ? [0x444d49, 0x576058][i % 2] : [oak, 0xbb8048][i % 2]);
      if (roof && !bare) {
        // Seen from indoors: planks running front to back, some butted part way, on a joist across. All of it is part of
        // the roof's one mesh, so it is lit by the same fires and costs no draw.
        CEILING_BUTTS.forEach((butt, i) => {
          const lengths = butt === null ? [[-0.99, 0.99]] : [[-0.99, butt - 0.006], [butt + 0.006, 0.99]];
          // the same pitch within a panel and across two, so neighbouring roofs read as one ceiling
          lengths.forEach(([from, to], half) => box((i - 3) * (2 / 7), y - 0.165, (from + to) / 2, 2 / 7 - 0.014, 0.02, to - from, CEILING_PLANKS[(i + half * 2) % CEILING_PLANKS.length]));
        });
        box(0, y - 0.19, 0, 2.004, 0.07, 0.12, timber);
      }
    } else if (kind === "wall" || kind === "doorway" || kind === "fence") {
      const wall = kind !== "fence";
      for (const x of [-0.915, 0.915]) box(x, wall ? 1.2 : 0.52, 0, 0.17, wall ? 2.4 : 1.04, 0.24, timber);
      if (wall) {
        box(0, 2.31, 0, 2, 0.18, 0.25, timber);
        if (kind === "wall") {
          // behind the boards, so the gaps between them read as grooves and not as slits onto the outdoors
          box(0, 1.11, 0, 1.7, 2.22, 0.04, timber);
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
    } else if (kind === "bench") {
      for (const x of [-0.6, 0.6]) for (const z of [-0.22, 0.22]) box(x, 0.44, z, 0.13, 0.88, 0.13, timber);
      box(0, 0.39, 0.06, 1.32, 0.1, 0.55, timber);
      box(0, 0.93, 0, 1.52, 0.15, 0.69, oak);
      box(-0.5, 1.07, 0.15, 0.38, 0.16, 0.27, iron);
      box(0.4, 1.05, -0.1, 0.33, 0.065, 0.27, 0xeee0bd);
    }
  });
}

export function createHomesteadView(col: Colliders, groundAt: (x: number, z: number) => number) {
  const root = new THREE.Group();
  root.name = "Hearthfen homestead";
  const solid = tag(surface({ vertexColors: true }), "building");
  // The ghost keeps the piece's own timber and stone under a tint, with its edges drawn, so its shape and facing read up close.
  const preview = tag(surface({ vertexColors: true, transparent: true, opacity: 0.66, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), "building");
  const outline = tag(new THREE.LineBasicMaterial({ transparent: true, opacity: 0.9, depthTest: false }), "building");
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
      geo = kindle(kind, BUILD[kind].geometry?.() ?? builtin(kind));
      geos.set(kind, geo);
    }
    return geo;
  }
  // The ghost is see-through and its outline is drawn over everything: a ceiling would show through the roof boards.
  let roofShell: THREE.BufferGeometry | undefined;
  const ghostOf = (kind: PieceKind) => kind === "roof" ? roofShell ??= kindle(kind, builtin(kind, true)) : geometry(kind);
  const ghost = tag(new THREE.Mesh(geometry("floor"), preview), "building", "homestead");
  ghost.visible = false;
  root.add(ghost);
  const edges = new Map<PieceKind, THREE.BufferGeometry>();
  const lines = tag(new THREE.LineSegments(new THREE.BufferGeometry(), outline), "building", "homestead");
  lines.visible = false;
  root.add(lines);
  function edgesOf(kind: PieceKind) {
    let geo = edges.get(kind);
    if (!geo) edges.set(kind, geo = new THREE.EdgesGeometry(ghostOf(kind), 40));
    return geo;
  }
  const batches = new Map<PieceKind, { mesh: THREE.InstancedMesh; pieces: Piece[] }>();
  const matrix = new THREE.Matrix4();
  const scale = new THREE.Vector3(1, 1, 1);
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hit = new THREE.Vector3();
  const floorCells = new Set<string>();
  const woodDecks = new Map<Piece, ReturnType<typeof woodDeckFit>>();
  const woodTops = new Map<string, number>();
  let previewDeck: { x: number; z: number; turn: number; fit: ReturnType<typeof woodDeckFit> } | undefined;
  let surfaces: Piece[] = [];
  let active = false;
  const fitDeck = (p: Piece) => woodDeckFit(terrainSamples(p.kind, piecePoint(p), p.turn, groundAt));
  function yOf(p: Piece) {
    const at = piecePoint(p);
    const ground = groundAt(at.x, at.z);
    const cell = `${p.i}:${p.j}`;
    if (BUILD[p.kind].footprint !== "prop" || p.kind === "stairs" || !floorCells.has(cell)) return ground;
    return woodTops.get(cell) ?? ground + deckY;
  }
  // the made chest and bench arrive in a chunk of their own; the plain shapes stand until then, and stay if it never comes
  let disposed = false;
  void import("./homestead-furniture.ts").then(({ FURNITURE, furnitureGeometry }) => {
    if (disposed) return;
    for (const kind of FURNITURE) {
      const plain = geos.get(kind);
      geos.delete(kind);
      const made = kindle(kind, furnitureGeometry(kind));
      geos.set(kind, made);
      const batch = batches.get(kind);
      if (batch) {
        batch.mesh.geometry = made;
        batch.mesh.computeBoundingSphere();
      }
      if (ghost.geometry === plain) ghost.geometry = made;
      edges.get(kind)?.dispose();
      edges.delete(kind);
      if (lines.visible && ghost.geometry === made) lines.geometry = edgesOf(kind);
      plain?.dispose();
    }
  }).catch((error: unknown) => console.warn("homestead furniture", error));
  const fires = candlelit(solid);
  const homeBed = createHomeBed(root, solid, yOf);
  // the land it is built on catches the firelight too, from the moment it stands there
  const land = () => {
    const mats = new Set<THREE.Material>();
    root.parent!.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && (m.name === "terrain" || m.geometry.userData.grassBlades)) mats.add(m.material as THREE.Material);
    });
    for (const m of mats) fires.light(m);
    root.removeEventListener("added", land);
  };
  root.addEventListener("added", land);
  return {
    root,
    refresh(plot: Homestead, enabled: boolean) {
      active = enabled;
      root.visible = enabled;
      col.drop("homestead");
      // after the drop: only the world's own solids keep their cell planted, not the walls just taken down
      clearUnder(enabled ? plot.pieces : [], groundAt, (x, z) => col.occupiesCell(x, z));
      for (const batch of batches.values()) { batch.mesh.count = 0; batch.pieces = []; }
      floorCells.clear();
      woodDecks.clear();
      woodTops.clear();
      previewDeck = undefined;
      surfaces = enabled ? plot.pieces.filter((p) => BUILD[p.kind].footprint === "floor" || p.kind === "roof" || p.kind === "stairs") : [];
      for (const p of surfaces) {
        if (BUILD[p.kind].footprint !== "floor") continue;
        const cell = `${p.i}:${p.j}`;
        floorCells.add(cell);
        if (p.kind === "floor") {
          const deck = fitDeck(p);
          woodDecks.set(p, deck);
          woodTops.set(cell, deck.top);
        }
      }
      if (!enabled) {
        fires.refresh(emptyHomestead(), yOf); // or the ground would stay lit by what is no longer there
        return;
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
          const deck = woodDecks.get(p);
          matrix.makeRotationY(yaw).scale(scale.set(1, deck?.scale ?? 1, 1)).setPosition(at.x, deck?.origin ?? yOf(p), at.z);
          batch.mesh.setMatrixAt(index, matrix);
          // colliders compare against the mover's world height, so the eaves are measured from the ground the wall stands on;
          // the same 0.3 m allowance as walkHeight lets somebody on a neighbouring roof cross where the ground slopes
          const top = isWall(p.kind) ? groundAt(at.x, at.z) + PLOT.height - 0.3 : undefined;
          for (const [dx, dz, w, d] of BUILD[p.kind].collision ?? []) scoped.box(at.x + dx * Math.cos(yaw) + dz * Math.sin(yaw), at.z - dx * Math.sin(yaw) + dz * Math.cos(yaw), w, d, yaw, undefined, undefined, top);
        }
        batch.mesh.instanceMatrix.needsUpdate = true;
        batch.mesh.computeBoundingSphere();
      }
      homeBed.refresh(plot);
      fires.refresh(plot, yOf);
    },
    /** What the player is pointing at. `atEye` stops the sight line at pieces already standing, so a chest goes in front of a wall and not behind it. */
    aim(camera: THREE.Camera, ndc: THREE.Vector2, remove: boolean, atEye = false, edge = false) {
      ray.setFromCamera(ndc, camera);
      let wall: THREE.Vector3 | undefined;
      let wallAt = Infinity;
      // a wall is aimed past the furniture in front of it; everything else stops at whatever stands in the way
      const stops = (kind: PieceKind) => remove || BUILD[kind].footprint === "edge" || (BUILD[kind].footprint !== "floor" && !edge);
      if (remove || atEye) {
        // the home bed's candle and stand lie outside its own frame, so they can be aimed at for salvage too
        const made = remove ? homeBed.target() : null;
        const standing = [...batches].filter(([kind, b]) => b.mesh.count && stops(kind)).map(([, b]) => b.mesh);
        const results = ray.intersectObjects(made ? [...standing, made.mesh] : standing, false);
        const first = results[0];
        if (made && first?.object === made.mesh) return { point: first.point, piece: made.piece };
        const batch = first && [...batches.values()].find((b) => b.mesh === first.object);
        if (remove && batch && first.instanceId !== undefined) return { point: first.point, piece: batch.pieces[first.instanceId] };
        if (!remove && first) { wallAt = first.distance; wall = first.point.addScaledVector(ray.ray.direction, -0.12); }
      }
      const { origin, direction } = ray.ray;
      const land = groundAlongRay(origin, direction, 40, groundAt);
      if (wall && (!land || origin.distanceTo(hit.set(land.x, land.y, land.z)) > wallAt)) return { point: wall, piece: undefined };
      if (land) return { point: hit.set(land.x, land.y, land.z), piece: undefined };
      const point = atEye ? null : ray.ray.intersectPlane(plane, hit);
      return point ? { point, piece: undefined } : null;
    },
    preview(p: Piece | null, ok: boolean, removing = false) {
      homeBed.uncover(removing ? p : null);
      grid.visible = !!p;
      ghost.visible = lines.visible = !!p;
      if (!p) return;
      const { x, z } = piecePoint(p);
      let deck = woodDecks.get(p);
      if (p.kind === "floor" && !deck) {
        if (!previewDeck || previewDeck.x !== x || previewDeck.z !== z || previewDeck.turn !== p.turn)
          previewDeck = { x, z, turn: p.turn, fit: fitDeck(p) };
        deck = previewDeck.fit;
      }
      const y = deck?.origin ?? yOf(p);
      grid.position.set(x, (deck?.top ?? y) + 0.005, z);
      ghost.geometry = ghostOf(p.kind);
      ghost.position.set(x, y + 0.022, z);
      ghost.scale.y = deck?.scale ?? 1;
      ghost.rotation.y = radians(p);
      const tint = ok ? removing ? 0xffba54 : 0x70ed9a : 0xff5c54;
      preview.color.setHex(tint);
      preview.emissive.setHex(tint).multiplyScalar(0.32);
      outline.color.setHex(tint);
      grid.material.color.setHex(tint);
      lines.geometry = edgesOf(p.kind);
      lines.position.copy(ghost.position);
      lines.rotation.y = ghost.rotation.y;
      // looking at what was just built: outline it, and leave the piece itself in view
      if (!removing && batches.get(p.kind)?.pieces.some((q) => pieceKey(q) === pieceKey(p))) ghost.visible = false;
    },
    walkHeight(x: number, z: number, previous: number, base: number) {
      if (!active) return base;
      let y = base;
      for (const p of surfaces) {
        const at = piecePoint(p);
        const dx = x - at.x;
        const dz = z - at.z;
        if (Math.max(Math.abs(dx), Math.abs(dz)) > 1.01) continue;
        const deck = woodDecks.get(p);
        if (deck) { y = Math.max(y, deck.top); continue; }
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
      for (const geo of geos.values()) geo.dispose();
      roofShell?.dispose();
      homeBed.dispose();
      fires.dispose();
      solid.dispose();
      preview.dispose();
      outline.dispose();
      for (const geo of edges.values()) geo.dispose();
    },
  };
}
