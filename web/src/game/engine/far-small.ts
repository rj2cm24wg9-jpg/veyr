import * as THREE from "three";
import { breathe, canThin, isThinned, thinFarThing } from "./far-body.ts";
import { lowTier } from "./lowTier.ts";
import { HIDDEN, Together } from "./together.ts";

/**
 * Low tier: down a long road the phone still draws every bench plank and signboard two hundred metres off, each a draw of
 * its own, though it covers a pixel or two and the haze has taken most of that. This leaves out a small thing once nobody
 * could make it out: when its width in pixels, faded by the haze in between, falls under half a pixel. Its width is that
 * of a square as large as its broadest side, so a long thin plank counts for what it covers and not for its length.
 * It hides by layer, never by `visible`, which other systems own; and nothing but the drawing knows.
 *
 * three asks an LOD for its choice each time it draws, before the draw list is made: this borrows that call and has no
 * levels of its own.
 */
export const FAINTEST = 0.5;
/** a thing left out comes back a little sooner than it went, so that one on the edge does not flicker */
const BACK = 1.15;
/** metres across: anything larger is part of the view, not a detail in it */
const LARGEST = 6;
/** a person or a beast is about this broad for their height */
const BUILD = 0.4;
/** metres: a creature is given its far shapes out here, never the player or anyone at hand */
const AWAY = 20;

/** objects looked at in one draw: a whole land is a couple of thousand, and a phone should not pay for them in one frame */
const LOOKED = 120;
/** draws to wait before it looks through a land again that had nothing new in it */
const REST = 40;

/**
 * How much of a thing there is to see: its width in pixels, less what the haze takes. `density` is FogExp2's and `above`
 * how far it stands over the eye, where the air is thinner; the figures are the fog shader's own (shading.ts), for the
 * colour that carries furthest.
 */
export function showing(width: number, metres: number, pixelsAtOneMetre: number, density: number, above = 0) {
  const air = density * metres * (0.62 + 0.83 * Math.exp(-Math.max(0, above * 0.5 + 4) * 0.16));
  return ((width * pixelsAtOneMetre) / metres) * Math.exp(-0.88 * air * air);
}

type Small = { mesh: THREE.Mesh; width: number; hazy: boolean; kind: string | null };
const eye = new THREE.Vector3(), at = new THREE.Vector3(), other = new THREE.Vector3(), box = new THREE.Box3();
const view = new THREE.Frustum(), toClip = new THREE.Matrix4();

export class FarSmall extends THREE.Object3D {
  readonly isLOD = true;
  readonly autoUpdate = true;
  private things: Small[] = [];
  private hidden = new Set<THREE.Mesh>();
  private calls = 0;
  /** the walk through the land under way: what is still to look at, and what it has found so far */
  private ahead: THREE.Object3D[] = [];
  private found: Small[] = [];
  private rest = 0;
  /** how much stood straight in the land when it was last gone through: more or less of it ends the wait */
  private stood = 0;
  private asked = new WeakSet<THREE.Mesh>();
  /** heavy things found and not yet given their far shapes */
  private heavy: THREE.Mesh[] = [];
  private thinning = false;
  /** small things that look alike are drawn as one */
  private together: Together;
  private land: THREE.Object3D;
  private screenHeight: () => number;

  constructor(land: THREE.Object3D, screenHeight: () => number) {
    super();
    this.land = land;
    this.screenHeight = screenHeight;
    this.name = "far-small";
    this.together = new Together(land, this);
    if (!lowTier()) return;
    // once through it all while the land is still loading, so that what is joined is made ready with the rest
    land.updateWorldMatrix(true, true);
    this.look(Infinity, false);
  }

  /** called by the renderer for each camera that draws the land */
  update(camera: THREE.Camera) {
    this.together.tidy();
    if (!lowTier()) return this.showAll();
    eye.setFromMatrixPosition(camera.matrixWorld);
    this.look(); // things are added and taken away as you play
    if (this.calls++ % 6 === 0) this.leaveOut(camera);
    view.setFromProjectionMatrix(toClip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
    this.together.follow(this.hidden, view);
  }

  private leaveOut(camera: THREE.Camera) {
    const px = (this.screenHeight() * camera.projectionMatrix.elements[5]!) / 2;
    let top: THREE.Object3D = this.land;
    while (top.parent) top = top.parent;
    const fog = (top as THREE.Scene).fog as THREE.FogExp2 | null | undefined;
    const density = fog?.isFogExp2 ? fog.density : 0;
    for (const { mesh, width, hazy } of this.things) {
      at.setFromMatrixPosition(mesh.matrixWorld); // where it is now: a hen walks, and a joined thing's own point may lie at its foot
      const seen = showing(width, Math.max(0.1, eye.distanceTo(at) - LARGEST), px, hazy ? density : 0, at.y - eye.y);
      if (this.hidden.has(mesh)) {
        if (seen > FAINTEST * BACK) this.show(mesh);
      } else if (seen < FAINTEST) {
        mesh.layers.set(HIDDEN);
        this.hidden.add(mesh);
      }
    }
  }

  /** walks on through the land, a little each draw, and begins again when it has seen it all: at once if it found more or less than before */
  private look(most = LOOKED, thin = true) {
    if (!this.ahead.length) {
      if (this.rest > 0 && this.land.children.length === this.stood) return void this.rest--;
      this.ahead.push(this.land);
    }
    for (let n = 0; n < most && this.ahead.length; n++) {
      const o = this.ahead.pop()!;
      if ((!o.visible && o !== this.land) || (o as THREE.LOD).isLOD) continue;
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && (mesh.layers.isEnabled(0) || this.hidden.has(mesh) || this.together.has(mesh)) && plain(mesh)) {
        const width = breadth(mesh);
        if (thin && width > 0 && !this.asked.has(mesh) && canThin(mesh) && (!(mesh as THREE.SkinnedMesh).isSkinnedMesh || this.away(mesh) > AWAY)) {
          this.asked.add(mesh);
          this.heavy.push(mesh);
          if (!this.thinning) void this.thin();
        }
        if (width > 0 && width <= LARGEST) {
          const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          this.found.push({ mesh, width, hazy: materials.every((m) => (m as THREE.MeshLambertMaterial).fog === true), kind: this.together.kind(mesh) });
        }
      }
      for (const c of o.children) this.ahead.push(c);
    }
    if (this.ahead.length) return;
    this.rest = this.found.length === this.things.length ? REST : 0;
    this.stood = this.land.children.length;
    this.things = this.found;
    this.found = [];
    const kept = new Set(this.things.map((t) => t.mesh));
    for (const mesh of this.hidden) if (!kept.has(mesh)) this.show(mesh);
    this.together.sort(this.things, this.hidden);
  }

  /** one after another: the heaviest take some tens of milliseconds, spread over a few frames, once for each kind of thing */
  private async thin() {
    this.thinning = true;
    for (let mesh = this.heavy.shift(); mesh; mesh = this.heavy.shift()) {
      // a stand-in gives way to the real body when that has come: no work for it then, but look again should it be back
      if (this.stands(mesh)) await thinFarThing(mesh);
      else this.asked.delete(mesh);
      await breathe();
    }
    this.thinning = false;
  }

  /** still in the land, with nothing above it hidden */
  private stands(mesh: THREE.Mesh) {
    let o: THREE.Object3D | null = mesh;
    while (o && o !== this.land && o.visible) o = o.parent;
    return o === this.land;
  }

  private away(mesh: THREE.Mesh) {
    return at.setFromMatrixPosition(mesh.matrixWorld).distanceTo(eye);
  }

  private show(mesh: THREE.Mesh) {
    this.hidden.delete(mesh);
    if (!this.together.has(mesh)) mesh.layers.set(0);
  }

  showAll() {
    for (const mesh of [...this.hidden]) this.show(mesh);
    this.together.clear(this.hidden);
    this.calls = 0;
    this.ahead = [];
    this.found = [];
    this.rest = 0;
  }
}

/** One thing in one place, that the haze covers as it covers the land, and that is there only to be looked at. */
function plain(m: THREE.Mesh) {
  const o = m as THREE.Mesh & { isInstancedMesh?: boolean; isBatchedMesh?: boolean; isSkinnedMesh?: boolean };
  if (o.isInstancedMesh || o.isBatchedMesh) return false;
  // some things do their work as they are drawn: an unseen speck that tells a quest where you stand, a spark that moves
  // to the next goal. Left out, they would stop. (A body or a boulder only picks its triangles then: far-body.ts.)
  if (!o.isSkinnedMesh && (!m.frustumCulled || (m.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender && !isThinned(m)) || m.onAfterRender !== THREE.Object3D.prototype.onAfterRender)) return false;
  const materials = Array.isArray(m.material) ? m.material : [m.material];
  // a drawn shader or added light may be meant to be found from afar
  return materials.every((q) => !(q as THREE.ShaderMaterial).isShaderMaterial && q.blending === THREE.NormalBlending);
}

/** Metres across, as a square of the same area as its broadest side; 0 if it does not stand where its own point is. */
function breadth(mesh: THREE.Mesh) {
  const skinned = mesh as THREE.SkinnedMesh;
  if (skinned.isSkinnedMesh) {
    // a rig may be in any unit: its bones say how large it stands
    const bones = skinned.skeleton.bones;
    if (!bones.length) return 0;
    at.setFromMatrixPosition(bones[0]!.matrixWorld);
    let reach = 0;
    for (const b of bones) reach = Math.max(reach, at.distanceTo(other.setFromMatrixPosition(b.matrixWorld)));
    return 2 * reach * Math.sqrt(BUILD);
  }
  const g = mesh.geometry;
  if (!g.boundingBox) g.computeBoundingBox();
  if (!g.boundingSphere) g.computeBoundingSphere();
  box.copy(g.boundingBox!);
  other.setFromMatrixPosition(mesh.matrixWorld);
  if (at.copy(g.boundingSphere!.center).applyMatrix4(mesh.matrixWorld).distanceTo(other) > LARGEST) return 0;
  const across = box.getSize(at).multiply(other.setFromMatrixScale(mesh.matrixWorld)).toArray().sort((a, b) => b - a);
  return Math.sqrt(across[0]! * Math.max(across[1]!, across[0]! * 0.02));
}
