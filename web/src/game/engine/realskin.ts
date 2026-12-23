/**
 * Realistic player skin: a Meshy library humanoid (Mixamo-style skeleton) worn over the procedural
 * player rig. The procedural rig keeps doing everything it did (locomotion, attacks, dodge, death,
 * sockets, collision); each frame its bone rotations are retargeted onto the Meshy skeleton by
 * bone direction, and the procedural body is hidden. The model is the MESHY-21 hero (CC BY 4.0, CREDITS.md), dressed by
 * engine/hero.ts for the local player and for other players alike. While the player only stands, walks or runs, the hero's
 * own clips play instead, in step with the rig's gait (`sync`); its cape hangs from three bones worked out here.
 *
 * Retarget per mapped bone b, in the player group's space:
 *   align(b)   rotation taking the Meshy bone's rest direction onto the procedural one's
 *   rest'(b)   align(b) * meshyRest(b)       (the Meshy bone posed like the procedural rest)
 *   target(b)  procedural(b) * rest'(b)      (procedural rest rotations are identity)
 *
 * Equipment. Everything that hangs off a procedural bone (grip sockets and the weapon in them,
 * the back socket, the shield on the forearm) is moved into an anchor that sits on the matching
 * Meshy bone each frame, so it stays visible and follows the visible hand and arm. The procedural
 * body is hidden by drawing none of its triangles, not by hiding the mesh, because the bones and
 * everything on them are its children. Worn armour (`Rig.armour`) is re-made as one more skinned
 * mesh on the Meshy skeleton (or given as `plates`, already made for it; what follows is the stand-in until those load): each piece rides its bone, stretched along the bone to the Meshy
 * limb's length and set a little wider so it sits outside the Meshy clothes.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { HUMAN_BASE_HEIGHT, type HumanAction, type Rig } from "./rig.ts";

export const REAL_SKIN_URL = "/models/shared_player_archer_a.glb";

/**
 * procedural bone → Meshy (Mixamo) bone, with the child each direction is measured to. A bone with
 * no procedural child (hand, foot) names a `tip` instead: the procedural direction and length its
 * armour is built along, and the Meshy joint it should reach ("" = the bone's own +Y, as far as
 * the hero's vertices on it go — the hero has no finger bones).
 */
export const SKIN_MAP: { p: string; m: string; pc: string; mc: string; tip?: { m: string; pd: [number, number, number]; len: number } }[] = [
  { p: "hips", m: "mixamorig:Hips", pc: "spine", mc: "mixamorig:Spine" },
  { p: "spine", m: "mixamorig:Spine", pc: "chest", mc: "mixamorig:Spine2" },
  { p: "chest", m: "mixamorig:Spine2", pc: "neck", mc: "mixamorig:Neck" },
  { p: "neck", m: "mixamorig:Neck", pc: "head", mc: "mixamorig:Head" },
  { p: "head", m: "mixamorig:Head", pc: "", mc: "" },
  ...(["L", "R"] as const).flatMap((s) => {
    const side = s === "L" ? "Left" : "Right";
    return [
      { p: "arm" + s, m: `mixamorig:${side}Arm`, pc: "fore" + s, mc: `mixamorig:${side}ForeArm` },
      { p: "fore" + s, m: `mixamorig:${side}ForeArm`, pc: "hand" + s, mc: `mixamorig:${side}Hand` },
      { p: "hand" + s, m: `mixamorig:${side}Hand`, pc: "", mc: "", tip: { m: "", pd: [0, -1, 0] as [number, number, number], len: 0.12 } },
      { p: "thigh" + s, m: `mixamorig:${side}UpLeg`, pc: "shin" + s, mc: `mixamorig:${side}Leg` },
      { p: "shin" + s, m: `mixamorig:${side}Leg`, pc: "foot" + s, mc: `mixamorig:${side}Foot` },
      { p: "foot" + s, m: `mixamorig:${side}Foot`, pc: "", mc: "", tip: { m: `mixamorig:${side}ToeBase`, pd: [0, 0, 1] as [number, number, number], len: 0.12 } },
    ];
  }),
];

const _m = new THREE.Matrix4();
const _inv = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _s = new THREE.Vector3();
const _m2 = new THREE.Matrix4();
const _q3 = new THREE.Quaternion();
const _v3 = new THREE.Vector3();
const _e = new THREE.Euler();

type Pair = { p: THREE.Bone; m: THREE.Bone; rest: THREE.Quaternion; restLocal: THREE.Quaternion };
export type ArmourBoneSegment = { bone: number; a: THREE.Vector3; b: THREE.Vector3; adjacent: readonly number[] };
type SkinAttribute = THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
type TuckCacheEntry = { positions: Float32Array; uncachedMs: number };

const TUCK_CACHE_LIMIT = 8;
const tuckCache = new Map<string, TuckCacheEntry>();

export function tuckUnderArmour(
  heroPos: Float32Array,
  skinIndex: SkinAttribute,
  skinWeight: SkinAttribute,
  armourPos: Float32Array,
  armourIndex: ArrayLike<number> | null,
  armourSkinIndex: SkinAttribute,
  armourSkinWeight: SkinAttribute,
  segments: readonly ArmourBoneSegment[],
  inset = 0.006,
): Float32Array {
  const result = heroPos.slice();
  if (!armourPos.length || !segments.length) return result;

  const segmentByBone = new Map<number, ArmourBoneSegment>();
  for (const segment of segments) segmentByBone.set(segment.bone, segment);
  const trianglesByBone = new Map<number, Float32Array[]>();
  const indexCount = armourIndex?.length ?? armourPos.length / 3;
  const readIndex = (i: number) => armourIndex?.[i] ?? i;
  for (let i = 0; i + 2 < indexCount; i += 3) {
    const vertices = [readIndex(i), readIndex(i + 1), readIndex(i + 2)];
    const votes = new Map<number, number>();
    for (const vertex of vertices) {
      for (let c = 0; c < 4; c++) {
        const weight = armourSkinWeight.getComponent(vertex, c);
        if (weight <= 0) continue;
        const bone = armourSkinIndex.getComponent(vertex, c);
        votes.set(bone, (votes.get(bone) ?? 0) + weight);
      }
    }
    let bone = -1, weight = -1;
    for (const [candidate, total] of votes) if (total > weight) { bone = candidate; weight = total; }
    if (bone < 0) continue;
    const triangles = trianglesByBone.get(bone) ?? [];
    const a = vertices[0] * 3, b = vertices[1] * 3, c = vertices[2] * 3;
    triangles.push(new Float32Array([
      armourPos[a], armourPos[a + 1], armourPos[a + 2],
      armourPos[b], armourPos[b + 1], armourPos[b + 2],
      armourPos[c], armourPos[c + 1], armourPos[c + 2],
    ]));
    trianglesByBone.set(bone, triangles);
  }

  const px = 0, py = 1, pz = 2;
  for (let i = 0; i < skinIndex.count; i++) {
    let bone = -1, dominantWeight = -1;
    for (let c = 0; c < 4; c++) {
      const weight = skinWeight.getComponent(i, c);
      if (weight > dominantWeight) {
        dominantWeight = weight;
        bone = skinIndex.getComponent(i, c);
      }
    }
    const segment = segmentByBone.get(bone);
    if (!segment || dominantWeight <= 0) continue;

    const offset = i * 3;
    const x = heroPos[offset + px], y = heroPos[offset + py], z = heroPos[offset + pz];
    const abx = segment.b.x - segment.a.x, aby = segment.b.y - segment.a.y, abz = segment.b.z - segment.a.z;
    const segmentLengthSq = abx * abx + aby * aby + abz * abz;
    const t = segmentLengthSq > 1e-12
      ? THREE.MathUtils.clamp(((x - segment.a.x) * abx + (y - segment.a.y) * aby + (z - segment.a.z) * abz) / segmentLengthSq, 0, 1)
      : 0;
    const ox = segment.a.x + abx * t, oy = segment.a.y + aby * t, oz = segment.a.z + abz * t;
    const dx0 = x - ox, dy0 = y - oy, dz0 = z - oz;
    const distance = Math.hypot(dx0, dy0, dz0);
    if (distance < 1e-6) continue;
    const dx = dx0 / distance, dy = dy0 / distance, dz = dz0 / distance;
    let nearest = distance;
    let enclosed = false; // a plate lies beyond the vertex on the same ray: it is already inside the armour

    for (const nearby of segment.adjacent) {
      const triangles = trianglesByBone.get(nearby);
      if (!triangles) continue;
      for (const tri of triangles) {
        const e1x = tri[3] - tri[0], e1y = tri[4] - tri[1], e1z = tri[5] - tri[2];
        const e2x = tri[6] - tri[0], e2y = tri[7] - tri[1], e2z = tri[8] - tri[2];
        const hx = dy * e2z - dz * e2y, hy = dz * e2x - dx * e2z, hz = dx * e2y - dy * e2x;
        const det = e1x * hx + e1y * hy + e1z * hz;
        if (Math.abs(det) < 1e-10) continue;
        const invDet = 1 / det;
        const sx = ox - tri[0], sy = oy - tri[1], sz = oz - tri[2];
        const u = (sx * hx + sy * hy + sz * hz) * invDet;
        if (u < 0 || u > 1) continue;
        const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
        const v = (dx * qx + dy * qy + dz * qz) * invDet;
        if (v < 0 || u + v > 1) continue;
        const hit = (e2x * qx + e2y * qy + e2z * qz) * invDet;
        if (hit > 1e-7 && hit < nearest) nearest = hit;
        else if (hit >= distance) enclosed = true;
      }
    }

    if (nearest < distance) {
      const inside = Math.max(0, nearest - inset);
      result[offset + px] = ox + dx * inside;
      result[offset + py] = oy + dy * inside;
      result[offset + pz] = oz + dz * inside;
    } else if (!enclosed) {
      // No plate lies between the bone's axis and this vertex: the hero is wider or deeper here than the armour (a hood
      // peak, a cloak edge). When it sits face-on over a plate within SNAP_RANGE, press it onto that plate.
      let best = SNAP_RANGE, bx = 0, by = 0, bz = 0, bnx = 0, bny = 0, bnz = 0, found = false;
      for (const nearby of segment.adjacent) {
        const triangles = trianglesByBone.get(nearby);
        if (!triangles) continue;
        for (const tri of triangles) {
          if (!facePoint(x, y, z, tri, _facePoint)) continue;
          const d = Math.hypot(x - _facePoint[0], y - _facePoint[1], z - _facePoint[2]);
          if (d < best) { best = d; bx = _facePoint[0]; by = _facePoint[1]; bz = _facePoint[2]; bnx = x - bx; bny = y - by; bnz = z - bz; found = true; }
        }
      }
      if (found) {
        // the plate's own side: step back from the surface point towards the axis by the inset
        const toAxis = Math.hypot(ox - bx, oy - by, oz - bz) || 1;
        const k = inset / toAxis;
        result[offset + px] = bx + (ox - bx) * k;
        result[offset + py] = by + (oy - by) * k;
        result[offset + pz] = bz + (oz - bz) * k;
        void bnx; void bny; void bnz;
      }
    }
  }
  return result;
}

/** Furthest a hero vertex with no plate in front of it is pressed onto a plate behind it (metres). */
const SNAP_RANGE = 0.06;
const _facePoint = [0, 0, 0];

/**
 * The point of triangle `tri` nearest to (x, y, z), written to `out`, only when that point lies inside the
 * triangle's face (not on an edge or a corner): a vertex over the open edge of a plate is not covered by it.
 */
function facePoint(x: number, y: number, z: number, tri: Float32Array, out: number[]): boolean {
  const ax = tri[0], ay = tri[1], az = tri[2];
  const e1x = tri[3] - ax, e1y = tri[4] - ay, e1z = tri[5] - az;
  const e2x = tri[6] - ax, e2y = tri[7] - ay, e2z = tri[8] - az;
  const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
  const nn = nx * nx + ny * ny + nz * nz;
  if (nn < 1e-14) return false;
  const t = ((x - ax) * nx + (y - ay) * ny + (z - az) * nz) / nn;
  const qx = x - t * nx, qy = y - t * ny, qz = z - t * nz;
  // barycentric coordinates of the projected point
  const px = qx - ax, py = qy - ay, pz = qz - az;
  const d11 = e1x * e1x + e1y * e1y + e1z * e1z, d12 = e1x * e2x + e1y * e2y + e1z * e2z, d22 = e2x * e2x + e2y * e2y + e2z * e2z;
  const dp1 = px * e1x + py * e1y + pz * e1z, dp2 = px * e2x + py * e2y + pz * e2z;
  const den = d11 * d22 - d12 * d12;
  if (Math.abs(den) < 1e-18) return false;
  const u = (d22 * dp1 - d12 * dp2) / den, v = (d11 * dp2 - d12 * dp1) / den;
  if (u <= 0 || v <= 0 || u + v >= 1) return false;
  out[0] = qx; out[1] = qy; out[2] = qz;
  return true;
}

function cachedTuck(key: string): TuckCacheEntry | undefined {
  const entry = tuckCache.get(key);
  if (!entry) return undefined;
  tuckCache.delete(key);
  tuckCache.set(key, entry);
  return entry;
}

function cacheTuck(key: string, entry: TuckCacheEntry) {
  tuckCache.delete(key);
  tuckCache.set(key, entry);
  if (tuckCache.size > TUCK_CACHE_LIMIT) tuckCache.delete(tuckCache.keys().next().value!);
}

function bindSegments(skeleton: THREE.Skeleton, rootInverse: THREE.Matrix4): ArmourBoneSegment[] {
  const points = skeleton.boneInverses.map((inverse) => {
    const bindWorld = inverse.clone().invert();
    return new THREE.Vector3().setFromMatrixPosition(rootInverse.clone().multiply(bindWorld));
  });
  return skeleton.bones.map((bone, index) => {
    const children = bone.children.map((child) => skeleton.bones.indexOf(child as THREE.Bone)).filter((i) => i >= 0);
    const parent = skeleton.bones.indexOf(bone.parent as THREE.Bone);
    const adjacent = [...new Set([index, parent, ...children].filter((i) => i >= 0))];
    if (children.length) return { bone: index, a: points[index], b: points[children[0]], adjacent };
    if (parent >= 0) return { bone: index, a: points[parent], b: points[index], adjacent };
    return { bone: index, a: points[index], b: points[index].clone().add(new THREE.Vector3(0, 0.01, 0)), adjacent };
  });
}

function transformPositions(source: ArrayLike<number>, matrix: THREE.Matrix4): Float32Array {
  const result = new Float32Array(source.length);
  const point = new THREE.Vector3();
  for (let i = 0; i < source.length; i += 3) point.fromArray(source, i).applyMatrix4(matrix).toArray(result, i);
  return result;
}

export function shrinkHoodVertices(
  positions: Float32Array,
  skinIndex: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  skinWeight: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  headIndex: number,
  bindToHead: THREE.Matrix4,
): Float32Array {
  const result = positions.slice();
  const headToBind = bindToHead.clone().invert();
  const point = new THREE.Vector3();
  const centre = new THREE.Vector3(0, 8.2, -3.3);
  for (let i = 0; i < skinIndex.count; i++) {
    let dominant = -1, strength = -1;
    for (let j = 0; j < 4; j++) {
      const weight = skinWeight.getComponent(i, j);
      if (weight > strength) {
        strength = weight;
        dominant = skinIndex.getComponent(i, j);
      }
    }
    if (dominant !== headIndex || strength < 0.5) continue;
    point.fromArray(result, i * 3).applyMatrix4(bindToHead);
    if (point.z > 3 && point.y > 2 && point.y < 13) continue;
    point.lerp(centre, 0.12).applyMatrix4(headToBind).toArray(result, i * 3);
  }
  return result;
}

/** group-space quaternion and position of `o` (scale dropped) */
function inGroup(o: THREE.Object3D, groupInv: THREE.Matrix4, q: THREE.Quaternion, v?: THREE.Vector3) {
  _m.multiplyMatrices(groupInv, o.matrixWorld).decompose(v ?? _v2, q, _s);
}

/** A position attribute as tightly packed XYZ floats (GLB positions may be interleaved or quantised). */
function packedXYZ(attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): Float32Array {
  const out = new Float32Array(attr.count * 3);
  for (let i = 0; i < attr.count; i++) {
    out[i * 3] = attr.getX(i);
    out[i * 3 + 1] = attr.getY(i);
    out[i * 3 + 2] = attr.getZ(i);
  }
  return out;
}

/** What the body is doing this frame, for the parts the hero's own clips and cape play (see `RealSkin.sync`). */
export type HeroMotion = { t: number; move: number; phase: number; action: HumanAction; block: boolean; /** riding: how high the seat is above the group's origin */ seat?: number; /** carries a shield, so blocking puts it in front */ shield?: boolean };
type ClipBone = { q?: THREE.Interpolant; p?: THREE.Interpolant };
type Clip = { duration: number; bones: Map<THREE.Bone, ClipBone> };

/** The hero's own idle, walk and run, with where in the cycle each has the left foot furthest forward. */
const GAITS = { idle: ["Idle_6", 0], walk: ["Walking", 0.2], run: ["Running", 0.28] } as const;
/** Where held gear sits on the hero, from the joint and in the limb's own frame: a weapon in the curled fingers, a shield
 *  halfway down the outside of the forearm. (The code-built body's sockets are laid out for its own, smaller hands.) */
const MOUNT: Record<string, [number, number, number]> = { handR: [0.04, -0.03, -0.055], handL: [-0.04, -0.03, 0], foreL: [0, -0.18, 0.1] };
/** Actions that only need the arms and back: the legs keep walking or standing in the clip. */
const UPPER_ONLY = new Set<HumanAction>(["charge", "cast", "windup", "talk"]);
/** Shield up: the upper arm forward, the forearm across the chest with the shield's face (the forearm's outer side) to the foe. */
const GUARD: Record<string, [number, number, number]> = { armL: [0.42, -0.62, 0.66], foreL: [-0.86, 0.34, 0.38], handL: [-0.86, 0.34, 0.38] };
/** The rotation that points a hanging limb along `dir` with its outer side turned as far to the front as it goes. */
function guardTurn(dir: [number, number, number]): THREE.Quaternion {
  const y = new THREE.Vector3(...dir).normalize().negate();
  const x = new THREE.Vector3(0, 0, 1).addScaledVector(y, -y.z).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)));
}
/** The hip joint sits this far above the saddle. */
const SEAT_TO_HIP = 0.1;
/** In the saddle: where each limb points (left side; x is mirrored for the right). */
const RIDING: Record<string, [number, number, number]> = { thigh: [0.55, -0.5, 0.67], shin: [0.06, -0.96, -0.28], arm: [0.16, -0.9, 0.4], fore: [-0.22, -0.3, 0.93], hand: [-0.22, -0.3, 0.93] };
const DOWN = new THREE.Vector3(0, -1, 0);
/** How far a cape bone's joint sits behind the leg it must clear (metres). */
const CAPE_GAP = 0.14;

/** Weights of the idle, walk and run clips for a `move` (1 = the everyday 4.2 m/s jog). They sum to 1. */
export function gaitMix(move: number): { idle: number; walk: number; run: number } {
  const go = THREE.MathUtils.smoothstep(move, 0.02, 0.22), run = THREE.MathUtils.smoothstep(move, 0.4, 0.75);
  return { idle: 1 - go, walk: go * (1 - run), run: go * run };
}

export class RealSkin {
  readonly root: THREE.Group;
  private pairs: Pair[] = [];
  /** every bone, parents first: what sets it each frame, worked out once */
  private nodes: { b: THREE.Bone; pair: Pair | null; rest: THREE.Quaternion; cape: number; lower: boolean; hips: boolean; seat: THREE.Quaternion | null; guard: THREE.Quaternion | null; target: THREE.Quaternion }[] = [];
  private hipsRest = new THREE.Vector3();
  private procHipsRest = new THREE.Vector3();
  private hipsK = 1;
  private anchors = new Map<string, { bone: THREE.Bone; anchor: THREE.Group; meshy: THREE.Bone; rest: THREE.Quaternion }>();
  private tucked: { sm: THREE.SkinnedMesh; source: THREE.BufferGeometry; armour: THREE.SkinnedMesh } | null = null;
  private drawCount = Infinity;
  private lod: THREE.LOD | null = null;
  /** the worn armour on the Meshy skeleton, when the rig wears any */
  armour: THREE.SkinnedMesh | null = null;

  /** `model`: a fresh clone of the Meshy scene, in its bind pose. */
  private rig: Rig;
  /** the hero's own clips, bound to these bones; absent when the model came without them */
  private clips: { idle: Clip; walk: Clip; run: Clip } | null = null;
  /** 0 = the code-built pose, 1 = the clips; separately for the legs and for everything above the hips */
  private legs = 0;
  private upper = 0;
  /** how far the shield is up */
  private guard = 0;
  private cape: { b: THREE.Bone; rest: THREE.Quaternion; local: THREE.Quaternion }[] = [];
  private capeAngle = 0.06;
  private spine: THREE.Bone | null = null;
  private legPoints: THREE.Bone[] = [];
  /** shows or hides the quiver (set by engine/hero.ts) */
  onBow: (bow: boolean) => void = () => {};
  constructor(rig: Rig, model: THREE.Object3D, options: { plates?: THREE.SkinnedMesh | null; clips?: Map<string, THREE.AnimationClip> } = {}) {
    this.rig = rig;
    const g = rig.group;
    this.root = new THREE.Group();
    this.root.name = "real-skin";
    g.add(this.root);
    // stand the model on the floor, as tall as the procedural body (group space is HUMAN_BASE_HEIGHT tall)
    this.root.add(model);
    g.updateMatrixWorld(true);
    _inv.copy(g.matrixWorld).invert();
    const box = new THREE.Box3();
    model.traverse((o) => {
      const sm = o as THREE.SkinnedMesh;
      if (sm.isSkinnedMesh) {
        sm.frustumCulled = false;
        sm.castShadow = true;
        if (sm === options.plates) return; // a helmet's crest does not make the wearer shorter
        // Fit from the SKINNED bind-pose box, not the raw geometry box.
        // Quantized exports (KHR_mesh_quantization) store positions
        // normalized, so the raw box is in the wrong units: the archer's raw
        // box is 0.02 m tall while its skeleton stands 1.71 m, and the old
        // fit scaled the model x90 — the hero rendered ~154 m tall with its
        // feet ~10 m up (and the previous skin floated ~0.9 m). The skinned
        // box is bone-driven, so it agrees with the skeleton; this is the
        // same measurement ModelActor.fit already uses for remote players.
        sm.skeleton.update();
        sm.computeBoundingBox();
        box.union(sm.boundingBox!.clone().applyMatrix4(_m.multiplyMatrices(_inv, sm.matrixWorld)));
      }
    });
    if (!box.isEmpty()) {
      const h = box.max.y - box.min.y || 1;
      const k = HUMAN_BASE_HEIGHT / h;
      model.scale.multiplyScalar(k);
      model.position.y -= box.min.y * k;
    }
    g.updateMatrixWorld(true);
    _inv.copy(g.matrixWorld).invert();

    const byName = new Map<string, THREE.Bone>();
    model.traverse((o) => (o as THREE.Bone).isBone && byName.set(o.name.replace(/[.:]/g, ":"), o as THREE.Bone));
    const find = (n: string) => byName.get(n) ?? byName.get(n.replace("mixamorig:", "mixamorig")) ?? null;
    // procedural rest: identity rotations, so a bone's rest direction is its child's rest offset
    const restDir = (pc: string) => _v.copy(rig.rest[pc]).normalize();
    const fit = new Map<string, { d: THREE.Vector3; k: number; turn?: THREE.Quaternion; reach?: string }>();
    for (const e of SKIN_MAP) {
      const pb = rig.bones[e.p];
      const mb = find(e.m);
      if (!pb || !mb) continue;
      const mRest = new THREE.Quaternion();
      inGroup(mb, _inv, mRest);
      const rest = mRest.clone();
      const mc = e.mc ? find(e.mc) : null;
      if (e.pc && mc && rig.rest[e.pc] && rig.rest[e.pc].lengthSq() > 1e-8) {
        const a = new THREE.Vector3(), b = new THREE.Vector3();
        inGroup(mb, _inv, _q, a);
        inGroup(mc, _inv, _q, b);
        const len = b.distanceTo(a);
        const md = b.sub(a).normalize();
        const pd = restDir(e.pc).clone();
        rest.premultiply(new THREE.Quaternion().setFromUnitVectors(md, pd));
        fit.set(e.p, { d: pd, k: THREE.MathUtils.clamp(len / rig.rest[e.pc].length(), 0.6, 1.6) });
      } else if (e.tip) {
        // turn the armour (not the bone: the retarget above is unchanged) onto the Meshy direction
        const pd = new THREE.Vector3(...e.tip.pd).normalize();
        const tc = e.tip.m ? find(e.tip.m) : null;
        const a = new THREE.Vector3(), b = new THREE.Vector3();
        inGroup(mb, _inv, _q, a);
        let md = new THREE.Vector3(0, 1, 0).applyQuaternion(mRest), k = 1;
        if (tc) {
          inGroup(tc, _inv, _q, b);
          md = b.sub(a);
          k = THREE.MathUtils.clamp(md.length() / e.tip.len, 0.6, 1.8);
          md.normalize();
        }
        if (options.clips && e.p.startsWith("hand")) {
          // the hero's hand hangs in line with its forearm, palm to the thigh, as the rig's does
          rest.premultiply(new THREE.Quaternion().setFromUnitVectors(md, pd));
          fit.set(e.p, { d: pd, k, reach: mb.name });
        } else fit.set(e.p, { d: pd, k, turn: new THREE.Quaternion().setFromUnitVectors(pd, md), reach: tc ? undefined : e.tip.m === "" ? mb.name : undefined });
      }
      this.pairs.push({ p: pb, m: mb, rest, restLocal: mb.quaternion.clone() });
    }
    // every bone of the model, parents first, so world matrices can be rebuilt in one pass
    if (options.clips) this.bindClips(options.clips, find);
    this.spine = find("mixamorig:Spine2");
    for (const n of ["LeftLeg", "RightLeg", "LeftFoot", "RightFoot", "LeftToeBase", "RightToeBase"]) { const b = find("mixamorig:" + n); if (b) this.legPoints.push(b); }
    for (const n of ["cape_1", "cape_2", "cape_3"]) {
      const b = byName.get(n);
      if (!b) continue;
      const q = new THREE.Quaternion();
      inGroup(b, _inv, q);
      this.cape.push({ b, rest: q, local: b.quaternion.clone() });
    }
    const none = _q3.identity();
    model.traverse((o) => {
      const b = o as THREE.Bone;
      if (!b.isBone) return;
      const pair = this.pairs.find((p) => p.m === b) ?? null;
      const dir = pair && RIDING[pair.p.name.slice(0, -1)];
      const side = pair?.p.name.endsWith("R") ? -1 : 1;
      const seat = dir ? new THREE.Quaternion().setFromUnitVectors(DOWN, _v.set(dir[0] * side, dir[1], dir[2]).normalize()).multiply(pair!.rest) : pair?.p.name.startsWith("foot") ? pair.rest.clone() : null;
      this.nodes.push({ b, pair, rest: b.quaternion.clone(), cape: this.cape.findIndex((c) => c.b === b), lower: /Hips$|Leg$|Foot$|ToeBase$/.test(b.name), hips: pair?.p === rig.bones.hips, seat, guard: pair && GUARD[pair.p.name] ? guardTurn(GUARD[pair.p.name]).multiply(pair.rest) : null, target: none.clone() });
    });
    const hips = this.pairs.find((p) => p.p === rig.bones.hips);
    if (hips) {
      inGroup(hips.m, _inv, _q, this.hipsRest);
      this.procHipsRest.copy(rig.rest.root ?? new THREE.Vector3()).add(rig.rest.hips);
      // GROUNDING-01: how much of the procedural hips' travel the skin
      // follows, measured for the MESHY-21 archer (REAL_SKIN_URL) with the
      // grounding probe after the fit was fixed to the skinned box (see
      // above). Sweep 0.85-1.05: 0.90 is best — walk sole -0.008..+0.012 m,
      // sprint -0.016..+0.012, idle -0.012 (the idle 1.2 cm is the boot's
      // shape against the procedural foot, not hips travel). The textbook
      // ratio (hipsRest / procHipsRest, 1.02 here) is close but slightly
      // high: at 1.0 the skin sinks 2.4 cm at a sprint. The old 0.40 was
      // calibrated on the exorcist model it replaced and floated the archer
      // up to 8.6 cm at a walk. Re-measure with the grounding probe if this
      // model (REAL_SKIN_URL) is ever replaced.
      this.hipsK = 0.9;
    }
    // whatever hangs off a procedural bone (sockets, held items) moves into an anchor on the Meshy bone
    for (const pr of this.pairs) {
      const anchor = new THREE.Group();
      anchor.name = "skin-anchor:" + pr.p.name;
      for (const c of [...pr.p.children]) if (!(c as THREE.Bone).isBone) anchor.add(c);
      pr.p.add(anchor);
      this.anchors.set(pr.p.name, { bone: pr.p, anchor, meshy: pr.m, rest: pr.rest });
    }
    // worn armour, re-made on the Meshy skeleton
    const skinned = (() => {
      let found: THREE.SkinnedMesh | null = null;
      model.traverse((o) => { const sm = o as THREE.SkinnedMesh; if (!found && sm.isSkinnedMesh && sm.skeleton) found = sm; });
      return found as THREE.SkinnedMesh | null;
    })();
    if (skinned) for (const [p, f] of fit) if (f.reach) f.k = this.reach(skinned, f.reach, SKIN_MAP.find((e) => e.p === p)!.tip!.len);
    if (options.plates) this.armour = options.plates;
    else if (rig.armour?.length && skinned) {
      this.armour = this.wear(rig.armour, skinned.skeleton, fit);
      if (this.armour) this.tuckSkin(skinned, this.armour, rig.armourCode ?? JSON.stringify(rig.armour.map((part) => part.bone)));
    }
    // hide the procedural body: draw none of its triangles (its bones carry the equipment, so the
    // mesh itself stays visible), and hold the crowd LOD on that full-detail level
    const geo = rig.mesh.geometry;
    this.drawCount = geo.drawRange.count;
    geo.setDrawRange(0, 0);
    const lod = g.getObjectByName("human-lod") as THREE.LOD | undefined;
    if (lod?.isLOD) {
      this.lod = lod;
      lod.autoUpdate = false;
      lod.levels.forEach((l, i) => (l.object.visible = i === 0));
    }
  }

  private tuckSkin(sm: THREE.SkinnedMesh, armour: THREE.SkinnedMesh, lookCode: string) {
    const position = sm.geometry.getAttribute("position");
    const skinIndex = sm.geometry.getAttribute("skinIndex");
    const skinWeight = sm.geometry.getAttribute("skinWeight");
    const armourPosition = armour.geometry.getAttribute("position");
    const armourSkinIndex = armour.geometry.getAttribute("skinIndex");
    const armourSkinWeight = armour.geometry.getAttribute("skinWeight");
    if (!position || !skinIndex || !skinWeight || !armourPosition || !armourSkinIndex || !armourSkinWeight) return;

    const key = `${lookCode}:${position.count}`;
    let entry = cachedTuck(key);
    const cacheHit = !!entry;
    if (!entry) {
      const started = performance.now();
      const rootInverse = this.root.matrixWorld.clone().invert();
      const heroToRoot = rootInverse.clone().multiply(sm.bindMatrix);
      const heroBindPositions = transformPositions(packedXYZ(position), heroToRoot);
      entry = {
        positions: tuckUnderArmour(
          heroBindPositions,
          skinIndex,
          skinWeight,
          packedXYZ(armourPosition),
          armour.geometry.index?.array ?? null,
          armourSkinIndex,
          armourSkinWeight,
          bindSegments(armour.skeleton, rootInverse),
        ),
        uncachedMs: performance.now() - started,
      };
      cacheTuck(key, entry);
    }

    const rootToHero = sm.bindMatrix.clone().invert().multiply(this.root.matrixWorld);
    this.tucked = { sm, source: sm.geometry, armour };
    const geometry = sm.geometry.clone();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(transformPositions(entry.positions, rootToHero), 3));
    geometry.computeVertexNormals();
    const info = { lookCode, cacheHit, uncachedMs: entry.uncachedMs };
    geometry.userData.armourTuck = info;
    sm.geometry = geometry;
    armour.userData.armourTuck = info;
  }


  /**
   * Diagnostic: how much of the hero still pokes through the worn armour, before and after the tuck, by region
   * (head = Head and Neck, torso = Hips and Spine to Spine2 with the shoulders, hands). A vertex counts as outside when
   * the armour surface lies more than 1 mm inside it along the ray from its bone's axis; `max` is the deepest such
   * overshoot in metres. Null when no armour was tucked.
   */
  coverage(): Record<"before" | "after", Record<"head" | "torso" | "hands", { vertices: number; outside: number; max: number }>> | null {
    const t = this.tucked;
    if (!t) return null;
    const rootInverse = this.root.matrixWorld.clone().invert();
    const heroToRoot = rootInverse.clone().multiply(t.sm.bindMatrix);
    const ai = t.armour.geometry.getAttribute("skinIndex"), aw = t.armour.geometry.getAttribute("skinWeight");
    const armourPos = packedXYZ(t.armour.geometry.getAttribute("position"));
    const segments = bindSegments(t.armour.skeleton, rootInverse);
    const regionOf = (bone: string): "head" | "torso" | "hands" | null =>
      /Head$|Neck$/.test(bone) ? "head" : /Hand|Thumb|Index|Middle|Ring|Pinky/.test(bone) ? "hands" : /Spine|Hips|Shoulder|Arm$|ForeArm$/.test(bone) ? "torso" : null;
    const measure = (geo: THREE.BufferGeometry) => {
      const pos = transformPositions(packedXYZ(geo.getAttribute("position")), heroToRoot);
      const si = geo.getAttribute("skinIndex"), sw = geo.getAttribute("skinWeight");
      const moved = tuckUnderArmour(pos, si, sw, armourPos, t.armour.geometry.index?.array ?? null, ai, aw, segments, 0);
      const out: Record<"head" | "torso" | "hands", { vertices: number; outside: number; max: number }> = {
        head: { vertices: 0, outside: 0, max: 0 }, torso: { vertices: 0, outside: 0, max: 0 }, hands: { vertices: 0, outside: 0, max: 0 },
      };
      for (let i = 0; i < si.count; i++) {
        let w = -1, bi = -1;
        for (let c = 0; c < 4; c++) if (sw.getComponent(i, c) > w) { w = sw.getComponent(i, c); bi = si.getComponent(i, c); }
        const r = regionOf(t.sm.skeleton.bones[bi]?.name ?? "");
        if (!r) continue;
        out[r].vertices++;
        const d = Math.hypot(moved[i * 3] - pos[i * 3], moved[i * 3 + 1] - pos[i * 3 + 1], moved[i * 3 + 2] - pos[i * 3 + 2]);
        if (d > 0.001) { out[r].outside++; out[r].max = Math.max(out[r].max, d); }
      }
      return out;
    };
    return { before: measure(t.source), after: measure(t.sm.geometry) };
  }

  /** How far the hero's vertices on `bone` reach along its +Y, over `len` (the procedural length). */
  private reach(sm: THREE.SkinnedMesh, bone: string, len: number): number {
    const bi = sm.skeleton.bones.findIndex((b) => b.name === bone);
    if (bi < 0) return 1;
    const pos = sm.geometry.getAttribute("position"), si = sm.geometry.getAttribute("skinIndex"), sw = sm.geometry.getAttribute("skinWeight");
    const L = new THREE.Matrix4().multiplyMatrices(sm.skeleton.boneInverses[bi], sm.bindMatrix);
    const b = sm.skeleton.bones[bi];
    _m.multiplyMatrices(_inv, b.matrixWorld).decompose(_v2, _q, _s);
    let top = 0;
    for (let i = 0; i < pos.count; i++) {
      let w = 0, j = -1;
      for (let c = 0; c < 4; c++) if (sw.getComponent(i, c) > w) { w = sw.getComponent(i, c); j = si.getComponent(i, c); }
      if (j !== bi) continue;
      top = Math.max(top, _v.fromBufferAttribute(pos, i).applyMatrix4(L).y);
    }
    return top > 0 ? THREE.MathUtils.clamp((top * _s.y) / len, 0.6, 1.8) : 1;
  }

  /** The armour pieces as one skinned mesh bound to the Meshy skeleton. */
  private wear(parts: NonNullable<Rig["armour"]>, skel: THREE.Skeleton, fit: Map<string, { d: THREE.Vector3; k: number; turn?: THREE.Quaternion }>) {
    const g = this.rig.group;
    g.updateMatrixWorld(true);
    _inv.copy(g.matrixWorld).invert();
    const bind = this.root.matrixWorld.clone();
    const bindInv = bind.clone().invert();
    const geos: THREE.BufferGeometry[] = [];
    const pos = new THREE.Vector3(), rq = new THREE.Quaternion(), sc = new THREE.Vector3();
    for (const part of parts) {
      const pr = this.pairs.find((p) => p.p.name === part.bone);
      const bi = pr ? skel.bones.indexOf(pr.m) : -1;
      if (!pr || bi < 0) continue;
      _m.multiplyMatrices(_inv, pr.m.matrixWorld).decompose(pos, rq, sc);
      // across the bone a little wider than the procedural body; along it, to the Meshy limb's length
      const f = fit.get(part.bone);
      const wide = part.bone === "head" ? 1.06 : 1.12;
      const A = new THREE.Matrix4().makeScale(wide, wide, wide);
      if (f) {
        const d = f.d, t = f.k - wide;
        const e = A.elements;
        // A = wide*I + (k - wide) d d^T  (column-major)
        e[0] += t * d.x * d.x; e[4] += t * d.x * d.y; e[8] += t * d.x * d.z;
        e[1] += t * d.y * d.x; e[5] += t * d.y * d.y; e[9] += t * d.y * d.z;
        e[2] += t * d.z * d.x; e[6] += t * d.z * d.y; e[10] += t * d.z * d.z;
      }
      // bone-local L = S^-1 rest^-1 A v; the shader gives bone.matrixWorld * boneInverse * bind * v'
      const M = bindInv.clone()
        .multiply(skel.boneInverses[bi].clone().invert())
        .multiply(new THREE.Matrix4().makeScale(1 / sc.x, 1 / sc.y, 1 / sc.z))
        .multiply(new THREE.Matrix4().makeRotationFromQuaternion(pr.rest.clone().invert()))
        .multiply(f?.turn ? new THREE.Matrix4().makeRotationFromQuaternion(f.turn) : new THREE.Matrix4())
        .multiply(A);
      const geo = part.geo.clone();
      if (!geo.index) geo.setIndex([...Array(geo.getAttribute("position").count).keys()]);
      for (const k of Object.keys(geo.attributes)) if (k !== "position" && k !== "normal") geo.deleteAttribute(k);
      geo.applyMatrix4(M);
      const n = geo.getAttribute("position").count;
      const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), col = new Float32Array(n * 3), pbr = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) {
        si[i * 4] = bi;
        sw[i * 4] = 1;
        col[i * 3] = part.color.r; col[i * 3 + 1] = part.color.g; col[i * 3 + 2] = part.color.b;
        pbr[i * 2] = part.metal ? 0.4 : 0.85;
        pbr[i * 2 + 1] = part.metal ? 0.85 : 0;
      }
      geo.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(si, 4));
      geo.setAttribute("skinWeight", new THREE.Float32BufferAttribute(sw, 4));
      geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
      geo.setAttribute("pbr", new THREE.Float32BufferAttribute(pbr, 2));
      geos.push(geo);
    }
    if (!geos.length) return null;
    const merged = mergeGeometries(geos, false);
    for (const x of geos) x.dispose();
    if (!merged) return null;
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec2 pbr;\nvarying vec2 vArmourPbr;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvArmourPbr = pbr;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec2 vArmourPbr;")
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = vArmourPbr.x;")
        .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = vArmourPbr.y;");
    };
    const mesh = new THREE.SkinnedMesh(merged, mat);
    mesh.name = "real-skin-armour";
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    this.root.add(mesh);
    mesh.bind(skel, bind);
    return mesh;
  }

  /** Where to hang something on a procedural bone so it follows the skin (null when not mapped). */
  holder(bone: string): THREE.Object3D | null {
    return this.anchors.get(bone)?.anchor ?? null;
  }

  /** Bones the retarget drives (tests, diagnostics). */
  get mapped() { return this.pairs.length; }

  private bindClips(clips: Map<string, THREE.AnimationClip>, find: (n: string) => THREE.Bone | null) {
    const bind = (name: string): Clip | null => {
      const c = clips.get(name);
      if (!c) return null;
      const bones: Clip["bones"] = new Map();
      for (const track of c.tracks) {
        const dot = track.name.lastIndexOf("."), kind = track.name.slice(dot + 1);
        const b = find(track.name.slice(0, dot).replace(/^mixamorig:?/, "mixamorig:"));
        if (!b || (kind !== "quaternion" && kind !== "position")) continue;
        const e = bones.get(b) ?? {};
        // createInterpolant is set per track by its interpolation mode and is not in three's types
        const make = () => (track as unknown as { createInterpolant(r: Float32Array): THREE.Interpolant }).createInterpolant(new Float32Array(track.getValueSize()));
        if (kind === "quaternion") e.q = make();
        else if (/Hips$/.test(b.name)) e.p = make();
        bones.set(b, e);
      }
      return { duration: c.duration, bones };
    };
    const idle = bind(GAITS.idle[0]), walk = bind(GAITS.walk[0]), run = bind(GAITS.run[0]);
    if (idle && walk && run) this.clips = { idle, walk, run };
  }

  /** The blended idle/walk/run rotation of `b` (and the hips' position), or false when no clip moves it. */
  private sampleClips(b: THREE.Bone, m: HeroMotion, mix: ReturnType<typeof gaitMix>, q: THREE.Quaternion, p: THREE.Vector3 | null): boolean {
    let total = 0;
    for (const g of ["idle", "walk", "run"] as const) {
      const w = mix[g];
      if (w < 0.001) continue;
      const clip = this.clips![g], e = clip.bones.get(b);
      if (!e?.q) continue;
      // the rig has its left foot furthest forward three quarters of the way round its cycle: line the clip up with that
      const at = g === "idle" ? m.t / clip.duration : m.phase / (2 * Math.PI) - 0.75 + GAITS[g][1];
      const time = (at - Math.floor(at)) * clip.duration;
      _q3.fromArray(e.q.evaluate(time) as unknown as number[]);
      total += w;
      if (total === w) q.copy(_q3); else q.slerp(_q3, w / total);
      if (p && e.p) {
        _v3.fromArray(e.p.evaluate(time) as unknown as number[]);
        if (total === w) p.copy(_v3); else p.lerp(_v3, w / total);
      }
    }
    return total > 0;
  }

  /** How far the cape's three bones lean back this frame: with speed, and always clear of the legs. */
  private capeLean(m: HeroMotion | undefined, dt: number) {
    const top = _v3.setFromMatrixPosition(this.cape[0].b.matrixWorld).applyMatrix4(_inv);
    const topY = top.y, topZ = top.z;
    const move = m?.move ?? 0;
    let want = 0.03 + Math.min(1.5, move) * 0.2 + (m ? Math.sin(m.t * 1.7) * 0.012 + Math.sin(m.phase * 2) * 0.03 * Math.min(1, move) : 0);
    for (const leg of this.legPoints) {
      _v2.setFromMatrixPosition(leg.matrixWorld).applyMatrix4(_inv);
      const drop = topY - _v2.y;
      if (drop > 0.2) want = Math.max(want, Math.atan2(topZ - _v2.z - 0.06 + CAPE_GAP, drop));
    }
    want = Math.min(1.1, want);
    this.capeAngle += (want - this.capeAngle) * (dt > 0 ? 1 - Math.exp(-dt * (want > this.capeAngle ? 22 : 7)) : 1);
  }

  /**
   * Call after the procedural pose for the frame is set. With `motion`, standing, walking and running play the hero's
   * own clips, in step with the rig's gait (footsteps and speed stay the rig's); attacks, dodges, blocks and falls stay
   * the rig's own timed poses, eased in and out. Without it (or without clips) the whole pose is the rig's.
   */
  sync(motion?: HeroMotion, dt = 0) {
    const g = this.rig.group;
    g.updateMatrixWorld(true);
    _inv.copy(g.matrixWorld).invert();
    const calm = !!motion && !!this.clips;
    const free = calm && motion.action === "none";
    const legs = free || (calm && UPPER_ONLY.has(motion.action)) ? 1 : 0, upper = free && !motion.block ? 1 : 0;
    const ease = (now: number, to: number) => now + (to - now) * (dt > 0 ? 1 - Math.exp(-dt * (to > now ? 11 : 24)) : 1);
    this.legs = ease(this.legs, legs);
    this.upper = ease(this.upper, upper);
    this.guard = ease(this.guard, free && motion.block && motion.shield ? 1 : 0);
    const mix = calm ? gaitMix(motion.move) : null;
    // hips follow the procedural hips' travel (bob, dodge roll, the fall when dead)
    const seat = motion?.seat;
    for (const n of this.nodes) {
      const { b } = n, parent = b.parent!;
      if (n.cape >= 0) { this.hang(n.cape, motion, dt); continue; }
      const own = n.lower ? this.legs : this.upper;
      const w = mix && seat === undefined ? own : 0;
      _m2.multiplyMatrices(_inv, parent.matrixWorld);
      if (n.pair) {
        // group-space target, taken from the procedural pose (or from the saddle)
        if (seat !== undefined && n.seat && (n.lower || free)) n.target.copy(n.seat);
        else { inGroup(n.pair.p, _inv, _q); n.target.copy(_q).multiply(n.pair.rest); }
        if (n.guard && this.guard > 0.001) n.target.slerp(n.guard, this.guard);
        _m.copy(_m2).decompose(_v2, _q2, _s);
        b.quaternion.copy(_q2.invert().multiply(n.target));
        if (n.hips) {
          inGroup(n.pair.p, _inv, _q, _v);
          _v.sub(this.procHipsRest).multiplyScalar(this.hipsK).add(this.hipsRest);
          if (seat !== undefined) _v.y = seat + SEAT_TO_HIP;
          b.position.copy(_v.applyMatrix4(_m2.invert()));
        }
      } else if (this.clips) b.quaternion.copy(n.rest);
      if (mix && w > 0.001) {
        const p = n.hips ? _v2.copy(b.position) : null;
        if (this.sampleClips(b, motion!, mix, _q2, p)) {
          b.quaternion.slerp(_q2, w);
          if (p) b.position.lerp(p, w);
        }
      }
      b.updateMatrix();
      b.matrixWorld.multiplyMatrices(parent.matrixWorld, b.matrix);
    }
    // anchors sit on the Meshy joints and turn with them, so held gear follows whichever pose is on screen
    for (const a of this.anchors.values()) {
      _v.setFromMatrixPosition(a.meshy.matrixWorld);
      a.anchor.position.copy(a.bone.worldToLocal(_v));
      if (this.clips) {
        inGroup(a.meshy, _inv, _q);
        inGroup(a.bone, _inv, _q2);
        a.anchor.quaternion.copy(_q2.invert().multiply(_q).multiply(_q3.copy(a.rest).invert()));
        const at = MOUNT[a.bone.name];
        if (at) a.anchor.position.add(_v2.set(...at).applyQuaternion(a.anchor.quaternion));
      }
      a.anchor.updateMatrixWorld(true);
    }
  }

  /** The cape falls from the shoulders under its own weight: it turns with them, and hangs straight while they lean. */
  private hang(i: number, motion: HeroMotion | undefined, dt: number) {
    const { b, rest, local } = this.cape[i], parent = b.parent!;
    if (i === 0) {
      b.quaternion.copy(local);
      b.updateMatrix();
      b.matrixWorld.multiplyMatrices(parent.matrixWorld, b.matrix);
      this.capeLean(motion, dt);
    }
    _m.multiplyMatrices(_inv, parent.matrixWorld).decompose(_v2, _q2, _s);
    const follow = _q3.copy(_q2).multiply(local); // what the shoulders alone would do
    const up = this.spine ? _v3.set(0, 1, 0).transformDirection(_m2.multiplyMatrices(_inv, this.spine.matrixWorld)) : _v3.set(0, 1, 0);
    const upright = THREE.MathUtils.smoothstep(up.y, 0.35, 0.8);
    const face = this.spine ? _v2.set(0, 0, 1).transformDirection(_m2) : _v2.set(0, 0, 1);
    const flap = motion ? Math.sin(motion.t * 5.2 - i * 1.1) * 0.05 * i * Math.min(1, motion.move) : 0;
    _q.setFromEuler(_e.set(this.capeAngle * (0.82 + 0.16 * i) + flap, Math.atan2(face.x, face.z), 0, "YXZ")).multiply(rest);
    b.quaternion.copy(_q2.invert().multiply(follow.slerp(_q, upright)));
    b.updateMatrix();
    b.matrixWorld.multiplyMatrices(parent.matrixWorld, b.matrix);
  }

  dispose() {
    this.root.parent?.remove(this.root);
    for (const a of this.anchors.values()) {
      for (const c of [...a.anchor.children]) a.bone.add(c);
      a.bone.remove(a.anchor);
    }
    this.anchors.clear();
    this.rig.mesh.geometry.setDrawRange(0, this.drawCount);
    if (this.lod) this.lod.autoUpdate = true;
    if (this.armour && this.armour.name === "real-skin-armour") { // plates from the kit are shared
      this.armour.geometry.dispose();
      (this.armour.material as THREE.Material).dispose();
    }
    this.armour = null;
  }
}

/** On unless the player chose the classic body (`veyrmarch.skin` = "classic"). */
export function realSkinOn(): boolean {
  try { return localStorage.getItem("veyrmarch.skin") !== "classic"; } catch { return true; }
}
