import * as THREE from "three";
import type { ModelTemplate } from "../engine/models";
import { tag } from "../engine/tag";
import { COMPASS, GROVE_LAMPS, OATH_BUCKLE, OATH_HANDS, OATH_OAK, OATH_STONE, OATH_WORDS, type OathHand } from "../data/oath-hands";
import type { Colliders } from "../world/collide";
import { loadGobkit } from "./gobkit";

/**
 * The road from Cookie to Bram, in the world: a chalk hand on a Hearthfen door, the waystone by the Green Gate, three
 * stone hands to turn on the shrine path, the belt in the great oak, and lamps along the way once the Warden has fallen.
 * Everything it remembers is a world flag, so it is shared, saved and the same for whoever joins late.
 * Models: web/scripts/blender/build-oath-props.py. Each piece is drawn only from close by, and none of it during a fight
 * with Bram (his arena has no draw calls to spare on Low).
 */
const URLS = {
  hand: "/models/over_prop_oathhand_a.glb",
  belt: "/models/over_prop_oathbelt_a.glb",
  stone: "/models/over_prop_oathstone_a.glb",
  lamp: "/models/over_prop_oathlamp_a.glb",
} as const;

const EIGHTH = Math.PI / 4;
const TURN_SECONDS = 0.45;

export type OathDeps = {
  parent: THREE.Object3D;
  groundAt: (x: number, z: number) => number;
  col: Colliders;
  low: boolean;
  /** Hearthfen's first house: where its door is stood at, and the way the house faces */
  home: { x: number; y: number; z: number; yaw: number };
  flag: (f: string) => boolean;
  /** asks the realm for the flag; false when it refuses or can't be reached */
  setFlag: (f: string) => Promise<boolean>;
  /** false on a hosted realm that has no rows for this quest yet: the hands stay still there */
  open: () => boolean;
  say: (line: string) => void;
  talk: (name: string, role: string, lines: readonly string[], end?: () => void) => void;
  banner: (title: string, sub: string) => void;
  sound: (s: "turn" | "lock" | "stiff" | "found", at: { x: number; y: number; z: number }) => void;
  dust: (x: number, y: number, z: number) => void;
};

export type OathInteract = { x: number; z: number; r: number; label: () => string | null; act: () => void };

type HandState = OathHand & { eighth: number; yaw: number; busy: boolean; pivot: THREE.Group };

/** the loaded template is shared for the session: nothing of it is disposed with the world */
function share(t: ModelTemplate) {
  t.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry.userData.owner = "shared";
    (m.material as THREE.Material).userData.owner = "shared";
  });
}

function chalkHand(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  g.strokeStyle = g.fillStyle = "#f2ede0";
  g.lineCap = "round";
  g.beginPath();
  g.ellipse(64, 84, 24, 26, 0, 0, Math.PI * 2);
  g.fill();
  for (const [x0, y0, x1, y1, w] of [[46, 66, 34, 32, 12], [58, 60, 54, 18, 13], [71, 60, 74, 20, 13], [82, 68, 94, 36, 11], [44, 90, 20, 74, 13]]) {
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
  }
  // dry chalk on wood: the grain shows through
  g.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 420; i++) {
    const a = Math.sin(i * 12.9898) * 43758.5453, b = Math.sin(i * 78.233) * 12543.123;
    g.globalAlpha = 0.35 + (i % 5) * 0.1;
    g.fillRect((a - Math.floor(a)) * 128, (b - Math.floor(b)) * 128, 1 + (i % 4), 1 + (i % 2));
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** One plain mesh out of several standing still: the models are quantised, so each is read out in metres first. */
function bake(parts: { mesh: THREE.Mesh; at: THREE.Matrix4 }[]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [];
  const v = new THREE.Vector3(), c = new THREE.Color(), nm = new THREE.Matrix3();
  for (const { mesh, at } of parts) {
    const { position, normal, color } = mesh.geometry.attributes;
    const base = pos.length / 3;
    nm.getNormalMatrix(at);
    for (let i = 0; i < position.count; i++) {
      pos.push(...v.fromBufferAttribute(position, i).applyMatrix4(at).toArray());
      nor.push(...v.fromBufferAttribute(normal, i).applyMatrix3(nm).normalize().toArray());
      c.fromBufferAttribute(color as THREE.BufferAttribute, i);
      col.push(c.r, c.g, c.b);
    }
    const ix = mesh.geometry.index;
    for (let i = 0, n = ix ? ix.count : position.count; i < n; i++) idx.push(base + (ix ? ix.getX(i) : i));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

export function createOathgrove(d: OathDeps) {
  const root = new THREE.Group();
  root.name = "oathgrove";
  d.parent.add(root);
  /** a piece, where it stands, how far off it is drawn, and when it is there at all */
  const pieces: { o: THREE.Object3D; x: number; z: number; far: number; when: () => boolean }[] = [];
  const far = d.low ? 34 : 60;
  const settled = (h: OathHand) => d.flag(h.flag) || d.flag("bram");

  /** Low, once Bram has fallen: the hands and the lamps in one draw, since none of them will move again */
  let still: THREE.Mesh | null = null;
  let lampStone: THREE.InstancedMesh | null = null;
  const hands: HandState[] = OATH_HANDS.map((h) => {
    const pivot = new THREE.Group();
    const eighth = settled(h) ? h.home : h.start;
    pivot.position.set(h.x, d.groundAt(h.x, h.z) - 0.05, h.z);
    pivot.rotation.y = eighth * EIGHTH;
    root.add(pivot);
    d.col.circle(h.x, h.z, 0.55);
    pieces.push({ o: pivot, x: h.x, z: h.z, far, when: () => !still });
    return { ...h, eighth, yaw: eighth * EIGHTH, busy: false, pivot };
  });
  const dress = (o: THREE.Object3D) => {
    o.traverse((m) => { m.castShadow = !d.low; m.receiveShadow = true; });
    return tag(o, "prop", "over");
  };
  void loadGobkit(URLS.hand).then((t) => {
    share(t);
    for (const h of hands) {
      const o = t.scene.getObjectByName(h.mesh);
      if (o) h.pivot.add(dress(o.clone(true)));
    }
  }, () => {});

  const single = (url: string, x: number, z: number, yaw: number, lift: number, when: () => boolean) => {
    const g = new THREE.Group();
    g.position.set(x, d.groundAt(x, z) + lift, z);
    g.rotation.y = yaw;
    g.visible = false;
    root.add(g);
    pieces.push({ o: g, x, z, far, when });
    void loadGobkit(url).then((t) => { share(t); g.add(dress(t.scene.clone(true))); }, () => {});
  };
  const beltShown = () => d.flag(OATH_OAK.needs) || d.flag(OATH_OAK.flag) || d.flag("bram");
  single(URLS.belt, OATH_OAK.x, OATH_OAK.z, OATH_OAK.yaw, OATH_OAK.lift, beltShown);
  single(URLS.stone, OATH_STONE.x, OATH_STONE.z, OATH_STONE.yaw, -0.06, () => true);
  d.col.circle(OATH_STONE.x, OATH_STONE.z, 0.7);

  // the grove road: one instanced lamp, one instanced flame
  const lamps = new THREE.Group();
  lamps.visible = false;
  root.add(lamps);
  const mid = GROVE_LAMPS[4];
  pieces.push({ o: lamps, x: mid.x, z: mid.z, far: d.low ? 44 : 70, when: () => d.flag("bram") });
  const flameMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.35, 0.5) });
  const own: { dispose(): void }[] = [flameMat];
  void loadGobkit(URLS.lamp).then((t) => {
    share(t);
    t.scene.updateMatrixWorld(true);
    for (const name of ["lamp", "flame"]) {
      const src = t.scene.getObjectByName(name) as THREE.Mesh | undefined;
      if (!src?.isMesh) continue;
      const im = tag(new THREE.InstancedMesh(src.geometry, name === "flame" ? flameMat : src.material, GROVE_LAMPS.length), "prop", "over");
      const at = new THREE.Matrix4();
      GROVE_LAMPS.forEach((p, i) => im.setMatrixAt(i, at.makeRotationY(i * 1.9).setPosition(p.x, d.groundAt(p.x, p.z) - 0.02, p.z).multiply(src.matrixWorld)));
      im.castShadow = !d.low && name === "lamp";
      im.receiveShadow = name === "lamp";
      im.computeBoundingSphere();
      lamps.add(im);
      if (name === "lamp") lampStone = im;
      own.push(im);
    }
  }, () => {});

  // the chalk hand on the first house's door
  const tex = chalkHand();
  const chalk = new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 });
  const plate = new THREE.PlaneGeometry(0.42, 0.42);
  own.push(tex, chalk, plate);
  const print = tag(new THREE.Mesh(plate, chalk), "prop", "over");
  const face = { x: Math.sin(d.home.yaw), z: Math.cos(d.home.yaw) };
  // the anchor stands 1.2 m off the door's middle; its planks are 7 cm proud of that
  print.position.set(d.home.x - face.x * 1.115, d.home.y + 0.55 + 1.3, d.home.z - face.z * 1.115);
  print.rotation.set(0, d.home.yaw, 0.12, "YXZ");
  root.add(print);
  pieces.push({ o: print, x: d.home.x, z: d.home.z, far: 22, when: () => d.flag("cookie") });

  function settleLow() {
    const stone = lampStone;
    if (!stone || hands.some((h) => !h.pivot.children.length)) return;
    const parts: { mesh: THREE.Mesh; at: THREE.Matrix4 }[] = [];
    for (const h of hands) {
      h.eighth = h.home;
      h.pivot.rotation.y = h.yaw = h.home * EIGHTH;
      h.pivot.updateMatrixWorld(true);
      h.pivot.traverse((o) => { if ((o as THREE.Mesh).isMesh) parts.push({ mesh: o as THREE.Mesh, at: o.matrixWorld.clone() }); });
    }
    GROVE_LAMPS.forEach((_, i) => {
      const at = new THREE.Matrix4();
      stone.getMatrixAt(i, at);
      parts.push({ mesh: stone, at });
    });
    const geo = bake(parts);
    own.push(geo);
    still = tag(new THREE.Mesh(geo, stone.material), "prop", "over");
    still.receiveShadow = true;
    lamps.add(still);
    lamps.remove(stone);
  }

  /** test hook only */
  let hidden = false;

  function turn(h: HandState) {
    if (h.busy) return;
    const at = { x: h.x, y: h.pivot.position.y + 1, z: h.z };
    if (!d.flag(h.needs)) {
      d.sound("stiff", at);
      d.say(OATH_WORDS.stiff);
      return;
    }
    h.busy = true;
    h.eighth = (h.eighth + 1) % 8;
    d.sound("turn", at);
    setTimeout(() => {
      if (h.eighth !== h.home) {
        h.busy = false;
        d.say(`The ${h.sign} hand points ${COMPASS[h.eighth]}.`);
        return;
      }
      void d.setFlag(h.flag).then((ok) => {
        h.busy = false;
        if (!ok) {
          h.eighth = (h.eighth + 7) % 8;
          d.say("The hand slips back. Try it again.");
          return;
        }
        d.sound("lock", at);
        for (let i = 0; i < 14; i++) d.dust(h.x, at.y - 0.9, h.z);
        if (h.flag === OATH_OAK.needs) {
          for (let i = 0; i < 30; i++) d.dust(OATH_BUCKLE.x, d.groundAt(OATH_BUCKLE.x, OATH_BUCKLE.z) + 1.6, OATH_BUCKLE.z + 1.6);
          d.banner("THE OAK LETS GO", "North of the path, bark splits. Something is buckled round the great tree.");
        } else d.say(`The ${h.sign} hand locks. Stone shifts under the path.`);
      });
    }, TURN_SECONDS * 1000);
  }

  const interacts: OathInteract[] = hands.map((h) => ({
    x: h.x, z: h.z, r: 2.3,
    label: () => (settled(h) || !d.open() || !d.flag("cookie") ? null : `Turn the ${h.sign} hand · ${COMPASS[h.eighth]}`),
    act: () => turn(h),
  }));
  interacts.push(
    {
      x: OATH_BUCKLE.x, z: OATH_BUCKLE.z, r: OATH_BUCKLE.r,
      label: () => (beltShown() ? "Read the buckle" : null),
      act: () => d.talk("The belt", "Round the great oak", OATH_WORDS.buckle, () => {
        if (d.flag(OATH_OAK.flag) || d.flag("bram") || !d.open()) return;
        void d.setFlag(OATH_OAK.flag).then((ok) => {
          if (!ok) return;
          d.sound("found", { x: OATH_BUCKLE.x, y: d.groundAt(OATH_BUCKLE.x, OATH_BUCKLE.z) + 1, z: OATH_BUCKLE.z });
          d.banner("BRAM", "Warden of the forest road. He has a name again.");
        });
      }),
    },
    {
      x: OATH_STONE.x, z: OATH_STONE.z, r: 2.6,
      label: () => "Read the waystone",
      act: () => d.talk("Waystone", "By the Green Gate", d.flag("gate") ? OATH_WORDS.stoneAfter : OATH_WORDS.stoneBefore),
    },
    { x: d.home.x, z: d.home.z, r: 1.7, label: () => (d.flag("cookie") ? "Look at the chalk hand" : null), act: () => d.say(OATH_WORDS.print) },
  );

  return {
    interacts,
    /** `quiet`: Bram is fighting, or the player is in another land */
    update(dt: number, eye: { x: number; z: number }, quiet: boolean) {
      root.visible = !quiet && !hidden;
      if (!root.visible) return;
      if (d.low && !still && d.flag("bram")) settleLow();
      for (const p of pieces) p.o.visible = p.when() && Math.hypot(eye.x - p.x, eye.z - p.z) < p.far;
      for (const h of hands) {
        // set by someone else, or before this world was opened
        if (!h.busy && settled(h)) h.eighth = h.home;
        const want = h.eighth * EIGHTH;
        const off = Math.atan2(Math.sin(want - h.yaw), Math.cos(want - h.yaw));
        if (Math.abs(off) < 1e-3) continue;
        h.yaw += Math.sign(off) * Math.min(Math.abs(off), (EIGHTH / TURN_SECONDS) * dt);
        h.pivot.rotation.y = h.yaw;
      }
    },
    state: (hide = hidden) => ((hidden = hide), { hands: hands.map((h) => ({ flag: h.flag, points: COMPASS[h.eighth], shown: (h.pivot.visible && h.pivot.children.length > 0) || (!!still && lamps.visible) })), belt: pieces[3].o.visible, lamps: lamps.visible, print: print.visible }),
    dispose() {
      root.parent?.remove(root);
      for (const o of own) o.dispose();
    },
  };
}
export type Oathgrove = ReturnType<typeof createOathgrove>;
