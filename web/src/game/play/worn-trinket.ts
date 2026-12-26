/**
 * The worn trinket, on the hero: Elspeth's hound bell swings from the belt on Boe's collar, an amulet hangs from a jewelled collar worn over
 * the cloak, a ring is strapped to a cuff on the sword arm whose jewel stands clear of the cloak (and sits on the hand you see in first person). Made to be read from
 * behind on a phone, which is where the player looks from. Looks only: the item, its numbers and the save are untouched.
 *
 * It costs no draw. The body the hero is posed by stays in the scene behind the painted one with none of its triangles
 * drawn, and the renderer still issues a call for it; while a trinket is worn that empty call is left out.
 */
import * as THREE from "three";
import { PLAY_ITEMS } from "../data/items.ts";
import { armourLook } from "./gear.ts";
import { facets } from "./held-look.ts";
import { Shapes, houndBell, type P } from "./trinket-shapes.ts";
import { TrinketWard } from "./trinket-ward.ts";
import { keptOff, tellWorn, type Worn, type WornNews } from "./worn-effect.ts";
import { heroGuard } from "../combat/hero-guard.ts";

type Bone = "hips" | "chest" | "handR";
type Place = { bone: Bone; at: P; turn?: P; swings?: boolean };

const SILK: P = [156, 102, 204];
const GOLD: P = [188, 142, 66], SILVER: P = [186, 192, 200], BRONZE: P = [168, 110, 64], RED: P = [158, 46, 38];
const GEMS: Record<string, [gem: P, lit: P, metal: P]> = {
  trk_home_amethyst_ring: [[134, 82, 196], [196, 156, 240], BRONZE],
  trk_home_sapphire_amulet: [[36, 82, 186], [92, 144, 232], SILVER],
  trk_home_ruby_amulet: [[176, 28, 42], [244, 120, 116], GOLD],
};

/** Metres in the bone's own frame: +x the hero's left, +z ahead. */
// The bell hangs outside the cloak: any closer to the hip and the player, who sees the hero from behind, never sees it. It is
// on the right because a spare weapon on the back slants down to the left hip, and would hide it or run through it.
const PLACES: Record<string, Place> = {
  trk_hound_bell: { bone: "hips", at: [-0.265, 0.07, -0.17], swings: true },
  trk_home_sapphire_amulet: { bone: "chest", at: [0, 0, 0] },
  trk_home_ruby_amulet: { bone: "chest", at: [0, 0, 0] },
  trk_home_amethyst_ring: { bone: "handR", at: [0, 0, 0] },
};
export const WORN_TRINKETS = Object.keys(PLACES);

const unit = (a: P): P => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a: P, b: P): P => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const along = (at: P, ...by: [P, number][]): P => [0, 1, 2].map((i) => by.reduce((t, [d, k]) => t + d[i] * k, at[i])) as unknown as P;

/** A cut stone lying on `at`, its face towards `out`: `n` sides, a girdle and a table, paler where the light would catch it. */
function stone(s: Shapes, at: P, out: P, n: number, w: number, h: number, d: number, gem: P, lit: P) {
  const z = unit(out), x = unit(cross(Math.abs(z[1]) > 0.9 ? [0, 0, -1] : [0, 1, 0], z)), y = cross(z, x);
  const ring = (k: number, up: number) => Array.from({ length: n }, (_, j) => { const a = (-2 * Math.PI * j) / n + Math.PI / 2; return along(at, [x, Math.cos(a) * w * k], [y, Math.sin(a) * h * k], [z, up]); });
  s.loft([ring(1, 0), ring(0.55, d)], (_, j) => (j === 0 || j === n - 1 ? lit : gem));
}

/** Painted Dusk on something too small to be lit well: warm where it faces up, violet where it faces the ground. */
function dusk(rows: number[]) {
  for (let i = 0; i < rows.length; i += 18) {
    const at = (k: number): P => [rows[i + k * 6], rows[i + k * 6 + 1], rows[i + k * 6 + 2]], a = at(0), b = at(1), c = at(2);
    const up = unit(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]))[1];
    const to = up > 0 ? [255, 222, 164] : [66, 48, 98], k = Math.abs(up) * (up > 0 ? 0.3 : 0.5);
    for (let v = 0; v < 3; v++) for (let j = 0; j < 3; j++) rows[i + v * 6 + 3 + j] += (to[j] - rows[i + v * 6 + 3 + j]) * k;
  }
  return rows;
}

/** The middle of the ring's cuff, which its favour hangs about. */
const CUFF: P = [0, 62, 0];
/**
 * What hangs from the ring's cuff, as it falls with the arm down. Behind the hero only the outer side of the wrist clears the
 * cloak and the bow, so the jewel stands off that side in a bronze setting, facing the player, with violet silk below it.
 */
function favour(id: string): number[] {
  const s = new Shapes(), [gem, lit, metal] = GEMS[id];
  // the ribbon it is tied on by, unseen until a blow carries the wrist across the body: see `hang`
  const tie: P[] = [[-46, 50, 0], [-46, 78, 0], [-100, 78, -8], [-100, 50, -8]];
  s.quad(tie[0], tie[1], tie[2], tie[3], SILK);
  s.quad(tie[3], tie[2], tie[1], tie[0], SILK);
  stone(s, [-112, 62, -14], [-0.25, 0.1, -1], 4, 88, 88, 12, metal, metal);
  stone(s, [-118, 63, -27], [-0.25, 0.1, -1], 6, 56, 64, 34, gem, lit);
  s.strap([-118, 4, -18], [-172, -152, -34], [0.94, -0.34, 0], 54, 6, SILK);
  return s.rows;
}

function shape(id: string, bare: boolean, plate: boolean): number[] {
  const s = new Shapes();
  if (id === "trk_hound_bell") {
    // Boe's red leather, a brass ring and the bell, hung from the belt at the origin: he was a very large hound
    // the collar itself, a closed loop drawn to a point by the weight, so that it is seen to be his and not a purse
    s.strap([-58, 36, 0], [58, 36, 0], [0, 1, 0], 30, 24, RED);
    for (const x of [-1, 1]) s.strap([x * 46, 40, 0], [x * 9, -70, 0], [x * 0.95, 0.32, 0], 36, 26, RED);
    houndBell(s, 0, -58, 0, 82, 7);
    return dusk(s.rows);
  }
  const [gem, lit, metal] = GEMS[id];
  if (id.endsWith("_ring")) {
    ring(s, 0, bare ? 0 : -70, bare ? 0 : 30, 13, 6, bare ? 5 : 4, gem, lit, metal);
    if (bare) return s.rows;
    band(s, 0, 62, 0, 50, 8, 34, 5, metal);
    s.strap([0, 30, 52], [0, -64, 46], [1, 0, 0], 11, 5, metal);
    s.rows.push(...favour(id)); // last, so that TrinketWear can find it
    return dusk(s.rows);
  }
  collar(s, gem, lit, metal, id === "trk_home_ruby_amulet", plate);
  return dusk(s.rows);
}

/** A livery collar: links of metal and enamel round the shoulders, over the cloak, the amulet before and its fellow stone behind. */
// The two are told apart by their outline and not only their colour: silver is a narrow chain, a long drop and one slim ribbon;
// gold, made later and dearer, is broad links, a six-sided jewel and a forked tail.
function collar(s: Shapes, gem: P, lit: P, metal: P, rich: boolean, plate: boolean) {
  const N = 12, wide = rich ? 34 : 17, enamel = gem.map((c) => c * 0.62) as unknown as P; // enamel is duller than the stone it matches
  const at = (k: number): P => { const a = (2 * Math.PI * k) / N, front = Math.cos(a); return [Math.sin(a) * 178, 138 - 62 * front * front - (front < 0 ? 0 : 10 * front), front > 0 ? front * 172 : front * 196]; };
  // a breastplate stands out below the shoulders and goes in to the neck above: the jewel hangs clear of the one, and the chain
  // must follow the other, or it is seen to hang in the air when a heavy blow bends the hero forward
  const lies: Record<number, [closer: number, lower: number]> = plate ? { 5: [0.7, 20], 6: [0.61, 26], 7: [0.64, 22], 8: [0.85, 10] } : {};
  const lie = (k: number): P => { const [x, y, z] = at(k), [closer, lower] = lies[k] ?? [1, 0]; return [x, y - lower, z * closer]; };
  const out = (k: number): P => { const a = (2 * Math.PI * k) / N; return unit([Math.sin(a) * 0.45, 0.25 + 0.9 * Math.sin(a) ** 2, Math.cos(a)]); };
  const edge = (k: number, side: number, up: number): P => { const t = unit([0, 1, 2].map((i) => at(k + 1)[i] - at(k - 1)[i]) as unknown as P), n = out(k); return along(lie(k), [unit(cross(n, t)), side * wide], [n, up]); };
  for (let k = 0; k < N; k++) {
    // silver is lost against a steel breastplate, so its chain carries an unbroken blue edge; gold can afford whole links
    const link = k % 2 ? enamel : metal, [top, foot] = rich ? [link, link] : [metal, enamel];
    s.quad(edge(k, -1, 0), edge(k + 1, -1, 0), edge(k + 1, 0, 12), edge(k, 0, 12), foot);
    s.quad(edge(k, 0, 12), edge(k + 1, 0, 12), edge(k + 1, 1, 0), edge(k, 1, 0), top);
  }
  // the quiver lies down the middle of the back and the bow across the right: the jewel behind hangs on the open left shoulder,
  // its silk falling outward because the foot of the quiver slants that way. It is pinned up on the links, not below them, so that
  // the head of a mace slung on the back does not cover it
  for (const [k, w, h] of rich ? [[0, 40, 50], [N / 2 - 1.3, 56, 66]] : [[0, 34, 62], [N / 2 - 1.3, 48, 92]]) {
    // the one behind faces the player, not the sky: a heavy blow bends the hero well forward
    const n = k ? unit([out(k)[0], plate ? 0.3 : 0.12, out(k)[2]]) : out(k), low = k ? along(at(k), [[0, -1, 0], h * 0.4], [n, plate ? 6 : 26]) : along(at(k), [[0, -1, 0], h + 6], [n, 6]), sides = rich && k ? 6 : 4;
    stone(s, low, n, sides, w * 1.3, h * 1.25, 9, metal, metal);
    const from = s.rows.length, cut = rich && !k ? 5 : sides;
    stone(s, along(low, [n, 9]), n, cut, w * 0.95, h * 0.95, 16, gem, lit);
    if (plate) {
      // the stone's back lies on its setting and is never seen: left out, it pays for the pad below. `loft` closes the two ends by turns
      const ends = from + cut * 2 * 18;
      s.rows = s.rows.filter((_, i) => i < ends || Math.floor((i - ends) / 18) % 2 === 1);
    }
    if (!k) continue;
    if (plate) {
      // the chain has gone in to the neck and the jewel lies out on the steel: a pad of silk fills between them, or from the side it floats
      const [a, b, t] = [lie(Math.floor(k)), lie(Math.ceil(k)), k % 1], link = [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t) as unknown as P;
      const across = unit(cross([0, 1, 0], n)), up = cross(n, across), edge = (p: P): [P, P] => [along(p, [across, -w / 2]), along(p, [across, w / 2])];
      const [[l0, l1], [t0, t1], [f0, f1]] = [edge(link), edge(along(low, [up, h * 0.75])), edge(along(low, [up, h * -0.75]))];
      s.quad(l0, t0, t1, l1, enamel);
      s.quad(l1, f1, f0, l0, enamel);
      s.tri(l0, f0, t0, enamel);
      s.tri(l1, t1, f1, enamel);
    }
    const tail = (x: number, from: number, to: number, w: number) => s.strap(along(low, [[0, -1, 0], from], [n, 12]), along(low, [[1, 0, 0], x + 30], [[0, -1, 0], to], [[0, 0, -1], 46]), [1, 0, 0], w, 6, gem);
    if (rich) for (const x of [-34, 34]) tail(x, h * 0.85, h + 116, 40);
    else tail(0, h * 0.85, h + 106, 30);
  }
}

/** A band round the y axis at (x, y, z): `r` its inner radius, `t` thick, `w` half its width. Its inside is never seen. */
function band(s: Shapes, x: number, y: number, z: number, r: number, t: number, w: number, n: number, metal: P) {
  const at = (k: number, rr: number, up: number): P => [x + Math.sin((2 * Math.PI * k) / n) * rr, y + up, z + Math.cos((2 * Math.PI * k) / n) * rr];
  for (let k = 0; k < n; k++) {
    const c = [at(k, r, -w), at(k, r + t, -w), at(k, r + t, w), at(k, r, w)], d = [at(k + 1, r, -w), at(k + 1, r + t, -w), at(k + 1, r + t, w), at(k + 1, r, w)];
    for (let j = 0; j < 3; j++) s.quad(c[j], d[j], d[j + 1], c[j + 1], metal);
  }
}

/** The ring itself, its stone on +z. */
function ring(s: Shapes, x: number, y: number, z: number, r: number, w: number, n: number, gem: P, lit: P, metal: P) {
  band(s, x, y, z, r, 4, w, n, metal);
  stone(s, [x, y, z + r + 2], [0, 0, 1], 6, 11, 13, 11, gem, lit);
}

/** The mesh for a trinket, hung from its own origin; null when the item has no look. `plate`: worn over a breastplate. */
export function trinketMesh(id: string, bare = false, plate = false): THREE.Mesh | null {
  return PLACES[id] ? facets(shape(id, bare, plate), "worn:" + id, 0) : null;
}

type Body = { bones: Record<string, THREE.Object3D>; mesh: THREE.Object3D };
type Skin = { holder(bone: string): THREE.Object3D | null } | null;

/** How far out to the right of the hero's middle the ring's favour is tied, at the least: any nearer and the body hides it. */
const ASIDE = 0.24;
/** The corners of the favour's ribbon that stay on the cuff: the inner end of both its faces. */
const tied = (x: number, i: number) => i < 12 && x > -0.07;
const PIVOT = new THREE.Vector3(...CUFF).divideScalar(1000);

/** The bag, the map and the rest stand over the world: an effect waits until it can be seen. */
const covered = () => typeof document !== "undefined" && !!document.querySelector('[role="dialog"][aria-modal="true"]');
/** The stone's colour as light and not as enamel: warm on the lit side, a little violet in the shade. */
const glow = ([gem, lit]: readonly P[]): [P, P] => { const to = (c: P, d: P, k: number) => c.map((v, i) => v + (d[i] - v) * k) as unknown as P; return [to(gem, [96, 70, 130], 0.25), to(lit, [255, 226, 176], 0.35)]; };
const NOTE: [P, P] = [[206, 150, 66], [255, 224, 150]];

/** Keeps the worn trinket on whichever body is on screen. `update` runs once a frame, after the body is posed. */
export class TrinketWear {
  private id = "";
  private plate = false;
  private mesh: THREE.Mesh | null = null;
  private inHand: THREE.Mesh | null = null;
  private bared: THREE.Object3D | null = null;
  private was = new THREE.Vector3();
  private pace = new THREE.Vector3();
  private swing = { x: 0, z: 0, vx: 0, vz: 0 };
  private now = new THREE.Vector3();
  private rest: { at: Float32Array; face: Float32Array } | null = null; // the ring's favour as it was made
  private turn = new THREE.Quaternion();
  private upright = new THREE.Quaternion();
  private ward = new TrinketWard();
  private known: string | null = null; // what was worn when last looked, null until the bag has come from the save
  private due: WornNews | null = null;
  private hp = 0;
  private spare = 0; // health kept off, short of a whole point: it counts towards the next blow

  /** What it does for the hero: said, and shown about them, as it goes on or comes off and when it softens a blow. */
  private effect(items: readonly Worn[], id: string, hero: THREE.Object3D | null, dt: number) {
    if (this.known === null) {
      // worn already as the save opens: nothing has happened to tell of, but the mark goes up
      if (items.length) { this.known = id; tellWorn({ id, news: null }); }
    } else if (id !== this.known) {
      this.due = id ? { kind: "on", id, kept: 0 } : { kind: "off", id: this.known, kept: 0 };
      this.known = id;
      this.spare = 0;
      tellWorn({ id, news: null });
    }
    const lost = this.hp - heroGuard.hp;
    this.hp = heroGuard.hp;
    if (id && lost > 0 && this.hp > 0 && !this.due) {
      this.spare += keptOff(lost, items, id);
      const kept = Math.floor(this.spare + 1e-6);
      this.spare -= kept;
      if (kept > 0) this.due = { kind: "kept", id, kept };
    }
    if (this.due && hero && !covered()) {
      const [gem, lit] = GEMS[this.due.id] ? glow(GEMS[this.due.id]) : NOTE;
      this.ward.show(this.due.kind, gem, lit, !GEMS[this.due.id]);
      tellWorn({ news: this.due });
      this.due = null;
    }
    this.ward.step(hero, dt);
  }

  /** `hand`: the right hand drawn in first person, when there is one. */
  update(items: readonly Worn[], body: Body | null, skin: Skin, dt: number, hand: THREE.Object3D | null = null) {
    const id = items.find((i) => i.equipped && PLACES[i.def])?.def ?? "";
    const place = PLACES[id];
    this.effect(items, id, body?.mesh.parent ?? null, dt);
    const wears = place ? armourLook(items.filter((i) => i.equipped && PLAY_ITEMS[i.def]).map((i) => PLAY_ITEMS[i.def])) : {};
    // over a breastplate the collar lies on it, not under it; a leather jerkin stands out from the body just as far as steel
    const plate = place?.bone === "chest" && !!wears.chest;
    if (id !== this.id || plate !== this.plate) this.take(id, plate);
    // the empty draw comes back the moment nothing is worn, or the painted body is not there to cover for it
    const bare = place && skin ? body?.mesh ?? null : null;
    if (bare !== this.bared) {
      this.bared?.layers.enable(0);
      bare?.layers.disable(0);
      this.bared = bare;
    }
    if (!place || !this.mesh || !body) return;
    const host = skin?.holder(place.bone) ?? body.bones[place.bone];
    if (host && this.mesh.parent !== host) {
      host.add(this.mesh);
      this.settle();
    }
    if (place.swings) {
      // leg armour of any kind takes the cloak off the hip, which leaves the belt 5 cm further in
      const [x, y, z] = place.at, k = wears.legs ? 0.84 : 1;
      this.mesh.position.set(x * k, y, z * k);
      this.sway(dt);
    }
    if (this.rest) this.hang(body.mesh);
    if (place.bone === "chest") {
      this.mesh.scale.set(plate ? 1.04 : 1, 1, plate ? 1.3 : 1);
      this.mesh.position.y = plate ? 0.01 : 0;
      // it lies loose: the shoulders turn into a blow under it, where turning with them would lay its silk across the quiver
      const x = this.now.set(1, 0, 0).applyQuaternion(this.mesh.parent!.getWorldQuaternion(this.turn).premultiply(body.mesh.getWorldQuaternion(this.upright).invert()));
      this.mesh.rotation.y = Math.atan2(x.z, x.x);
    }
    // a person's own hand brings a place for it (engine/people-hands.ts); the sculpted one is measured here
    const thumb = hand?.userData.ring ?? hand, ring = this.inHand;
    if (ring && thumb && ring.parent !== thumb) {
      thumb.add(ring);
      if (thumb === hand) this.sculpted(ring);
      else { ring.position.set(0, 0, 0); ring.quaternion.identity(); ring.scale.setScalar(1); }
    }
  }

  /** An archer's thumb ring: round the thumb where it closes over the haft, the stone up towards the eye. */
  private sculpted(ring: THREE.Mesh) {
    const thumb = new THREE.Vector3(-0.021, 0.01, -0.017).normalize();
    const up = new THREE.Vector3(0, 1, 0.35).projectOnPlane(thumb).normalize();
    ring.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(thumb.clone().cross(up), thumb, up));
    ring.position.set(-0.0245, 0.036, 0.0305);
    ring.scale.setScalar(1.45);
  }

  private take(id: string, plate: boolean) {
    for (const m of [this.mesh, this.inHand]) { m?.removeFromParent(); m?.geometry.dispose(); }
    this.id = id;
    this.plate = plate;
    this.mesh = id ? trinketMesh(id, false, plate) : null;
    this.inHand = null;
    if (!this.mesh) return;
    this.mesh.position.set(...PLACES[id].at);
    this.rest = null;
    if (id.endsWith("_ring")) {
      const geo = this.mesh.geometry, from = -favour(id).length / 2; // six numbers a corner there, three here
      this.rest = { at: (geo.getAttribute("position").array as Float32Array).slice(from), face: (geo.getAttribute("normal").array as Float32Array).slice(from) };
      geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0.8); // wherever the favour hangs
      this.inHand = trinketMesh(id, true)!;
    }
  }

  /**
   * The favour is tied on, not nailed: however the sword arm is held, it falls straight down and its jewel faces back. When a
   * blow takes the wrist in front of the body it trails behind on its ribbon, along the arm, and so is never out of sight.
   */
  private hang(hero: THREE.Object3D) {
    const { at, face } = this.rest!, geo = this.mesh!.geometry, v = this.now;
    const q = this.mesh!.getWorldQuaternion(this.turn).invert().multiply(hero.getWorldQuaternion(this.upright));
    const cuff = hero.worldToLocal(this.mesh!.localToWorld(v.copy(PIVOT))), pull = Math.max(0, cuff.x + ASIDE);
    const p = geo.getAttribute("position"), n = geo.getAttribute("normal"), from = p.count - at.length / 3;
    for (let i = 0; i * 3 < at.length; i++) {
      v.fromArray(at, i * 3).sub(PIVOT);
      if (!tied(at[i * 3], i)) { v.x -= pull * (1 + Math.max(0, -v.y)); v.z -= pull * 0.5; }
      v.applyQuaternion(q).add(PIVOT);
      p.setXYZ(from + i, v.x, v.y, v.z);
      v.fromArray(face, i * 3).applyQuaternion(q);
      n.setXYZ(from + i, v.x, v.y, v.z);
    }
    p.needsUpdate = n.needsUpdate = true;
  }

  private settle() {
    this.mesh!.getWorldPosition(this.was);
    this.pace.set(0, 0, 0);
    this.swing = { x: 0, z: 0, vx: 0, vz: 0 };
  }

  /** A bell on a strap: it trails when the hero sets off, swings on when they stop, and never swings into the leg. */
  private sway(dt: number) {
    if (!(dt > 0)) return;
    const m = this.mesh!, s = this.swing;
    m.getWorldPosition(this.now);
    if (this.now.distanceTo(this.was) > 2) return this.settle(); // stepped through a door
    const v = this.now.clone().sub(this.was).divideScalar(dt);
    const push = v.clone().sub(this.pace).applyQuaternion(m.parent!.getWorldQuaternion(this.turn).invert());
    this.pace.copy(v);
    this.was.copy(this.now);
    const t = Math.min(dt, 0.05);
    s.vz += THREE.MathUtils.clamp(-push.x, -1.5, 1.5) * 1.6;
    s.vx += THREE.MathUtils.clamp(push.z, -1.5, 1.5) * 1.6;
    s.vx = (s.vx - 70 * s.x * t) / (1 + 3.5 * t);
    s.vz = (s.vz - 70 * s.z * t) / (1 + 3.5 * t);
    s.x = THREE.MathUtils.clamp(s.x + s.vx * t, -0.7, 0.7);
    s.z = THREE.MathUtils.clamp(s.z + s.vz * t, -0.6, 0);
    m.rotation.set(s.x, 0, s.z);
  }
}
