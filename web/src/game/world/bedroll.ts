import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { FLAME, FLAME_RED, flicker } from "./candlelight.ts";
import { tag } from "../engine/tag.ts";
import { homesteadBed, pieceKey, piecePoint, type Homestead, type Piece } from "../systems/homestead.ts";

const timber = 0x6f4a2c;
const reed = 0xa8925a;
const straw = 0xb79c62;
const linen = 0xd9c9a3;
const wool = 0x2f625a;
const woolLight = 0x3c7467;
const gold = 0xc8963f;

function paint(g: THREE.BufferGeometry, hex: number) {
  const c = new THREE.Color(hex);
  const rgb = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < rgb.length; i += 3) c.toArray(rgb, i);
  g.setAttribute("color", new THREE.BufferAttribute(rgb, 3));
  return g;
}
const box = (x: number, y: number, z: number, w: number, h: number, d: number, hex: number) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex);
const round = (x: number, y: number, z: number, top: number, base: number, h: number, hex: number) => paint(new THREE.CylinderGeometry(top, base, h, 8).translate(x, y, z), hex);

/** A stuffed or laid cloth: its top swells by `rise` and falls away to the edges, so it does not read as a plank. */
function cloth(x: number, y: number, z: number, w: number, h: number, d: number, rise: number, hex: number) {
  const g = new THREE.BoxGeometry(w, h, d, 4, 1, 4);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) {
    const u = (2 * p.getX(i)) / w, v = (2 * p.getZ(i)) / d;
    p.setY(i, h / 2 + rise * (1 - u * u) * (1 - v * v * 0.8));
  }
  g.computeVertexNormals();
  return paint(g.translate(x, y, z), hex);
}
function flame() {
  const g = paint(new THREE.ConeGeometry(0.03, 0.11, 6).translate(FLAME.x, FLAME.y, FLAME.z), 0xffc061);
  const rgb = g.attributes.color;
  for (let i = 0; i < rgb.count; i++) rgb.setX(i, FLAME_RED);
  return g;
}
function merged(parts: THREE.BufferGeometry[]) {
  const out = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return out;
}

/** A made-up bed nobody sleeps in yet: straw tick on a low frame, the blanket folded square at its foot. The pillow end is +z. */
export const bedrollGeometry = () => merged([
  ...[-0.55, 0.55].map((x) => box(x, 0.12, 0, 0.07, 0.14, 1.84, timber)),
  ...[-0.89, 0.89].map((z) => box(0, 0.12, z, 1.17, 0.14, 0.07, timber)),
  ...[-0.55, 0.55].flatMap((x) => [box(x, 0.2, 0.89, 0.1, 0.4, 0.1, timber), box(x, 0.13, -0.89, 0.1, 0.26, 0.1, timber)]),
  box(0, 0.05, 0, 1.06, 0.04, 1.74, reed),
  cloth(0, 0.17, 0, 1.02, 0.2, 1.7, 0.05, straw),
  cloth(0, 0.27, 0.05, 0.98, 0.04, 1.56, 0.05, linen),
  cloth(0, 0.35, 0.62, 0.7, 0.09, 0.32, 0.07, 0xe6d9b8),
  cloth(0, 0.33, -0.56, 0.9, 0.07, 0.4, 0.015, wool),
  cloth(0, 0.39, -0.55, 0.86, 0.05, 0.36, 0.015, woolLight),
  box(0, 0.425, -0.55, 0.875, 0.025, 0.07, gold),
]);

/** Laid over the bed the player wakes at: the blanket spread and turned back, and a candle burning by the pillow. */
export const homeBedGeometry = () => merged([
  cloth(0, 0.385, -0.33, 1.12, 0.09, 1.14, 0.06, wool),
  ...[-0.565, 0.565].map((x) => box(x, 0.3, -0.33, 0.035, 0.25, 1.14, wool)),
  box(0, 0.3, -0.905, 1.12, 0.25, 0.035, wool),
  cloth(0, 0.43, 0.25, 1.13, 0.05, 0.2, 0.055, linen),
  ...[-0.12, -0.62].map((z) => cloth(0, 0.395, z, 1.135, 0.09, 0.07, 0.062, gold)),
  round(0.77, 0.13, 0.66, 0.12, 0.13, 0.26, timber),
  round(0.77, 0.27, 0.66, 0.085, 0.06, 0.025, 0x8a5a34),
  round(0.77, 0.34, 0.66, 0.028, 0.034, 0.13, 0xe6d9b8),
  flame(),
]);

const BRIGHT = 1.5;
/** The light is cast from above the flame, or it would only skim a blanket that lies level with it. */
const CAST = 0.4;

/** Shows which bed is home, and lights its candle. Nothing is made or drawn until the player has chosen one. */
export function createHomeBed(root: THREE.Object3D, material: THREE.Material, yOf: (p: Piece) => number, candle: { value: THREE.Vector4 }) {
  let mesh: THREE.Mesh | null = null;
  let home = "";
  return {
    refresh(plot: Homestead) {
      const bed = homesteadBed(plot);
      home = bed ? pieceKey(bed) : "";
      if (mesh) mesh.visible = !!bed;
      if (!bed) {
        candle.value.w = 0;
        return;
      }
      if (!mesh) {
        mesh = tag(new THREE.Mesh(homeBedGeometry(), material), "building", "homestead");
        mesh.name = "Homestead home bed";
        // every homestead piece in view shares this material, so the next frame has it
        mesh.onBeforeRender = () => { candle.value.w = BRIGHT * flicker(performance.now() / 1000); };
        root.add(mesh);
      }
      const { x, z } = piecePoint(bed);
      mesh.position.set(x, yOf(bed), z);
      mesh.rotation.y = bed.turn * Math.PI / 2;
      mesh.updateMatrixWorld(true);
      const at = mesh.localToWorld(FLAME.clone());
      candle.value.set(at.x, at.y + CAST, at.z, BRIGHT);
    },
    /** The bed aimed at for salvage shows its own highlight, which the blanket would cover. */
    uncover(aimed: Piece | null) {
      if (mesh && home) mesh.visible = !aimed || pieceKey(aimed) !== home;
    },
    dispose() {
      mesh?.geometry.dispose();
    },
  };
}
