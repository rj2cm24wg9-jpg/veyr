import * as THREE from "three";
import { loadGobkit } from "../play/gobkit.ts";
import { COATS, HAIRS, SKINS, type Look } from "../look.ts";
import { CAST, personOf, type PersonId } from "../cast.ts";
import type { Rig } from "./rig.ts";
import { BODY, cutFor, type SuitId } from "./people-cut.ts";
import { PersonSkin, type Frame } from "./people-skin.ts";
import { kinds, looseEdges, shaded, type Kind } from "./people-shade.ts";

/**
 * The playable people and everything they wear, in a chunk of its own that loads with the first body it draws.
 *
 * A person is one file and a suit of armour is one file: the suit was fitted to all five people when it was made and carries
 * one shift of its points for each (tools/asset-pipeline/characters, Docs/art/CHARACTER_PIPELINE.md). Dressing someone adds
 * their shift to the suit once, leaves out the triangles that are covered, and hangs the lot on one skeleton: a person in a
 * full suit is two or three draws. Nothing here knows about any one person or suit, so new ones are files and a table entry.
 */
const FITS: PersonId[] = ["hallam", "edric", "aldric", "corin", "isolde"];
const file = (kind: "player" | "armour", id: string, light: boolean) => `/models/shared_${kind}_${id}_a${light ? "_lod1" : ""}.glb`;

type Attr = THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
type Part = {
  name: string;
  material: THREE.MeshStandardMaterial;
  shared: Record<string, Attr>;
  position: Int16Array;
  fits: Int16Array[];
  section: Uint8Array;
  index: ArrayLike<number>;
  worn: Map<string, Attr>;
  cuts: Map<string, THREE.BufferAttribute>;
};
type Body = { frame: Frame; body: Part; hair: Part };

/** The files interleave everything at one stride; the graphics card is given each attribute on its own, on 4-byte steps. */
function strided<T extends Int16Array | Int8Array>(src: Attr, Out: new (n: number) => T, normalized: boolean) {
  const n = src.count, out = new Out(n * 4), k = normalized ? (out instanceof Int8Array ? 127 : 32767) : 1;
  for (let i = 0; i < n; i++) {
    out[i * 4] = Math.round(src.getX(i) * k);
    out[i * 4 + 1] = Math.round(src.getY(i) * k);
    out[i * 4 + 2] = Math.round(src.getZ(i) * k);
  }
  return out;
}
const xyz = (a: Int16Array | Int8Array, normalized: boolean) => new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(a, 4), 3, 0, normalized);
function packed(src: Attr, size: number, Out: typeof Uint8Array | typeof Uint16Array, normalized: boolean) {
  const out = new Out(src.count * size), k = normalized ? (Out === Uint8Array ? 255 : 65535) : 1;
  for (let i = 0; i < src.count; i++) for (let c = 0; c < size; c++) out[i * size + c] = Math.round(src.getComponent(i, c) * k);
  return new THREE.BufferAttribute(out, size, normalized);
}

function part(m: THREE.Mesh, kind: Kind): Part {
  const g = m.geometry, material = shaded(m.material as THREE.MeshStandardMaterial, kind);
  material.vertexColors = kind !== "suit";
  material.userData.owner = "shared";
  for (const t of [material.map, material.normalMap, material.roughnessMap, material.metalnessMap, material.aoMap]) if (t) { t.userData.owner = "shared"; t.anisotropy = 4; }
  const position = strided(g.attributes.position, Int16Array, false), index = g.index!.array;
  const section = Uint8Array.from({ length: g.attributes._section.count }, (_, i) => g.attributes._section.getX(i));
  const made: Record<string, Attr> = kind === "suit" ? {} : { kind: kinds(position, section, kind === "hair" ? looseEdges(position, index, section) : undefined) };
  return {
    name: m.name, material,
    shared: { ...made, normal: xyz(strided(g.attributes.normal, Int8Array, true), true), uv: packed(g.attributes.uv, 2, Uint16Array, true), skinIndex: packed(g.attributes.skinIndex, 4, Uint8Array, false), skinWeight: packed(g.attributes.skinWeight, 4, Uint8Array, true) },
    position,
    fits: (g.morphAttributes.position ?? []).map((t) => strided(t as Attr, Int16Array, false)),
    section, index, worn: new Map(), cuts: new Map(),
  };
}

const bodies = new Map<string, Promise<Body>>(), suits = new Map<string, Promise<Part>>();
/** Files on their way (the browser checks wait for none). */
let waiting = 0;
export const peopleLoading = () => waiting;
function once<T>(map: Map<string, Promise<T>>, url: string, make: (scene: THREE.Object3D) => T) {
  let p = map.get(url);
  if (!p) {
    waiting++;
    p = loadGobkit(url).then((t) => make(t.scene)).finally(() => waiting--);
    map.set(url, p);
    // a failed download is asked for again next time
    p.catch(() => map.delete(url));
  }
  return p;
}
const meshes = (scene: THREE.Object3D) => { const out = new Map<string, THREE.Mesh>(); scene.traverse((o) => (o as THREE.Mesh).isMesh && out.set(o.name, o as THREE.Mesh)); return out; };

const loadBody = (id: PersonId, light: boolean) => once(bodies, file("player", id, light), (scene) => {
  const m = meshes(scene), skinned = m.get("body") as THREE.SkinnedMesh, body = part(skinned, "body"), hair = part(m.get("hair")!, "hair"), { bones, boneInverses } = skinned.skeleton;
  const at = boneInverses.map((i) => new THREE.Vector3(-i.elements[12], -i.elements[13], -i.elements[14]));
  const names = bones.map((b) => b.name.replace(/^mixamorig[:.]?/, "")), parent = bones.map((b) => bones.indexOf(b.parent as THREE.Bone));
  // the soles, read off the shoes: the ends of what lies within two centimetres of the ground
  let back = Infinity, front = -Infinity, top = 0;
  const unit = Math.cbrt(Math.abs(boneInverses[0].determinant()));
  for (let i = 0; i < body.section.length; i++) {
    const y = body.position[i * 4 + 1] * unit, z = body.position[i * 4 + 2] * unit;
    if (body.section[i] === BODY.foot && y < 0.02) { back = Math.min(back, z); front = Math.max(front, z); }
    if (body.section[i] === BODY.scalp) top = Math.max(top, y);
  }
  const foot = at[names.indexOf("LeftFoot")], toe = at[names.indexOf("LeftToeBase")];
  return { frame: { names, parent, at, inverses: boneInverses, height: top, heel: foot.z - back, toe: front - toe.z }, body, hair };
});
const loadSuit = (id: SuitId, light: boolean) => once(suits, file("armour", id, light), (scene) => part([...meshes(scene).values()][0], "suit"));

/** The part's points on one person. `collar`: with the neck drawn in under a breastplate, whose collar lies closer than the tunic's. */
function positions(p: Part, who: PersonId, collar?: Frame) {
  const key = collar ? who + "/collar" : who;
  let a = p.worn.get(key);
  if (!a) {
    const shift = p.fits[FITS.indexOf(who)], out = Int16Array.from(p.position);
    if (shift) for (let i = 0; i < out.length; i++) out[i] += shift[i];
    if (collar) {
      const unit = Math.cbrt(Math.abs(collar.inverses[0].determinant())), base = collar.at[collar.names.indexOf("Neck")].y, n = p.shared.normal;
      for (let i = 0; i < p.section.length; i++) {
        if (p.section[i] !== BODY.neck) continue;
        const k = 0.009 * THREE.MathUtils.smoothstep(base + 0.075 - out[i * 4 + 1] * unit, 0, 0.05) / unit;
        out[i * 4] -= n.getX(i) * k;
        out[i * 4 + 1] -= n.getY(i) * k;
        out[i * 4 + 2] -= n.getZ(i) * k;
      }
    }
    p.worn.set(key, (a = xyz(out, false)));
  }
  return a;
}
/** The triangles of the sections that show. */
function cut(p: Part, sections: number[]) {
  const key = [...sections].sort((a, b) => a - b).join();
  let a = p.cuts.get(key);
  if (!a) {
    const on = new Set(sections), out: number[] = [];
    for (let t = 0; t < p.index.length; t += 3) if (on.has(p.section[p.index[t]])) out.push(p.index[t], p.index[t + 1], p.index[t + 2]);
    p.cuts.set(key, (a = new THREE.BufferAttribute(p.position.length / 4 < 65536 ? Uint16Array.from(out) : Uint32Array.from(out), 1)));
  }
  return a;
}

const linear = (hex: number | undefined, or: number) => new THREE.Color(hex ?? or);
/** the mean of the undyed wool, and what the packer brought every head of hair to */
const WOOL = 0x7b7874, HAIR_GREY = 0.22;
/** The hair dyes of the choice screen as they come out on real strands, which are never as strong as a flat swatch. */
const STRANDS = [0x2a2118, 0x53392a, 0x7d5a38, 0xa88f6a, 0x7f4a32, 0xb4afa7];
const over = (c: THREE.Color, by: THREE.Color) => new THREE.Color(c.r / by.r, c.g / by.g, c.b / by.b);

/** What each section's painted colour is multiplied by, for one look. */
export function tints(look: Partial<Look>): Record<number, THREE.Color> {
  const own = CAST[personOf(look)], tone = linear(SKINS[look.skin ?? -1], SKINS[own.skin]), skin = over(tone, linear(SKINS[own.skin], 0));
  const shade = linear(STRANDS[HAIRS[look.hairColor ?? -1] ? look.hairColor! : own.hairColor], 0), hair = shade.clone().multiplyScalar(1 / HAIR_GREY), wool = over(linear(COATS[look.coat ?? -1], COATS[own.coat]), linear(WOOL, 0));
  const B = BODY, dark = new THREE.Color(0.1, 0.09, 0.08);
  return {
    [B.face]: skin, [B.forearm]: skin, [B.hand]: skin, [B.neck]: skin,
    [B.scalp]: skin.clone().lerp(over(shade, tone), 0.8), [B.tunic]: wool, [B.sleeve]: wool,
    [B.hair]: hair, [B.beard]: hair, [B.brows]: hair.clone().multiplyScalar(0.75), [B.lashes]: dark,
  };
}
function paint(p: Part, colours: Record<number, THREE.Color>) {
  const out = new Float32Array(p.section.length * 3).fill(1);
  p.section.forEach((s, i) => colours[s]?.toArray(out, i * 3));
  return new THREE.BufferAttribute(out, 3);
}

/** One draw: shared points, its own cut and (for skin, hair and wool) its own colours. */
function piece(p: Part, sections: number[], who: PersonId, colours?: Record<number, THREE.Color>, collar?: Frame) {
  const index = cut(p, sections);
  if (!index.count) return null;
  const g = new THREE.BufferGeometry().setIndex(index).setAttribute("position", positions(p, who, collar));
  for (const k in p.shared) g.setAttribute(k, p.shared[k] as THREE.BufferAttribute);
  if (colours) g.setAttribute("color", paint(p, colours));
  g.userData.owner = "shared";
  const m = new THREE.SkinnedMesh(g, p.material);
  m.name = p.name;
  m.castShadow = p.name !== "hair";
  m.receiveShadow = true;
  return m;
}

/** A person standing on a rig, dressed. */
export class Dressed extends PersonSkin {
  readonly who: PersonId;
  readonly code: string;
  readonly light: boolean;
  private drawn2: THREE.SkinnedMesh[] = [];
  constructor(rig: Rig, who: PersonId, code: string, light: boolean, frame: Frame, drawn: THREE.SkinnedMesh[]) {
    super(rig, frame);
    this.who = who;
    this.code = code;
    this.light = light;
    this.drawn2 = drawn;
    this.root.userData.person = `${who} ${code}`; // for the checks that ask whom a scene shows
    this.put(drawn);
  }
  dispose() {
    super.dispose();
    // the points are shared with everyone else of this shape: let go of them before the rest is freed
    for (const { geometry: g } of this.drawn2) {
      for (const k of Object.keys(g.attributes)) if (k !== "color") g.deleteAttribute(k);
      g.setIndex(null);
      g.dispose();
    }
    this.drawn2 = [];
  }
}

/** Everything `dress` needs, fetched but not yet put on. */
export async function fetchPerson(look: Partial<Look>, code: string, light: boolean) {
  const who = personOf(look), plan = cutFor(code);
  const [body, ...worn] = await Promise.all([loadBody(who, light), ...plan.suits.map((s) => loadSuit(s.id, light))]);
  return { who, plan, body, worn };
}

/**
 * Put the person `look` describes, wearing `code` (play/wardrobe.ts), on a rig. `light` picks the light versions. Rejects if a
 * file does not arrive, before the rig is touched; `still` is asked last, so a slow download never lands on the wrong rig.
 */
export async function dress(rig: Rig, look: Partial<Look>, code: string, light: boolean, still: () => boolean = () => true): Promise<Dressed | null> {
  const { who, plan, body, worn } = await fetchPerson(look, code, light);
  if (!still()) return null;
  const colours = tints(look);
  const plated = !plan.body.includes(BODY.tunic);
  const drawn = [piece(body.body, plan.body, who, colours, plated ? body.frame : undefined), piece(body.hair, plan.hair, who, colours), ...plan.suits.map((s, i) => piece(worn[i], s.sections, who))];
  return new Dressed(rig, who, code, light, body.frame, drawn.filter((m) => !!m));
}
