import * as THREE from "three";
import { tag } from "../engine/tag";
import { BOARD_LINES, CATCH, FORK, GREEN_LINE, HILL_LINE, RISE, bramRoad, calmEnough, greenAt, litAt, watching } from "../systems/bramRoad";
import { WORDS, overLeg, type Board } from "../systems/onward";
import type { Colliders } from "./collide";
import { BeltOak } from "./belt-oak";
import { BeltStone, stood } from "./belt-stone";
import { GroveKept } from "./grove-kept";
import { LANTERN, LanternRow, partsOf } from "./lantern-row";
import { MINE_HEAD, pickBoards } from "./mine-head";
import { ToyPines } from "./toy-pines";

/**
 * The lantern road from Cookie's castle to Bram's stones (systems/bramRoad.ts says where and when), and the way on from there to
 * the Kingsroad's end (systems/onward.ts). Seven draws at most, all instanced, the same on every tier: no light, no shadow
 * caster, no texture. None are made from beyond the wood, and a board only from near it.
 */
const SIGHT = 85;
/** the green of the paw, once its lantern has turned */
const PAW = new THREE.Color(0.62, 1.08, 0.66);
const WHITE = new THREE.Color(1, 1, 1);
/** the board hangs lower and larger than it was made, to be read from up the road */
const PLANK = { size: 1.45, drop: 0.86 };
/** no more posts than this are drawn at once: every one on the castle hill */
const MOST = 11;

export type BramRoad = {
  board: { x: number; z: number };
  lines: Record<"dark" | "stands" | "fallen", string>;
  /** the pick boards of the way on, once they hang there */
  picks: { x: number; z: number; line: string }[];
  /** the stone in his grove that tells of him, once the place is kept */
  grove: GroveKept;
  /** the oak on the way there, with his belt round it */
  oak: BeltOak;
  /** `lit`: Cookie is down in this world; `green`: so is Bram; `here`: the player is out in it; `free`: and nothing covers the view; `owed`: his prize may be on its way */
  update: (dt: number, now: { /** the player is in a world, and its flags are known */ inside: boolean; lit: boolean; green: boolean; here: boolean; free: boolean; owed: boolean; /** the mine it leads to can be gone down in this world */ on: boolean; /** he has been called back, and is up */ fight: boolean; still: boolean; x: number; z: number; eye: THREE.Vector3 }) => void;
  /** how many burn, for the checks */
  state: () => { posts: { x: number; z: number }[]; lit: number; green: number; shown: boolean; grove: ReturnType<GroveKept["state"]>; oak: ReturnType<BeltOak["state"]>; pines: ReturnType<ToyPines["state"]>; stone: ReturnType<BeltStone["state"]>; onward: { posts: number; lit: number } };
};

export function buildBramRoad(parent: THREE.Object3D, flat: THREE.Material, groundAt: (x: number, z: number) => number, col: Colliders, clear: (x: number, z: number) => boolean, spark: (x: number, y: number, z: number) => void, say: (words: string) => void, led: () => void, thud: (x: number, y: number, z: number, i: number) => void): BramRoad {
  const open = (x: number, z: number) => clear(x, z) && !col.hit(x, z, 0.5);
  const { posts, board } = bramRoad(open), leg = overLeg(open), every = [...posts, ...leg.posts];
  const root = tag(new THREE.Group(), "prop", "over");
  root.name = "bram-road";
  root.visible = false;
  parent.add(root);
  for (const p of every) col.circle(p.x, p.z, 0.24);
  const at = every.map((p) => new THREE.Matrix4().makeRotationY(p.yaw).setPosition(p.x, groundAt(p.x, p.z) - 0.1, p.z));
  let paw: THREE.InstancedMesh | null = null, plank: THREE.InstancedMesh | null = null;
  const lantern = partsOf(LANTERN);
  const row = new LanternRow(root, flat, at, "bram-road", MOST, lantern, () => tag(root, "prop", "over")), pane = row.pane;
  const hang = (geo: THREE.BufferGeometry, mat: THREE.Material, m: THREE.Matrix4, name: string) => {
    const mesh = new THREE.InstancedMesh(geo, mat, 1);
    mesh.name = name;
    mesh.setMatrixAt(0, m);
    mesh.computeBoundingSphere();
    root.add(mesh);
    return mesh;
  };
  void lantern.then((parts) => {
    // the plank points up the grove road whichever way its post is turned
    const p = posts[board], here = new THREE.Matrix4().makeRotationY(-0.12).scale(new THREE.Vector3().setScalar(PLANK.size)).setPosition(p.x, groundAt(p.x, p.z) - PLANK.drop, p.z);
    paw = hang(parts.get("board-glow")!, new THREE.MeshBasicMaterial({ vertexColors: true }), here, "bram-road-paw");
    plank = hang(parts.get("board-frame")!, flat, here, "bram-road-board");
    plank.receiveShadow = true;
    tag(root, "prop", "over");
  }, () => {});
  /** the way on: its boards are fetched when there is first somewhere to go */
  let picks: ReturnType<typeof pickBoards> | null = null;
  const grove = new GroveKept(parent, flat, groundAt), oak = new BeltOak(parent, flat, groundAt, col, open, every, say, thud), pines = new ToyPines(parent, flat, groundAt, col, open, [...every, oak.at], say);
  const stone = (stood.stone = new BeltStone(parent, flat, groundAt, col, open, say, spark));
  /** seconds since the first caught; null while they are dark */
  let since: number | null = null, seen = false, drawn = NaN, out = 0;
  /** the same since the first turned green, at Bram's end; null while he stands */
  let turned: number | null = null, calm = 0;
  const all = posts.length * CATCH + RISE;
  const c = new THREE.Color(), n = posts.length;
  /** and since the first of the way on caught, where the grove road comes out; null until somebody is there to see */
  let on: number | null = null;
  const onAll = leg.posts.length * CATCH + RISE;
  const level = (i: number) => (i < n ? (since === null ? 0 : litAt(since, i)) : on === null ? 0 : litAt(on, i - n));
  const green = (i: number) => (i < n && turned !== null ? greenAt(turned, i, n) : 0);
  return {
    board: { x: posts[board].x, z: posts[board].z },
    lines: BOARD_LINES,
    grove,
    oak,
    picks: leg.boards.map((b: Board) => ({ x: leg.posts[b.post].x, z: leg.posts[b.post].z, line: b.line })),
    update(dt, now) {
      const first = !seen;
      // the title screen: whatever world comes next is looked at afresh
      if (!now.inside) {
        seen = false;
        since = turned = on = null;
        grove.leave();
        oak.leave();
        stone.leave();
      } else if (!seen) {
        // a world where Cookie fell some other day: they have been burning since
        seen = true;
        if (now.lit) since = all;
        if (now.green) turned = all;
        if (now.green && now.on) on = onAll;
      }
      const here = now.here && now.inside;
      root.visible = row.ready && now.here && every.some((p) => Math.hypot(p.x - now.x, p.z - now.z) < SIGHT);
      out = here ? out + dt : 0;
      if (!now.lit || !now.inside) since = null;
      else if (since === null) { if (row.ready && watching(now.x, now.z, out)) { since = now.still ? all : 0; say(HILL_LINE); } }
      else if (since < all && now.here) {
        const was = Math.floor(since / CATCH);
        since = Math.min(all, since + dt);
        const i = Math.floor(since / CATCH);
        if (i !== was && pane[i]) spark(pane[i].x, pane[i].y, pane[i].z);
      }
      // the green waits for the prize to come and be taken, though not for ever, and for the gold to have caught
      calm = now.green && here && now.free ? calm + dt : 0;
      if (!now.green || !now.inside) turned = null;
      else if (turned === null) { if (row.ready && calmEnough(calm, now.owed) && (since === null || since >= all)) { turned = now.still || since === null ? all : 0; if (since !== null) say(GREEN_LINE); } }
      else if (turned < all && now.here) {
        const was = Math.floor(turned / CATCH);
        turned = Math.min(all, turned + dt);
        const i = Math.floor(turned / CATCH), p = pane[posts.length - 1 - i];
        if (i !== was && p) spark(p.x, p.y, p.z);
      }
      if (now.inside) grove.update(dt, { ...now, first });
      oak.update(dt, { ...now, here, kept: grove.kept });
      pines.update(dt, { ...now, here, first, caught: since !== null && since >= all });
      stone.update(dt, { ...now, here, hum: pines.hum });
      // the way on waits for its walker to come back to the turning
      if (!now.on || !now.green || !now.inside) on = null;
      else if (on === null) {
        if (turned !== null && turned >= all && here && now.free && Math.hypot(FORK.x - now.x, FORK.z - now.z) < 22) { on = now.still ? onAll : 0; say(WORDS.led); led(); }
      } else if (on < onAll && now.here) {
        const was = Math.floor(on / CATCH);
        on = Math.min(onAll, on + dt);
        const i = Math.floor(on / CATCH), p = pane[n + i];
        if (i !== was && p && Math.hypot(p.x - now.x, p.z - now.z) < 40) spark(p.x, p.y, p.z);
      }
      if (now.on && now.green && root.visible) picks ??= pickBoards(root, flat, partsOf(MINE_HEAD), leg, groundAt, "over");
      picks?.show(now.x, now.z);
      if (!root.visible) return;
      row.update(now.x, now.z, now.eye, level, green);
      if (paw && plank) {
        paw.visible = plank.visible = Math.hypot(posts[board].x - now.x, posts[board].z - now.z) < 60;
        // lime wash: pale by any light, and warm once its own lantern burns
        const k = (since ?? -1) + (turned ?? -1) * 100;
        if (k !== drawn) {
          drawn = k;
          paw.setColorAt(0, c.lerpColors(WHITE, PAW, green(board)).multiplyScalar(0.42 + 0.4 * level(board)));
          paw.instanceColor!.needsUpdate = true;
        }
      }
    },
    state: () => ({ posts: posts.map(({ x, z }) => ({ x, z })), lit: since === null ? 0 : posts.filter((_, i) => litAt(since!, i) >= 1).length, green: turned === null ? 0 : posts.filter((_, i) => greenAt(turned!, i, posts.length) >= 1).length, shown: root.visible, grove: grove.state(), oak: oak.state(), pines: pines.state(), stone: stone.state(), onward: { posts: leg.posts.length, lit: on === null ? 0 : leg.posts.filter((_, i) => litAt(on!, i) >= 1).length } }),
  };
}
