import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { PLAY_ITEMS } from "../data/items.ts";
import { smacko } from "./smacko.ts";
import { weaponModel } from "./weapons.ts";
import { TrinketWear, WORN_TRINKETS, trinketMesh } from "./worn-trinket.ts";

const tris = (m: THREE.Mesh) => m.geometry.getAttribute("position").count / 3;
const wear = (def: string) => [{ def, equipped: true }];
function body() {
  const group = new THREE.Group(), mesh = new THREE.Mesh();
  const bones = Object.fromEntries(["hips", "chest", "handR"].map((n) => { const b = new THREE.Bone(); mesh.add(b); return [n, b]; }));
  group.add(mesh);
  return { group, mesh, bones };
}
/** What RealSkin does: whatever hangs on a bone moves into an anchor on it. */
function skin(b: ReturnType<typeof body>) {
  const anchors = new Map(Object.entries(b.bones).map(([n, bone]) => { const a = new THREE.Group(); a.add(...bone.children); bone.add(a); return [n, a]; }));
  return { holder: (n: string) => anchors.get(n) ?? null };
}

test("every trinket in the game shows on the hero, and nothing else does", () => {
  const all = Object.values(PLAY_ITEMS).filter((d) => d.slot === "trinket").map((d) => d.id).sort();
  assert.deepEqual([...WORN_TRINKETS].sort(), all);
  for (const id of all) assert.ok(tris(trinketMesh(id)!) <= 140, `${id}: ${tris(trinketMesh(id)!)} triangles`);
  assert.equal(trinketMesh("wpn_iron_sword"), null);
});

test("it is worn only while equipped, one at a time, and leaves nothing behind", () => {
  const w = new TrinketWear(), b = body(), s = skin(b);
  const worn = () => { const out: string[] = []; b.group.traverse((o) => { if (o.name.startsWith("worn:")) out.push(o.name.slice(5)); }); return out; };
  w.update([{ def: "trk_hound_bell", equipped: false }], b, s, 0.016);
  assert.deepEqual(worn(), []);
  w.update(wear("trk_hound_bell"), b, s, 0.016);
  assert.deepEqual(worn(), ["trk_hound_bell"]);
  w.update(wear("trk_home_ruby_amulet"), b, s, 0.016);
  assert.deepEqual(worn(), ["trk_home_ruby_amulet"]);
  w.update([], b, s, 0.016);
  assert.deepEqual(worn(), []);
});

test("an amulet is seen from behind as well as before, and lies over a breastplate", () => {
  const b = new THREE.Box3().setFromObject(trinketMesh("trk_home_ruby_amulet")!);
  assert.ok(b.min.z < -0.19 && b.max.z > 0.17, `${b.min.z} to ${b.max.z}`);
  const w = new TrinketWear(), who = body(), s = skin(who);
  const depth = (...defs: string[]) => { w.update(["trk_home_ruby_amulet", ...defs].map((def) => ({ def, equipped: true })), who, s, 0.016); return who.group.getObjectByName("worn:trk_home_ruby_amulet")!.scale.z; };
  assert.equal(depth(), 1);
  // every chest piece is built on the same torso, 25 cm deep at the back: leather swallows a collar laid flat as surely as steel
  for (const chest of ["arm_leather_chest", "arm_iron_chest", "arm_steel_chest", "arm_hound_chest", "arm_bk_chest", "arm_gi_chest"]) assert.ok(depth(chest) > 1.2, chest);
  assert.equal(depth("arm_leather_head"), 1);
});

test("the ring's jewel and silk stand off the outer side of the wrist and face the player behind", () => {
  const g = trinketMesh("trk_home_amethyst_ring")!.geometry, p = g.getAttribute("position"), n = g.getAttribute("normal"), c = g.getAttribute("color");
  let seen = 0;
  for (let i = 0; i < p.count; i += 3) {
    const at = (k: number) => new THREE.Vector3().fromBufferAttribute(p, i + k), a = at(0), b = at(1), d = at(2);
    const violet = c.getZ(i) > c.getY(i) * 1.3 && c.getZ(i) > c.getX(i), clear = Math.max(a.x, b.x, d.x) < -0.05;
    // the part of it turned to a camera behind the hero, in square centimetres
    if (violet && clear) seen += Math.max(0, -n.getZ(i)) * b.clone().sub(a).cross(d.clone().sub(a)).length() * 5000;
  }
  assert.ok(seen > 110, `${seen.toFixed(0)} cm2 of violet faces back`);
  assert.ok(new THREE.Box3().setFromObject(trinketMesh("trk_home_amethyst_ring", true)!).max.x < 0.03, "the ring on the first-person hand stays a ring");
});

/** Square centimetres of the trinket turned to a camera behind the hero, counting the faces `want` picks by colour and middle. */
function facingBack(id: string, want: (r: number, g: number, b: number, mid: THREE.Vector3) => boolean) {
  const geo = trinketMesh(id)!.geometry, p = geo.getAttribute("position"), n = geo.getAttribute("normal"), c = geo.getAttribute("color");
  let seen = 0;
  for (let i = 0; i < p.count; i += 3) {
    const [a, b, d] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(p, i + k));
    if (want(c.getX(i), c.getY(i), c.getZ(i), a.clone().add(b).add(d).divideScalar(3))) seen += Math.max(0, -n.getZ(i)) * b.sub(a).cross(d.sub(a)).length() * 5000;
  }
  return seen;
}

test("an amulet's jewel and silk hang behind the open left shoulder, clear of the quiver", () => {
  const jewel = { trk_home_ruby_amulet: (r: number, g: number, b: number) => r > g * 2 && r > b * 1.5, trk_home_sapphire_amulet: (r: number, g: number, b: number) => b > r * 1.5 && b > g };
  for (const [id, own] of Object.entries(jewel)) {
    const seen = facingBack(id, (r, g, b, mid) => own(r, g, b) && mid.x > 0.02 && mid.z < 0);
    assert.ok(seen > 90, `${id}: ${seen.toFixed(0)} cm2 of its colour faces back on the left`);
  }
});

test("the silver amulet and the gold one are told apart by outline, not only by colour", () => {
  // the links on the far shoulder, and how wide the silk ends, both as a player behind sees them
  const outline = (id: string) => {
    const p = trinketMesh(id)!.geometry.getAttribute("position"), v = new THREE.Vector3(), low = new THREE.Box3().setFromBufferAttribute(p as THREE.BufferAttribute).min.y;
    const foot = new THREE.Box3(), link = new THREE.Box3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      if (v.y < low + 0.03) foot.expandByPoint(v);
      if (v.x < -0.15) link.expandByPoint(v);
    }
    return { foot: foot.max.x - foot.min.x, link: link.getSize(new THREE.Vector3()).x };
  };
  const silver = outline("trk_home_sapphire_amulet"), gold = outline("trk_home_ruby_amulet");
  assert.ok(gold.foot > silver.foot * 2.5, `silk: gold ${gold.foot.toFixed(3)} m, silver ${silver.foot.toFixed(3)} m`);
  assert.ok(gold.link > silver.link * 1.2, `links: gold ${gold.link.toFixed(3)} m, silver ${silver.link.toFixed(3)} m`);
});

test("the hound bell is big enough to know from behind", () => {
  const seen = facingBack("trk_hound_bell", (r, g, b) => r > b * 1.5 && g > b);
  assert.ok(seen > 150, `${seen.toFixed(0)} cm2 of brass faces back`);
});

test("the ring's silk falls straight down and its jewel faces back however the sword arm is held", () => {
  const w = new TrinketWear(), b = body(), s = skin(b), group = b.group;
  group.rotation.y = 0.8;
  for (const [x, y, z] of [[0, 0, 0], [-Math.PI / 2, 0, 0], [-2.6, 0.5, -0.4], [-1.2, -0.9, 0.6]]) {
    b.bones.handR.rotation.set(x, y, z);
    w.update(wear("trk_home_amethyst_ring"), b, s, 0.016);
    group.updateMatrixWorld(true);
    let mesh!: THREE.Mesh; group.traverse((o) => { if (o.name.startsWith("worn:")) mesh = o as THREE.Mesh; });
    const p = mesh.geometry.getAttribute("position"), n = mesh.geometry.getAttribute("normal"), cuff = mesh.localToWorld(new THREE.Vector3(0, 0.062, 0));
    const back = new THREE.Vector3(0, 0, -1).applyQuaternion(group.quaternion), low = new THREE.Vector3(0, 9, 0), v = new THREE.Vector3();
    for (let i = p.count - 36; i < p.count; i++) { mesh.localToWorld(v.fromBufferAttribute(p, i)).sub(cuff); if (v.y < low.y) low.copy(v); }
    assert.ok(low.y < -0.19, `silk ends ${low.y.toFixed(2)} m from the cuff`);
    let faces = 0; // the jewel's table: the corners just before the silk, facing the player
    for (let i = p.count - 96; i < p.count - 36; i++) faces = Math.max(faces, v.fromBufferAttribute(n, i).transformDirection(mesh.matrixWorld).dot(back));
    assert.ok(faces > 0.9, `jewel faces back ${faces.toFixed(2)}`);
  }
});

/** The worn mesh's corners from `from` on, in the hero's own frame. */
function corners(b: ReturnType<typeof body>, from: (count: number) => number, to = (count: number) => count) {
  b.group.updateMatrixWorld(true);
  let mesh!: THREE.Mesh; b.group.traverse((o) => { if (o.name.startsWith("worn:")) mesh = o as THREE.Mesh; });
  const p = mesh.geometry.getAttribute("position"), out: THREE.Vector3[] = [];
  for (let i = from(p.count); i < to(p.count); i++) out.push(b.mesh.worldToLocal(mesh.localToWorld(new THREE.Vector3().fromBufferAttribute(p, i))));
  return out;
}

test("the ring's jewel stays out at the hero's side all through a blow, tied to the wrist, and comes back to it", () => {
  const w = new TrinketWear(), b = body(), s = skin(b);
  b.group.position.set(40, 2, -7); b.group.rotation.y = 2.1;
  // where the hand goes in the three light blows, as measured in the game
  for (const [x, y, z] of [[-0.22, 1.08, 0.23], [-0.44, 1.35, 0.22], [-0.225, 1.34, 0.4], [0.03, 1.21, 0.36], [0.092, 1.17, 0.29], [-0.09, 1.12, 0.3], [-0.15, 1.39, 0.42], [-0.51, 1.18, -0.04], [-0.24, 1.74, 0.11]]) {
    b.bones.handR.position.set(x, y, z);
    b.bones.handR.rotation.set(-1.2, x * 3, 0.6);
    w.update(wear("trk_home_amethyst_ring"), b, s, 0.016);
    const jewel = new THREE.Box3().setFromPoints(corners(b, (n) => n - 96, (n) => n - 36)), mid = jewel.getCenter(new THREE.Vector3());
    assert.ok(mid.x < -0.33, `wrist at ${x}: jewel at ${mid.x.toFixed(2)}`);
    // the ribbon: one end on the cuff, the other at the jewel
    const cuff = b.mesh.worldToLocal(b.bones.handR.localToWorld(new THREE.Vector3(0, 0.062, 0)));
    const tie = corners(b, (n) => n - 144, (n) => n - 132);
    assert.ok(Math.min(...tie.map((v) => v.distanceTo(cuff))) < 0.06, "tied to the cuff");
    assert.ok(Math.min(...tie.map((v) => v.distanceTo(mid))) < 0.09, "and to the jewel");
  }
});

test("an amulet's jewel shows above a mace slung on the back, and still faces the player when a heavy blow bends the hero forward", () => {
  // the mesh is twelve links of four triangles, the two jewels, then the silk: one strap of twelve triangles, or two
  for (const [id, silk, lowest] of [["trk_home_ruby_amulet", 72, -0.02], ["trk_home_sapphire_amulet", 36, -0.06]] as const) {
    const geo = trinketMesh(id)!.geometry, p = geo.getAttribute("position"), n = geo.getAttribute("normal"), bent = new THREE.Matrix4().makeRotationX(0.7);
    let low = 9, seen = 0;
    for (let i = 144; i < p.count - silk; i += 3) {
      const [a, b, d] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(p, i + k));
      if (a.z > 0) continue; // the jewel in front
      low = Math.min(low, a.y, b.y, d.y);
      seen += Math.max(0, -new THREE.Vector3().fromBufferAttribute(n, i).transformDirection(bent).z) * b.sub(a).cross(d.sub(a)).length() * 5000;
    }
    assert.ok(low > lowest, `${id}: the jewel reaches down to ${low.toFixed(3)} m`);
    assert.ok(seen > 120, `${id}: ${seen.toFixed(0)} cm2 of jewel faces back when bent forward`);
  }
});

test("over a breastplate the chain follows the steel in to the neck, and goes back when the plate comes off", () => {
  for (const id of ["trk_home_sapphire_amulet", "trk_home_ruby_amulet"]) {
    const w = new TrinketWear(), b = body(), s = skin(b);
    // how far behind the spine the chain hangs, and the jewel (the links are the first twelve times four triangles)
    const behind = (...defs: string[]) => {
      w.update([id, ...defs].map((def) => ({ def, equipped: true })), b, s, 0.016);
      let worn = 0; b.group.traverse((o) => { if (o.name.startsWith("worn:")) worn++; });
      assert.equal(worn, 1);
      const all = corners(b, () => 0), links = all.slice(0, 144).filter((v) => Math.abs(v.x) < 0.03 && v.z < 0);
      return { chain: -Math.min(...links.map((v) => v.z)), jewel: -Math.min(...all.slice(144).map((v) => v.z)) };
    };
    const cloak = behind(), steel = behind("arm_steel_chest"), again = behind();
    // the back of the plate is 13 cm from the spine at the neck and 25 cm below the shoulders
    assert.ok(steel.chain > 0.14 && steel.chain < 0.2, `${id}: chain ${steel.chain.toFixed(3)} m behind the spine`);
    assert.ok(steel.jewel > 0.25, `${id}: jewel ${steel.jewel.toFixed(3)} m`);
    // the chain and the jewel behind are one piece, or a hero running past is seen with the jewel floating at the shoulder
    behind("arm_steel_chest");
    const all = corners(b, () => 0);
    const chain = all.slice(0, 144), rest = all.slice(144).filter((v) => v.z < 0), silk = id === "trk_home_ruby_amulet" ? 72 : 36, pad = rest.slice(-silk - 18, -silk), jewel = rest.slice(0, -silk - 18);
    const near = (to: THREE.Vector3[]) => Math.min(...pad.flatMap((p) => to.map((q) => p.distanceTo(q))));
    assert.ok(near(chain) < 0.04 && near(jewel) < 0.04, `${id}: pad ${near(chain).toFixed(3)} m from the chain, ${near(jewel).toFixed(3)} m from the jewel`);
    const middle = pad.reduce((t, v) => t.add(v), new THREE.Vector3()).divideScalar(pad.length);
    for (let i = 0; i < pad.length; i += 3) {
      const [p, q, r] = pad.slice(i, i + 3), face = q.clone().sub(p).cross(r.clone().sub(p));
      assert.ok(face.dot(p.clone().sub(middle)) > 0, `${id}: side ${i / 3} of the pad faces out`);
    }
    assert.ok(all.length / 3 <= 140, `${id}: ${all.length / 3} triangles over a plate`);
    assert.deepEqual(again, cloak);
  }
});

test("an amulet's silk keeps off the quiver when the shoulders turn into a blow", () => {
  for (const id of ["trk_home_sapphire_amulet", "trk_home_ruby_amulet"]) {
    const w = new TrinketWear(), b = body(), s = skin(b);
    b.group.rotation.y = -0.7;
    for (const turn of [0, 0.32, -0.32]) {
      b.bones.chest.rotation.y = turn;
      w.update(wear(id), b, s, 0.016);
      const all = corners(b, () => 0), low = Math.min(...all.map((v) => v.y)), foot = all.filter((v) => v.y < low + 0.03);
      const mid = foot.reduce((t, v) => t + v.x, 0) / foot.length;
      assert.ok(mid > 0.11, `${id}, shoulders turned ${turn}: silk ends ${mid.toFixed(3)} m left of the spine`);
    }
  }
});

test("it follows the hero onto a rebuilt body (a change of armour) and onto the skin when that loads", () => {
  const w = new TrinketWear(), a = body(), b = body();
  w.update(wear("trk_hound_bell"), a, null, 0.016);
  assert.ok(a.group.getObjectByName("worn:trk_hound_bell"));
  const s = skin(a);
  w.update(wear("trk_hound_bell"), a, s, 0.016);
  assert.equal(a.group.getObjectByName("worn:trk_hound_bell")!.parent, s.holder("hips"));
  w.update(wear("trk_hound_bell"), b, null, 0.016);
  assert.ok(b.group.getObjectByName("worn:trk_hound_bell"));
  assert.ok(!a.group.getObjectByName("worn:trk_hound_bell"));
});

test("it pays for its own draw: the empty body is skipped while a trinket is worn over the skin, and only then", () => {
  const w = new TrinketWear(), b = body(), eye = new THREE.Layers();
  w.update(wear("trk_hound_bell"), b, null, 0.016);
  assert.ok(b.mesh.layers.test(eye), "without the painted skin the body itself is what you see");
  const s = skin(b);
  w.update(wear("trk_hound_bell"), b, s, 0.016);
  assert.ok(!b.mesh.layers.test(eye));
  assert.ok(b.group.getObjectByName("worn:trk_hound_bell")!.layers.test(eye));
  w.update([], b, s, 0.016);
  assert.ok(b.mesh.layers.test(eye));
});

test("the bell swings when the hero sets off, never into the leg, and comes to rest", () => {
  const w = new TrinketWear(), b = body(), s = skin(b);
  const bell = () => b.group.getObjectByName("worn:trk_hound_bell")!.rotation;
  // on the right hip, so swinging out is towards the right: a spare weapon on the back slants down across the left one
  const onTheRight = () => b.group.getObjectByName("worn:trk_hound_bell")!.position.x < -0.2;
  const run = (n: number, vx: number, vz: number) => {
    let most = 0;
    for (let i = 0; i < n; i++) {
      b.group.position.x += vx / 60; b.group.position.z += vz / 60;
      b.group.updateMatrixWorld(true);
      w.update(wear("trk_hound_bell"), b, s, 1 / 60);
      assert.ok(bell().z <= 0 && bell().z >= -0.6 && onTheRight() && Math.abs(bell().x) <= 0.7);
      most = Math.max(most, Math.abs(bell().x), -bell().z);
    }
    return most;
  };
  assert.ok(run(5, 0, 0) < 0.01);
  assert.ok(run(20, 0, 5) > 0.1, "it moves");
  run(30, 4, -4);
  run(400, 0, 0);
  assert.ok(Math.abs(bell().x) < 0.03 && bell().z > -0.03, "it settles");
  b.group.position.x += 300;
  assert.ok(run(3, 0, 0) < 0.03, "a doorway does not fling it");
});

test("the bell keeps to the belt when leg armour takes the cloak off the hip, and goes back out over the cloak", () => {
  const w = new TrinketWear(), b = body(), s = skin(b);
  const out = (...defs: string[]) => {
    w.update(["trk_hound_bell", ...defs].map((def) => ({ def, equipped: true })), b, s, 0.016);
    const at = b.group.getObjectByName("worn:trk_hound_bell")!.position;
    return Math.hypot(at.x, at.z);
  };
  // the hip is 24 cm out under the cloak and 19 in leg armour; the collar's leather is 2 to 3 thick, and it must swing free
  const cloak = out();
  assert.ok(cloak > 0.29 && cloak < 0.33, String(cloak));
  for (const legs of ["arm_leather_legs", "arm_iron_legs", "arm_steel_legs", "arm_hound_legs", "arm_bk_legs", "arm_gi_legs"]) {
    const near = out(legs);
    assert.ok(near > 0.24 && near < 0.28, `${legs}: ${near}`);
  }
  assert.equal(out("arm_steel_chest"), cloak);
  assert.equal(out(), cloak);
});

test("a ring also sits on the hand seen in first person", () => {
  const w = new TrinketWear(), b = body(), hand = new THREE.Group();
  w.update(wear("trk_home_amethyst_ring"), b, skin(b), 0.016, hand);
  assert.equal(hand.children.length, 1);
  // the chosen person's own hand has arrived, and says where its thumb is
  const thumb = new THREE.Group();
  hand.add(hand.userData.ring = thumb);
  w.update(wear("trk_home_amethyst_ring"), b, skin(b), 0.016, hand);
  assert.deepEqual([hand.children.length, thumb.children.length], [1, 1]);
  assert.equal(thumb.children[0].position.length(), 0);
  hand.remove(thumb);
  delete hand.userData.ring;
  w.update(wear("trk_hound_bell"), b, skin(b), 0.016, hand);
  assert.deepEqual([hand.children.length, thumb.children.length], [0, 0]);
});

test("on the Low tier Smacko costs no more than the plain shape it replaces (140 triangles, one draw) and reaches as far", () => {
  const g = smacko(false), b = new THREE.Box3().setFromObject(g);
  assert.equal(g.children.length, 1);
  assert.ok(tris(g.children[0] as THREE.Mesh) <= 140, String(tris(g.children[0] as THREE.Mesh)));
  assert.ok(Math.abs(b.max.y - 0.86) < 0.05 && b.min.y > -0.15, "reach");
  assert.ok(weaponModel("wpn_smacko").children.length > 0);
});
