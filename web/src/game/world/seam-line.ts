/**
 * The deep line: the Lanternvein rails carried on past the Deep Gallery, where zones/mine.ts stops laying them, to the last
 * seam in the mine. It leaves the old rails by a turnout, to clear the gallery's lamp, and has a tip of its own half way
 * down: a full tub from the deep seams is turned over there, and the heap beside it is as high as the work done.
 */
import * as THREE from "three";
import { mineCenter, ORES, type Ore } from "../data/mining.ts";
import { smoothstep } from "../engine/noise.ts";
import { tag } from "../engine/tag.ts";
import { facets } from "./seam-rock.ts";
import { LINE_MESH } from "./seam-tub-mesh.ts";

/** Seams below this send their waste to the tip; the rest send it out to daylight. */
export const DEEP = 60;
export const TIP = 71.2;
/** The side of the rails the heap is on, across them: the open wall, where nothing stands in front of it. */
export const SIDE = -1;
/** How many full tubs the heap shows; after that it is trodden down as fast as it rises. */
export const HEAP = 4;
const TURNOUT = 57.5, CLEAR = 63.2, END = 85.2, STEP = 1.7;

const railX = (z: number) => mineCenter(z) - 1 + 1.2 * smoothstep(TURNOUT, CLEAR, z);
/** The rail bed at a point along the gallery, local to the mine: the old rails as zones/mine.ts lays them, then the line. */
export const railAt = (z: number) => ({ x: railX(z), yaw: Math.atan2(railX(z + 0.5) - railX(z - 0.5), 1) });

/** The waste rock of a deep seam or a shallow one, before the ore left in it is put to it. */
export const SPOIL = "vec3(0.52, 0.44, 0.41)";

export function deepLine(root: THREE.Object3D, ground: (x: number, z: number) => number, ox: number) {
  const { n, position, color, lump } = facets(LINE_MESH);
  const pos: number[] = [], col: number[] = [], part: number[] = [];
  const m = new THREE.Matrix4(), e = new THREE.Euler(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
  /** One part of the model, stood on the line at z. */
  const lay = (z: number, wanted: (w: number) => boolean, up = 0, side = 1) => {
    const { x, yaw } = railAt(z), slope = Math.atan2(ground(ox + x, z - 0.5) - ground(ox + x, z + 0.5), 1);
    m.compose(new THREE.Vector3(x, ground(ox + x, z) + up, z), q.setFromEuler(e.set(slope * side, side < 0 ? yaw + Math.PI : yaw, 0, "YXZ")), one);
    for (let i = 0; i < n; i++) {
      if (!wanted(lump[i * 4 + 3])) continue;
      v.fromArray(position, i * 3).applyMatrix4(m);
      pos.push(v.x, v.y, v.z);
      col.push(color[i * 3], color[i * 3 + 1], color[i * 3 + 2]);
      v.fromArray(lump, i * 4).applyMatrix4(m);
      part.push(v.x, v.y, v.z, lump[i * 4 + 3]);
    }
  };
  // from where the turnout has parted from the old rails; a hair above them while they still cross
  for (let z = TURNOUT + 1.3; z < END - 0.6; z += STEP) lay(z, (w) => w === 0, z < CLEAR ? 0.012 : 0);
  lay(END, (w) => w === 1);
  lay(TIP, (w) => w === 2 || w > 9, 0, SIDE);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute("aPart", new THREE.Float32BufferAttribute(part, 4));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  const uHeap = { value: 0 }, uOres = { value: Array.from({ length: HEAP }, () => new THREE.Color()) };
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uHeap, uOres });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>
  attribute vec4 aPart;
  uniform float uHeap; uniform vec3 uOres[${HEAP}];
  varying vec3 vSpoil;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
  vSpoil = vec3(1.0);
  if (aPart.w > 9.5) {
    float tip = floor((aPart.w - 9.9) / 8.0), piece = aPart.w - 10.0 - tip * 8.0;
    vSpoil = piece > 4.5 ? uOres[int(tip + 0.5)] : ${SPOIL} * (1.05 + 0.1 * piece);
    transformed = aPart.xyz + (position - aPart.xyz) * clamp((uHeap - tip) * 2.0 - piece * 0.14, 0.0, 1.0);
  }`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vSpoil;")
      .replace("#include <color_fragment>", "#include <color_fragment>\n  diffuseColor.rgb *= vSpoil;");
  };
  const mesh = tag(new THREE.Mesh(geo, mat), "prop");
  mesh.name = "deep-line";
  mesh.receiveShadow = true;
  mesh.position.x = ox;
  root.add(mesh);
  return {
    mesh,
    /** The heap as these tips left it, the last of them only so far up. */
    heap(tips: Ore[], risen = 1) {
      for (const [i, ore] of tips.entries()) uOres.value[i].set(ORES[ore].color).multiplyScalar(1.15);
      uHeap.value = Math.max(0, tips.length - 1 + risen);
    },
    height: () => uHeap.value,
  };
}
