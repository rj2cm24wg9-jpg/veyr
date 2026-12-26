import * as THREE from "three";
import { gobkitTries, loadGobkit } from "../play/gobkit.ts";
import { COATS, HAIRS, SKINS, type Look } from "../look.ts";
import { CAST, personOf, type PersonId } from "../cast.ts";
import type { Rig } from "./rig.ts";
import { BODY, SLOT_SECTIONS, SUITS, cutFor, type SuitId } from "./people-cut.ts";
import { drawIn, layOver, letOut, standIn, type Cloth, type Limb } from "./people-fit.ts";
import { PersonSkin, type Frame } from "./people-skin.ts";
import { circletGeometry, circletMaterial } from "./people-circlet.ts";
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
  /** of a body: how much of the hair's shade its scalp has at each point */
  shade?: Float32Array;
  /** of a body: how much of the light the hair keeps from the skin beside it, 0 to 1 */
  under?: Float32Array;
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

/** How long, in milliseconds, someone may be missing before somebody stands in for them, and after how long the next in a queue is not kept waiting. */
export const MISSED = 6000, STALLED = 20000;
const signal = () => { let give = () => {}; return { given: new Promise<void>((ready) => (give = ready)), give: () => give() }; };
/**
 * What is known of a file that is not here yet. It is awaited from the first time anyone asks for it, so asking again, for other
 * armour or another colour, does not start the wait anew: `missed` is given after MISSED, `tried` once the host has answered, well
 * or badly, or has STALLED. A file it refuses is asked for over and over for two minutes (gobkit.ts); then it is `refused`.
 */
type Way = { missed: ReturnType<typeof signal>; tried: ReturnType<typeof signal>; refused: boolean };
const ways = new Map<string, Way>(), arrived = new Set<string>();
gobkitTries.onError = (url) => ways.get(url)?.tried.give();
const bodies = new Map<string, Promise<Body>>(), suits = new Map<string, Promise<Part>>();
/** Files on their way (the browser checks wait for none). */
let waiting = 0;
export const peopleLoading = () => waiting;
function once<T>(map: Map<string, Promise<T>>, url: string, make: (scene: THREE.Object3D) => T) {
  let p = map.get(url);
  if (!p) {
    const way = ways.get(url) ?? { missed: signal(), tried: signal(), refused: false }, clocks = [setTimeout(way.missed.give, MISSED), setTimeout(way.tried.give, STALLED)];
    ways.set(url, way);
    waiting++;
    p = loadGobkit(url).then((t) => {
      const made = make(t.scene);
      arrived.add(url);
      ways.delete(url);
      return made;
    }).finally(() => {
      waiting--;
      clocks.forEach(clearTimeout);
      way.tried.give();
    });
    map.set(url, p);
    // a failed download is asked for again next time
    p.catch(() => { map.delete(url); way.refused = true; });
  }
  return p;
}
const files = (look: Partial<Look>, code: string, light: boolean) => [file("player", personOf(look), light), ...cutFor(code).suits.map((s) => file("armour", s.id, light))];
/** Settles when someone has been missing for too long: one of these files is still not here. Never, if they all are. */
export const missed = (look: Partial<Look>, code: string, light: boolean) => Promise.race(files(look, code, light).flatMap((url) => ways.get(url)?.missed.given ?? []));
/** Settles when the host has answered for all of these files, well or badly: whoever is next in a queue need not wait longer. */
export const tried = (look: Partial<Look>, code: string, light: boolean) => Promise.all(files(look, code, light).map((url) => ways.get(url)?.tried.given));
/** As much of `code` as is here, and their own clothes for the rest; null while they are not here themselves. */
export const soFar = (look: Partial<Look>, code: string, light: boolean) => (arrived.has(files(look, "-----", light)[0]) ? [...code].map((l) => (SUITS[l] && !arrived.has(file("armour", SUITS[l].id, light)) ? "-" : l)).join("") : null);
const meshes = (scene: THREE.Object3D) => { const out = new Map<string, THREE.Mesh>(); scene.traverse((o) => (o as THREE.Mesh).isMesh && out.set(o.name, o as THREE.Mesh)); return out; };

/** None of the hair's shade along the edge of the scalp, all of it 12 mm further in: under a hood or a helm that edge is all there is to see of the hair. */
export function hairline({ position: at, section: s }: Pick<Part, "position" | "section">, unit: number) {
  const place = (i: number) => `${at[i * 4]},${at[i * 4 + 1]},${at[i * 4 + 2]}`, skin = new Set<string>(), rim: number[] = [], out = new Float32Array(s.length);
  s.forEach((n, i) => (n === BODY.face || n === BODY.neck) && skin.add(place(i)));
  s.forEach((n, i) => n === BODY.scalp && skin.has(place(i)) && rim.push(i));
  s.forEach((n, i) => {
    if (n !== BODY.scalp) return;
    const near = rim.reduce((d, j) => Math.min(d, Math.hypot(at[i * 4] - at[j * 4], at[i * 4 + 1] - at[j * 4 + 1], at[i * 4 + 2] - at[j * 4 + 2])), Infinity);
    out[i] = THREE.MathUtils.smoothstep(near * unit, 0, 0.012);
  });
  return out;
}

/**
 * The soft shade hair throws on the skin beside it, too fine for any shadow map: without it a head of hair looks cut out and laid on.
 * Every point of the hair is a small disc between the skin and the sky. 0 in the open, 1 where nothing but hair is above.
 */
export function underHair(skin: Pick<Part, "position" | "section"> & { shared: { normal: Pick<Attr, "getX" | "getY" | "getZ"> } }, hair: Pick<Part, "position" | "section" | "index">, unit: number) {
  const { position: at, section, shared: { normal } } = skin, out = new Float32Array(section.length), size = new Float32Array(hair.section.length), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let t = 0; t < hair.index.length; t += 3) {
    const i = hair.index[t], j = hair.index[t + 1], k = hair.index[t + 2];
    if (hair.section[i] !== BODY.hair) continue;
    a.fromArray(hair.position, i * 4);
    const third = b.fromArray(hair.position, j * 4).sub(a).cross(c.fromArray(hair.position, k * 4).sub(a)).length() * unit * unit / 6;
    size[i] += third; size[j] += third; size[k] += third;
  }
  // in metres: place and size, one after the other
  const discs = new Float32Array(size.length * 4), FAR = 0.05;
  let n = 0;
  size.forEach((m, i) => { if (m) { for (let e = 0; e < 3; e++) discs[n++] = hair.position[i * 4 + e] * unit; discs[n++] = m; } });
  for (let i = 0; i < section.length; i++) {
    if (section[i] !== BODY.face && section[i] !== BODY.neck && section[i] !== BODY.scalp) continue;
    const px = at[i * 4] * unit, py = at[i * 4 + 1] * unit, pz = at[i * 4 + 2] * unit, nx = normal.getX(i), ny = normal.getY(i), nz = normal.getZ(i);
    let dark = 0;
    for (let j = 0; j < n; j += 4) {
      const y = discs[j + 1] - py;
      if (y > FAR || y < -FAR) continue;
      const x = discs[j] - px, z = discs[j + 2] - pz, d = x * x + y * y + z * z, above = x * nx + y * ny + z * nz;
      if (above > 0 && d < FAR * FAR) dark += (discs[j + 3] * above) / (Math.sqrt(d) * Math.PI * (d + 4e-5));
    }
    out[i] = 1 - Math.exp(-2 * dark);
  }
  return out;
}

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
  body.shade = hairline(body, unit);
  body.under = underHair(body as never, hair, unit);
  const foot = at[names.indexOf("LeftFoot")], toe = at[names.indexOf("LeftToeBase")];
  return { frame: { names, parent, at, inverses: boneInverses, height: top, heel: foot.z - back, toe: front - toe.z }, body, hair };
});
const loadSuit = (id: SuitId, light: boolean) => once(suits, file("armour", id, light), (scene) => part([...meshes(scene).values()][0], "suit"));

/** Takes everyone's pictures off the graphics card; whoever is still seen puts theirs back with the next frame. */
export function rest() {
  const free = ({ material: m }: Part) => { for (const t of [m.map, m.normalMap, m.roughnessMap, m.metalnessMap, m.aoMap]) t?.dispose(); };
  for (const b of bodies.values()) void b.then(({ body, hair }) => (free(body), free(hair)), () => {});
  for (const s of suits.values()) void s.then(free, () => {});
}

const skirted = new WeakSet<Part>();
/** How far over the wearer's own clothes a suit is drawn, and how much further whatever hangs from the waist, before and behind: tenths of a millimetre. */
const OVERLIES = 100, HANGS = 250;
/**
 * What hangs from the waist turns with the legs under it: as much as trousers do at every height, where the files let it lag, and
 * in the middle with whichever leg is further forward (or, behind, further back). So no knee comes through a breastplate's skirt.
 * The wearer's `own` tunic, belt and all, is softer: its middle hangs from the leg in front instead of going all the way with it.
 */
function skirt(p: Part, frame: Frame, own = false) {
  if (skirted.has(p)) return p;
  skirted.add(p);
  // the free fourth number of every point says how far over the rest it lies (people-shade.ts, LIFT)
  if (!own) for (let i = 3; i < p.position.length; i += 4) p.position[i] = OVERLIES;
  const at = p.shared.skinIndex.array as Uint8Array, by = p.shared.skinWeight.array as Uint8Array, unit = metres(frame), { smoothstep } = THREE.MathUtils;
  // the two joints after the body's own are PersonSkin's HEM
  const left = frame.names.indexOf("LeftUpLeg"), right = frame.names.indexOf("RightUpLeg"), hips = frame.names.indexOf("Hips"), hem = frame.names.length;
  const lies = (i: number) => { let t = 0; for (let c = 0; c < 4; c++) if (at[i * 4 + c] === left || at[i * 4 + c] === right) t += by[i * 4 + c] / 255; return t; };
  let { y, z } = frame.at[left];
  if (!own) {
    // the suits were fitted to a body between the five: where the files' own share of the legs is a half tells how high its hips are
    let n = y = z = 0;
    for (let i = 0; i < p.section.length; i++) if (p.section[i] === BODY.tunic && Math.abs(lies(i) - 0.43) < 0.06) { y += p.position[i * 4 + 1]; z += p.position[i * 4 + 2]; n++; }
    if (!n) return p;
    y = (y / n) * unit + 0.04;
    z = (z / n) * unit;
  }
  const [narrow, wide, half] = own ? [0, 0.07, 0.6] : [0.03, 0.1, 1];
  for (let i = 0; i < p.section.length; i++) {
    if (p.section[i] !== BODY.tunic && !(own && p.section[i] === BODY.belt)) continue;
    // measured on trousers: the turn begins four centimetres above the hip joint in the middle and fourteen at the sides, and is whole twenty below that
    const x = p.position[i * 4] * unit, k = smoothstep(y + 0.04 + 0.1 * smoothstep(Math.abs(x), 0.02, 0.15) - p.position[i * 4 + 1] * unit, 0, 0.2);
    if (!k) continue;
    // the back of a suit's skirt is one sheet, as far round as its corners: it hangs on the leg further back, and the other goes from under it
    const over = p.position[i * 4 + 2] * unit - z, front = smoothstep(over, -0.05, 0.05), sheet = own ? 0 : 1 - smoothstep(Math.atan2(Math.abs(x), -over), 0.75, 1.15);
    const middle = k * Math.max(sheet, 1 - smoothstep(Math.abs(x), narrow, wide));
    p.position[i * 4 + 3] += HANGS * k * (1 - smoothstep(Math.abs(x), 0.1, 0.18));
    const share = new Map<number, number>([[x > 0 ? left : right, k - middle], [hem, middle * front * half], [hem + 1, middle * (1 - front) * half], [hips, middle * (1 - half)]]), legs = lies(i);
    for (let c = 0; c < 4; c++) { const j = at[i * 4 + c], w = by[i * 4 + c] / 255; if (w && j !== left && j !== right) share.set(j, (share.get(j) ?? 0) + (w / (1 - legs)) * (1 - k)); }
    const most = [...share].sort((a, b) => b[1] - a[1]).slice(0, 4), all = most.reduce((t, [, w]) => t + w, 0);
    let rest = 255;
    for (let c = 0; c < 4; c++) {
      const w = c < most.length ? Math.min(rest, Math.round((most[c][1] / all) * 255)) : 0;
      at[i * 4 + c] = w ? most[c][0] : 0;
      by[i * 4 + c] = w;
      rest -= w;
    }
    by[i * 4] += rest;
  }
  return p;
}

const metres = (f: Frame) => Math.cbrt(Math.abs(f.inverses[0].determinant()));
/** The part's points on one person. `fit` changes them for what else is worn, once for each `key`. */
function positions(p: Part, who: PersonId, key = "", fit?: (c: Cloth) => void) {
  let a = p.worn.get(who + key);
  if (!a) {
    const shift = p.fits[FITS.indexOf(who)], out = Int16Array.from(p.position);
    if (shift) for (let i = 0; i < out.length; i++) out[i] += shift[i];
    fit?.({ position: out, section: p.section, index: p.index });
    p.worn.set(who + key, (a = xyz(out, false)));
  }
  return a;
}
const cloth = (p: Part, who: PersonId, fit?: Fit): Cloth => ({ position: (positions(p, who, fit?.key, fit?.fit) as THREE.InterleavedBufferAttribute).data.array as Int16Array, section: p.section, index: p.index });

/** The neck drawn in under a breastplate, whose collar lies closer than the tunic's. */
function collar(c: Cloth, p: Part, f: Frame) {
  const unit = metres(f), base = f.at[f.names.indexOf("Neck")].y, n = p.shared.normal, out = c.position;
  for (let i = 0; i < c.section.length; i++) {
    if (c.section[i] !== BODY.neck) continue;
    const k = (0.009 * THREE.MathUtils.smoothstep(base + 0.075 - out[i * 4 + 1] * unit, 0, 0.05)) / unit;
    out[i * 4] -= n.getX(i) * k;
    out[i * 4 + 1] -= n.getY(i) * k;
    out[i * 4 + 2] -= n.getZ(i) * k;
  }
}
/** The suits a person has on, slot by slot; two slots of one suit are the same part. */
type Worn = { chest?: Part; hands?: Part; legs?: Part; feet?: Part };
/**
 * What of the wearer's own clothes meets armour lies under it, and a skirt over what is on the legs: see people-fit.ts.
 * Gives, for the body, the hair, the breastplate and the leg piece, what to change and a name for it.
 */
function overAndUnder(code: string, who: PersonId, { body, frame: f }: Body, w: Worn, light: boolean) {
  const unit = metres(f), gap = light ? 0.01 : 0.006, B = BODY, [, CHEST, HANDS, LEGS, FEET] = SLOT_SECTIONS, [, chest, hands, legs, feet] = [...code].map((l) => SUITS[l]);
  const both = (from: string, to: string, fit: (l: Limb) => void) => (["Left", "Right"] as const).forEach((s) => fit({ from: f.at[f.names.indexOf(s + from)].toArray(), to: f.at[f.names.indexOf(s + to)].toArray(), side: s === "Left" ? 1 : -1 }));
  const thigh = (fit: (l: Limb) => void) => both("UpLeg", "Leg", fit), shin = (fit: (l: Limb) => void) => both("Leg", "Foot", fit);
  const own = (c: Cloth) => {
    if (w.chest) collar(c, body, f);
    if (w.chest && !w.hands) both("Arm", "ForeArm", (l) => drawIn(c, [B.cuffed], cloth(w.chest!, who), CHEST.slice(1), unit, l, gap));
    if (w.hands) both("ForeArm", "Hand", (l) => drawIn(c, [B.cuffed], cloth(w.hands!, who), HANDS, unit, l, gap));
    if (w.legs && !w.chest) {
      thigh((l) => letOut(c, [B.tunic], cloth(w.legs!, who), LEGS.slice(0, 1), unit, l, gap));
      // the leg piece is drawn nearer than it lies, as all armour is: so is the tunic then, from the waist down, and by a little more
      const waist = f.at[f.names.indexOf("LeftUpLeg")].y + 0.2;
      for (let i = 0; i < c.section.length; i++) if (c.section[i] === B.tunic || c.section[i] === B.belt) c.position[i * 4 + 3] += 2 * OVERLIES * THREE.MathUtils.smoothstep(waist - c.position[i * 4 + 1] * unit, 0, 0.05);
    }
    if (!w.feet || legs?.greaves) return;
    if (feet?.tall) shin((l) => drawIn(c, [B.thigh, B.knee, B.shin], cloth(w.feet!, who), FEET.slice(0, 1), unit, l, 2 * gap));
    else shin((l) => { standIn(c, [B.shaft], unit, l.side, 0.02); drawIn(c, [B.shaft], cloth(w.feet!, who), FEET, unit, l, gap); });
  };
  const skirts = (c: Cloth) => thigh((l) => (w.legs ? letOut(c, CHEST.slice(0, 1), cloth(w.legs, who), LEGS.slice(0, 1), unit, l, gap) : letOut(c, CHEST.slice(0, 1), cloth(body, who), [B.thigh, B.knee], unit, l, gap)));
  // hair falls over a breastplate, not into it, and is drawn as far forward as the plate is, or the plate would swallow it all the same
  const neck = f.at[f.names.indexOf("Neck")].y;
  const hair: Fit | undefined = w.chest && { key: `/${chest!.id}`, fit: (c) => {
    layOver(c, [B.hair], cloth(w.chest!, who), CHEST.slice(0, 2), unit, neck + 0.12, 0.022);
    for (let i = 0; i < c.section.length; i++) c.position[i * 4 + 3] = OVERLIES * THREE.MathUtils.smoothstep(neck + 0.1 - c.position[i * 4 + 1] * unit, 0, 0.05);
  } };
  const mine: Fit = { key: `/${[w.chest && !w.hands ? chest?.id : !!w.chest, hands?.id, w.chest ? !!legs : legs?.id, legs?.greaves ? "" : feet?.id].join()}`, fit: own };
  // a suit's own leg piece was made to lie under its own skirt
  if (w.chest && w.chest === w.legs) return { own: mine, hair };
  const coat: Fit | undefined = w.chest && { key: `/${legs?.id ?? "own"}`, fit: skirts };
  // and round the hips, where nobody sees it, the leg piece goes in
  const { y, z } = f.at[f.names.indexOf("LeftUpLeg")], hips: Limb = { from: [0, y + 0.14, z], to: [0, y, z], side: 0 };
  const under = (c: Cloth) => drawIn(c, LEGS.slice(0, 1), w.chest ? cloth(w.chest, who, coat) : cloth(body, who, mine), w.chest ? CHEST.slice(0, 1) : [B.tunic], unit, hips, 3 * gap, 0.12);
  return { own: mine, hair, chest: coat, legs: w.legs && { key: `/${chest?.id ?? "own"}`, fit: under } };
}
type Fit = { key: string; fit: (c: Cloth) => void };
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
/** Sleeves, belt, trousers and boots: how they are painted, and what each of the five wears. The coat is the player's to choose. */
const PAINTED = [0x4a433b, 0x6d4529, 0x523928, 0x684d37];
const OUTFIT: Record<PersonId, number[]> = {
  hallam: [0x8a8070, 0x43291c, 0x37332f, 0x48352a],
  edric: [0x4c4433, 0x7a5a38, 0x7b5f3f, 0x54402f],
  aldric: [0x5c3127, 0x7a5a30, 0x57514a, 0x352b25],
  corin: [0x857660, 0x3a2b21, 0x4b4640, 0x7f6243],
  isolde: [0x8f8472, 0x8a5030, 0x3a322c, 0x6d4029],
};
const over = (c: THREE.Color, by: THREE.Color) => new THREE.Color(c.r / by.r, c.g / by.g, c.b / by.b);

/** What each section's painted colour is multiplied by, for one look. */
export function tints(look: Partial<Look>): Record<number, THREE.Color> {
  const who = personOf(look), own = CAST[who], tone = linear(SKINS[look.skin ?? -1], SKINS[own.skin]), skin = over(tone, linear(SKINS[own.skin], 0));
  const shade = linear(STRANDS[HAIRS[look.hairColor ?? -1] ? look.hairColor! : own.hairColor], 0), hair = shade.clone().multiplyScalar(1 / HAIR_GREY), wool = over(linear(COATS[look.coat ?? -1], COATS[own.coat]), linear(WOOL, 0));
  const B = BODY, dark = new THREE.Color(0.1, 0.09, 0.08), [sleeves, belt, trousers, boots] = OUTFIT[who].map((c, i) => over(linear(c, 0), linear(PAINTED[i], 0)));
  return {
    [B.face]: skin, [B.forearm]: skin, [B.hand]: skin, [B.neck]: skin,
    [B.scalp]: skin.clone().lerp(over(shade, tone), 0.8), [B.tunic]: wool, [B.sleeve]: wool,
    [B.cuffed]: sleeves, [B.belt]: belt, [B.thigh]: trousers, [B.knee]: trousers, [B.shin]: trousers, [B.shaft]: boots, [B.foot]: boots,
    [B.hair]: hair, [B.beard]: hair, [B.brows]: hair.clone().multiplyScalar(0.75), [B.lashes]: dark,
  };
}
const shadow = new THREE.Color();
function paint(p: Part, colours: Record<number, THREE.Color>) {
  const out = new Float32Array(p.section.length * 3).fill(1), c = new THREE.Color();
  p.section.forEach((s, i) => {
    if (!colours[s]) return;
    c.copy(colours[s]);
    if (p.shade && s === BODY.scalp) c.lerpColors(colours[BODY.face], colours[s], p.shade[i]);
    // skin in the shade goes a little redder: some light still comes through it
    if (p.under?.[i]) c.multiply(shadow.setRGB(1 - 0.5 * p.under[i], 1 - 0.62 * p.under[i], 1 - 0.68 * p.under[i]));
    c.toArray(out, i * 3);
  });
  return new THREE.BufferAttribute(out, 3);
}

/** One draw: shared points, its own cut and (for skin, hair and wool) its own colours. */
function piece(p: Part, sections: number[], who: PersonId, colours?: Record<number, THREE.Color>, fit?: Fit) {
  const index = cut(p, sections);
  if (!index.count) return null;
  const at = positions(p, who, fit?.key, fit?.fit) as THREE.InterleavedBufferAttribute, g = new THREE.BufferGeometry().setIndex(index).setAttribute("position", at);
  g.setAttribute("lift", new THREE.InterleavedBufferAttribute(at.data, 1, 3, false));
  for (const k in p.shared) g.setAttribute(k, p.shared[k] as THREE.BufferAttribute);
  if (colours) g.setAttribute("color", paint(p, colours));
  g.userData.owner = "shared";
  const m = new THREE.SkinnedMesh(g, p.material);
  m.name = p.name;
  m.castShadow = p.name !== "hair";
  m.receiveShadow = true;
  return m;
}

const circlets = new Map<string, THREE.BufferGeometry>();
/** The gold circlet as it lies on this head; it hangs on the head joint. */
function circlet(b: Body, who: PersonId, light: boolean) {
  const key = who + (light ? "/light" : "");
  let g = circlets.get(key);
  if (!g) {
    circlets.set(key, (g = circletGeometry([b.body, b.hair], metres(b.frame), b.frame.at[b.frame.names.indexOf("Head")], light)));
  }
  const m = new THREE.Mesh(g, circletMaterial());
  m.name = "circlet";
  m.castShadow = m.receiveShadow = true;
  return m;
}

/** A person standing on a rig, dressed. */
export class Dressed extends PersonSkin {
  readonly who: PersonId;
  light: boolean;
  /** what they have on now (play/wardrobe.ts) */
  code = "";
  private drawn2: THREE.SkinnedMesh[] = [];
  private gold: THREE.Mesh | null = null;
  constructor(rig: Rig, who: PersonId, light: boolean, frame: Frame) {
    super(rig, frame);
    this.who = who;
    this.light = light;
  }
  /** Off with what they have on, on with what `fetchPerson` brought, light or not: both versions of a person have the same joints. */
  wear(look: Partial<Look>, all: Fetched) {
    this.strip();
    this.light = all.light;
    const { who, code, plan, body, worn } = all, colours = tints(look), { chest, legs } = wornBy(all), fits = fitsOf(all);
    const drawn = [piece(body.body, plan.body, who, colours, fits.own), piece(body.hair, plan.hair, who, colours, fits.hair), ...plan.suits.map((s, i) => piece(worn[i], s.sections, who, undefined, worn[i] === chest ? fits.chest : worn[i] === legs ? fits.legs : undefined))];
    this.code = code;
    this.root.userData.person = `${who} ${code}`; // for the checks that ask whom a scene shows
    this.put((this.drawn2 = drawn.filter((m) => !!m)));
    if (plan.circlet) this.bones.find((b) => b.name === "mixamorigHead")?.add((this.gold = circlet(body, who, this.light)));
    return this;
  }
  private strip() {
    // the points are shared with everyone else of this shape: let go of them before the rest is freed
    for (const m of this.drawn2) {
      const g = m.geometry;
      m.removeFromParent();
      for (const k of Object.keys(g.attributes)) if (k !== "color") g.deleteAttribute(k);
      g.setIndex(null);
      g.dispose();
    }
    this.drawn2 = [];
    this.gold?.removeFromParent();
    this.gold = null;
  }
  dispose() {
    super.dispose();
    this.strip();
  }
}

type Fetched = Awaited<ReturnType<typeof fetchPerson>>;
function wornBy({ code, plan, worn }: Fetched): Worn {
  const [, chest, hands, legs, feet] = [0, 1, 2, 3, 4].map((i) => worn[plan.suits.findIndex((s) => s.id === SUITS[code[i]]?.id)] as Part | undefined);
  return { chest, hands, legs, feet };
}
const fitsOf = (all: Fetched) => overAndUnder(all.code, all.who, all.body, wornBy(all), all.light);
/** Where the points of the wearer and of each suit lie on this person, four numbers to a point; the wearer's own as they lie under the rest. */
export const pointsOf = (all: Fetched) => ({ body: cloth(all.body.body, all.who, fitsOf(all).own).position, worn: all.worn.map((p) => cloth(p, all.who).position) });
/** Everything it takes to dress someone, fetched but not yet put on. */
export async function fetchPerson(look: Partial<Look>, code: string, light: boolean) {
  const who = personOf(look), plan = cutFor(code);
  const [body, ...worn] = await Promise.all([loadBody(who, light), ...plan.suits.map((s) => loadSuit(s.id, light))]);
  skirt(body.body, body.frame, true);
  return { who, code, light, plan, body, worn: worn.map((p) => skirt(p, body.frame)) };
}

/**
 * Put the person `look` describes, wearing `code` (play/wardrobe.ts), on a rig. `light` picks the light versions. Rejects if a
 * file does not arrive, before the rig is touched; `still` is asked last, so a slow download never lands on the wrong rig.
 */
export async function dress(rig: Rig, look: Partial<Look>, code: string, light: boolean, still: () => boolean = () => true): Promise<Dressed | null> {
  const all = await fetchPerson(look, code, light);
  return still() ? new Dressed(rig, all.who, light, all.body.frame).wear(look, all) : null;
}

/**
 * The same for someone out in the world, who should not be gone while a file is on its way: they are there as soon as their body
 * is, in what has arrived of `code` and their own clothes for the rest, and put each other piece on as it comes. If the body is
 * long in coming, the rig's own plain figure stands in. Rejects only if the body does not arrive.
 */
export async function appear(rig: Rig, look: Partial<Look>, code: string, light: boolean, still: () => boolean): Promise<Dressed | null> {
  const bare = rig.mesh.skeleton.bones[0], [url] = files(look, code, light), here = () => soFar(look, code, light);
  const given = ways.get(url)?.refused, body = loadBody(personOf(look), light), coming = cutFor(code).suits.map((s) => loadSuit(s.id, light));
  for (const c of [body, ...coming]) c.catch(() => {});
  /** On with what comes later, piece by piece, as soon as that takes nothing off them again. */
  const later = (person: Dressed | null) => {
    if (person && (person.code !== code || person.light !== light)) for (const c of [body, ...coming]) void c.then(async () => {
      const now = here();
      if (now === null || [...person.code].some((l, i) => l !== "-" && now[i] === "-")) return;
      const all = await fetchPerson(look, now, light);
      if (still() && all.code === here() && (all.code !== person.code || all.light !== person.light)) person.wear(look, all);
    }).catch(() => {});
    return person;
  };
  // the picture quality has changed: they stay as they were until the other version is there
  const other = soFar(look, code, !light);
  if (other && (here() === null || (here() !== code && other === code))) {
    rig.mesh.layers.disable(0);
    return later(await dress(rig, look, other, !light, still));
  }
  // asked for in vain before: nobody waits for it a second time, but it is asked for all the same
  if (given) {
    rig.mesh.layers.enable(0);
    throw new Error(`${url} does not arrive`);
  }
  // the sword and shield would hang in the air with nobody there to hold them
  bare.visible = false;
  let gone = true;
  void missed(look, "-----", light).then(() => { if (gone) { bare.visible = true; rig.mesh.layers.enable(0); } });
  try {
    await body;
    rig.mesh.layers.disable(0);
    return later(await dress(rig, look, here()!, light, still));
  } finally {
    gone = false;
    bare.visible = true;
  }
}
