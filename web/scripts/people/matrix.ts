/**
 * The page behind scripts/people/matrix.mjs: any person in any suit, taken through the real moves by the game's own code and
 * measured instead of looked at. Every picture is drawn as numbers (which section, how far away), so that what shows through a
 * suit can be told from what is meant to show. Not part of the build.
 */
import * as THREE from "three";
import { SPEEDS } from "../../src/game/content";
import { CAST, type PersonId } from "../../src/game/cast";
import { lookToHuman } from "../../src/game/look";
import { hitWindow } from "../../src/game/engine/anim/markers";
import { dress, fetchPerson, type Dressed } from "../../src/game/engine/people";
import { BODY, SUITS } from "../../src/game/engine/people-cut";
import { NEARER } from "../../src/game/engine/people-shade";
import { advanceHumanGait, strideAmp } from "../../src/game/engine/procedural-locomotion";
import { Poser, buildRealisticHuman, poseHuman, type HumanAction, type HumanPose, type Rig } from "../../src/game/engine/rig";
import type { Family } from "../../src/game/data/items";
import { secondHold, styleOf } from "../../src/game/play/weapons";

/** What each suit section is worn over (tools/asset-pipeline/characters numbers both): the wearer's own may not show through it. */
const B = BODY;
const OVER: Record<number, readonly number[]> = {
  0: [B.scalp, B.hair, B.face, B.eyes, B.brows, B.lashes, B.neck],
  10: [B.tunic, B.belt, B.sleeve, B.neck, B.thigh, B.knee],
  11: [B.sleeve, B.cuffed],
  12: [B.sleeve, B.cuffed, B.forearm],
  20: [B.cuffed, B.forearm, B.hand],
  21: [B.forearm, B.hand],
  30: [B.thigh, B.knee],
  31: [B.knee, B.shin, B.shaft],
  40: [B.knee, B.shin, B.shaft, B.foot],
  41: [B.shaft, B.foot],
};

/** `with`: what the right hand has, where the way it is held matters; `hit`: whose moment of striking it has, where that is not the action's own */
type Move = { hit?: string; action?: HumanAction; speed?: number; sprint?: boolean; block?: boolean; with?: Family; ride?: boolean; seconds: number; shots: number };
/**
 * The moves, run at 60 steps a second from standing as the game runs them, and looked at `shots` times on the way. `seconds` is
 * how long the action lasts there; a gait is run up first and then seen over one whole double step.
 */
export const MOVES: Record<string, Move> = {
  stand: { seconds: 1, shots: 1 },
  walk: { speed: SPEEDS.walk / 2, seconds: 0, shots: 4 },
  run: { speed: SPEEDS.walk, seconds: 0, shots: 4 },
  sprint: { speed: SPEEDS.sprint, sprint: true, seconds: 0, shots: 4 },
  light1: { action: "light1", seconds: 0.4, shots: 4 },
  light2: { action: "light2", seconds: 0.4, shots: 4 },
  heavy: { action: "heavy", seconds: 0.62, shots: 4 },
  thrust: { action: "thrust", seconds: 0.5, shots: 3 },
  block: { block: true, seconds: 0.6, shots: 1 },
  gather: { action: "gather", seconds: 0.7, shots: 4 },
  dodge: { action: "dodge", seconds: 0.46, shots: 5 },
  hurt: { action: "hurt", seconds: 0.35, shots: 2 },
  dead: { action: "dead", seconds: 1.4, shots: 3 },
  riding: { ride: true, seconds: 1, shots: 1 },
  bow: { action: "light1", with: "bow", seconds: 0.6, shots: 3 },
  greatsword: { action: "light1", with: "greatsword", seconds: 0.5, shots: 4 },
  overhead: { action: "heavy", with: "greatsword", seconds: 0.62, shots: 4 },
  spear: { action: "light1", with: "spear", seconds: 0.5, shots: 3 },
  staff: { action: "light1", with: "staff", seconds: 0.5, shots: 3 },
  mining: { action: "heavy", with: "pick", hit: "gather.mine", seconds: 0.7, shots: 4 },
  felling: { action: "gather", with: "axe", seconds: 0.7, shots: 4 },
  "guard, two hands": { block: true, with: "greatsword", seconds: 0.6, shots: 1 },
  "staff, standing": { with: "staff", seconds: 1, shots: 1 },
};

/**
 * The inside of a person: rods along the bones, as thick as they can be without ever showing in someone who wears no armour.
 * Wherever one can be seen, there is a hole.
 */
const CORE: [from: string, to: string, radius: number][] = [
  ["Hips", "Spine", 0.03], ["Spine", "Spine1", 0.03], ["Spine1", "Spine2", 0.03], ["Spine2", "Neck", 0.025], ["Neck", "Head", 0.022], ["LeftUpLeg", "RightUpLeg", 0.04],
  ...["Left", "Right"].flatMap((s): [string, string, number][] => [[s + "Arm", s + "ForeArm", 0.017], [s + "ForeArm", s + "Hand", 0.014], [s + "UpLeg", s + "Leg", 0.042], [s + "Leg", s + "Foot", 0.026]]),
];

const SIZE = 448, NONE = 0, SUIT = 100, INSIDE = 200;
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById("c") as HTMLCanvasElement, antialias: false });
renderer.setSize(SIZE, SIZE, false);
const target = () => new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
const seen = target(), suitOnly = target(), leaving = target(), skirtOnly = target();
const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
white.needsUpdate = true;

/** r: what it is (body sections from 1, suit sections from 101, the inside from 201); g: left, right or neither; b: metres from the eye; a: 1 seen from outside, 2 from behind. */
const ink = (side: THREE.Side, map: THREE.Texture = white, cut = 0, past: THREE.Texture | null = null) => new THREE.ShaderMaterial({
  side, uniforms: { map: { value: map }, cut: { value: cut }, past: { value: past } }, defines: past ? { PAST: 1 } : {},
  vertexShader: `attribute vec2 what; attribute float lift; flat varying vec2 vWhat; varying float vFar; varying vec2 vAt;
    #include <common>
    #include <skinning_pars_vertex>
    void main() {
      vWhat = what; vAt = uv;
      #include <skinbase_vertex>
      #include <begin_vertex>
      #include <skinning_vertex>
      vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
      vFar = -mvPosition.z;
      gl_Position = projectionMatrix * mvPosition;
      ${NEARER}
    }`,
  fragmentShader: `flat varying vec2 vWhat; varying float vFar; varying vec2 vAt; uniform sampler2D map; uniform float cut;
    #ifdef PAST
      uniform sampler2D past;
    #endif
    void main() {
      if (texture2D(map, vAt).a < cut) discard;
      #ifdef PAST
        if (vFar < texelFetch(past, ivec2(gl_FragCoord.xy), 0).b + 0.0015) discard;
      #endif
      gl_FragColor = vec4(vWhat, vFar, gl_FrontFacing ? 1.0 : 2.0);
    }`,
  toneMapped: false,
});

type Part = Awaited<ReturnType<typeof fetchPerson>>["body"]["body"];
/** The drawn points, triangle by triangle, each knowing its section and its side of the body. */
function measured(drawn: THREE.BufferGeometry, part: Part, base: number, index: ArrayLike<number>, joints: string[]) {
  const n = index.length, g = new THREE.BufferGeometry(), what = new Float32Array(n * 2), sided = joints.map((j) => (j.startsWith("Left") ? 1 : j.startsWith("Right") ? 2 : 0));
  const copy = (name: string, size: number, out: Float32Array | Uint16Array) => {
    const a = drawn.getAttribute(name);
    for (let i = 0; i < n; i++) for (let c = 0; c < size; c++) out[i * size + c] = a.getComponent(index[i], c);
    g.setAttribute(name, new THREE.BufferAttribute(out, size));
  };
  copy("position", 3, new Float32Array(n * 3));
  copy("uv", 2, new Float32Array(n * 2));
  copy("skinIndex", 4, new Uint16Array(n * 4));
  copy("skinWeight", 4, new Float32Array(n * 4));
  if (drawn.hasAttribute("lift")) copy("lift", 1, new Float32Array(n));
  const bone = drawn.getAttribute("skinIndex"), weight = drawn.getAttribute("skinWeight");
  for (let t = 0; t < n; t += 3) {
    const v = index[t];
    let best = 0;
    for (let c = 1; c < 4; c++) if (weight.getComponent(v, c) > weight.getComponent(v, best)) best = c;
    for (let k = 0; k < 3; k++) { what[(t + k) * 2] = base + part.section[v]; what[(t + k) * 2 + 1] = sided[bone.getComponent(v, best)]; }
  }
  return g.setAttribute("what", new THREE.BufferAttribute(what, 2));
}

/** One person in one suit, ready to be measured in any pose. */
async function figure(who: PersonId, code: string, light: boolean, extra: number[] = [], without: number[] = [], thin: Record<number, number> = {}) {
  const look = CAST[who], rig: Rig = buildRealisticHuman(lookToHuman(look)), { body, plan, worn } = await fetchPerson(look, code, light);
  // something in each hand, so that the fists are closed as in a fight
  const [left, right] = ["gripL", "gripR"].map((grip) => { const held = new THREE.Object3D(); rig.sockets[grip].add(held); return held; });
  right.add(new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.8, 0.03).translate(0, 0.4, 0), new THREE.MeshStandardMaterial({ color: 0x6b4423 })));
  const skin = (await dress(rig, look, code, light)) as Dressed, joints = body.frame.names, parts = new Map<string, Part>([["body", body.body], ["hair", body.hair], ...worn.map((w): [string, Part] => [w.name, w])]);
  const figure = new THREE.Scene(), suit = new THREE.Scene(), whole = new THREE.Scene(), skirts = new THREE.Scene(), made: THREE.BufferGeometry[] = [], mats: THREE.Material[] = [];
  const add = (scene: THREE.Scene, g: THREE.BufferGeometry, m: THREE.Material) => {
    const s = new THREE.SkinnedMesh(g, m);
    made.push(g); mats.push(m);
    s.frustumCulled = false;
    s.matrixAutoUpdate = s.matrixWorldAutoUpdate = false;
    s.bind(skin.skeleton, new THREE.Matrix4());
    scene.add(s);
    return s;
  };
  const placed: THREE.SkinnedMesh[] = [];
  skin.root.traverse((o) => {
    const m = o as THREE.SkinnedMesh, part = parts.get(m.name);
    if (!m.isSkinnedMesh || !part) return;
    const own = m.name === "body" || m.name === "hair", mat = part.material;
    let index: ArrayLike<number> = m.geometry.index!.array;
    // proposals to be tried out on the wearer: sections the rule leaves out, drawn all the same, and the other way round
    if (m.name === "body" && extra.length + without.length) {
      index = triangles(part, (s) => (plan.body.includes(s) || extra.includes(s)) && !without.includes(s));
      m.geometry.setIndex(Array.from(index));
    }
    // sections drawn in by so many millimetres, as people.ts draws in the neck under a collar
    if (m.name === "body" && Object.keys(thin).length) {
      const at = m.geometry.getAttribute("position"), n = m.geometry.getAttribute("normal"), out = new Float32Array(at.count * 3);
      for (let i = 0; i < at.count; i++) for (let c = 0; c < 3; c++) out[i * 3 + c] = at.getComponent(i, c) - n.getComponent(i, c) * (thin[part.section[i]] ?? 0) * 12.288;
      m.geometry.setAttribute("position", new THREE.BufferAttribute(out, 3));
    }
    placed.push(add(figure, measured(m.geometry, part, own ? 1 : SUIT + 1, index, joints), ink(mat.side, m.name === "hair" ? mat.map ?? white : white, m.name === "hair" ? mat.alphaTest || 0.45 : 0)));
    if (!own) placed.push(add(suit, measured(m.geometry, part, SUIT + 1, index, joints), ink(mat.side)));
    // the wearer's tunic or the breastplate, whichever hangs over the legs, and the wearer's boots, which the legs go into
    const hangs = own ? [B.tunic, B.belt, B.shaft] : [10], coat: number[] = [];
    if (m.name !== "hair") for (let t = 0; t < index.length; t += 3) if (hangs.includes(part.section[index[t]])) coat.push(index[t], index[t + 1], index[t + 2]);
    if (coat.length) placed.push(add(skirts, measured(m.geometry, part, own ? 1 : SUIT + 1, coat, joints), ink(mat.side)));
    if (m.name === "body") placed.push(add(whole, measured(m.geometry, part, 1, part.index, joints), ink(THREE.BackSide, white, 0, seen.texture)));
  });
  const rods = CORE.map(([a, b, r], i) => {
    const g = new THREE.CylinderGeometry(1, 1, 1, 10), what = new Float32Array(g.attributes.position.count * 2).fill(0).map((_, k) => (k % 2 ? 0 : INSIDE + 1 + i)), rod = new THREE.Mesh(g.setAttribute("what", new THREE.BufferAttribute(what, 2)), ink(THREE.FrontSide));
    made.push(g); mats.push(rod.material);
    rod.matrixAutoUpdate = false;
    figure.add(rod);
    return { rod, a: skin.bones[joints.indexOf(a)], b: skin.bones[joints.indexOf(b)], r };
  });
  const p = new THREE.Vector3(), q = new THREE.Vector3(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  /** after skin.sync(): the measured copies stand where the drawn ones do */
  const follow = () => {
    for (const s of placed) s.matrixWorld.copy(skin.root.matrixWorld);
    for (const { rod, a, b, r } of rods) {
      p.setFromMatrixPosition(a.matrixWorld); q.setFromMatrixPosition(b.matrixWorld);
      const long = p.distanceTo(q);
      turn.setFromUnitVectors(up, q.clone().sub(p).normalize());
      rod.matrix.compose(p.add(q).multiplyScalar(0.5), turn, new THREE.Vector3(r, long, r));
      rod.matrixWorldNeedsUpdate = true;
    }
  };
  const free = () => { skin.dispose(); for (const g of made) g.dispose(); for (const m of mats) m.dispose(); };
  // without greaves the shin of a leg piece is hose, and the wearer's boot goes over it
  const hose = !SUITS[code[3]]?.greaves;
  return { rig, skin, figure, suit, whole, skirts, follow, free, joints, plan, hose, left };
}
function triangles(part: Part, on: (section: number) => boolean) {
  const out: number[] = [];
  for (let t = 0; t < part.index.length; t += 3) if (on(part.section[part.index[t]])) out.push(part.index[t], part.index[t + 1], part.index[t + 2]);
  return out;
}

const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 20), clear = new THREE.Color(0, 0, 0);
const pixels = [seen, suitOnly, leaving, skirtOnly].map(() => new Float32Array(SIZE * SIZE * 4));
function draw(scene: THREE.Scene, to: THREE.WebGLRenderTarget, out: Float32Array) {
  renderer.setRenderTarget(to);
  renderer.setClearColor(clear, 0);
  renderer.clear();
  renderer.render(scene, camera);
  renderer.readRenderTargetPixels(to, 0, 0, SIZE, SIZE, out);
}

export type Shot = {
  move: string; shot: number; yaw: number;
  /** pixels of the whole figure, those where the wearer shows through the suit, those where a leg shows through what is worn over it, and those where the inside shows */
  figure: number; through: number; under: number; open: number;
  /** the same by section, `suit over body`, by what hangs over the leg piece, and by the rod seen */
  pairs: Record<string, number>; hung: Record<string, number>; rods: Record<string, number>;
};
/** Looks at the figure as it stands now and counts. */
function look(f: Awaited<ReturnType<typeof figure>>, move: string, shot: number, yaw: number, pitch: number, map?: Uint8ClampedArray): Shot {
  const hips = new THREE.Vector3().setFromMatrixPosition(f.skin.bones[0].matrixWorld), a = (yaw * Math.PI) / 180, e = (pitch * Math.PI) / 180, d = 4.7;
  const aim = new THREE.Vector3(hips.x, Math.max(0.35, hips.y + 0.02), hips.z);
  camera.position.set(aim.x + Math.sin(a) * Math.cos(e) * d, aim.y + Math.sin(e) * d, aim.z + Math.cos(a) * Math.cos(e) * d);
  camera.lookAt(aim);
  camera.updateMatrixWorld();
  const [A, S, L, K] = pixels;
  draw(f.figure, seen, A);
  draw(f.suit, suitOnly, S);
  draw(f.whole, leaving, L);
  draw(f.skirts, skirtOnly, K);
  const out: Shot = { move, shot, yaw, figure: 0, through: 0, under: 0, open: 0, pairs: {}, hung: {}, rods: {} };
  for (let i = 0; i < SIZE * SIZE * 4; i += 4) {
    const is = A[i];
    if (is === NONE) continue;
    out.figure++;
    let kind = is > INSIDE ? 3 : is > SUIT ? 2 : 1;
    if (is > INSIDE) { out.open++; const r = CORE[is - INSIDE - 1], k = `${r[0]}-${r[1]}`; out.rods[k] = (out.rods[k] ?? 0) + 1; }
    else if ((K[i] - 1 === B.shaft ? is - 1 === B.knee || is - 1 === B.shin || (f.hose && is - SUIT - 1 === 31) : is - SUIT - 1 === 30 || (K[i] <= SUIT && (is - 1 === B.thigh || is - 1 === B.knee))) && K[i] !== NONE && K[i + 3] === 1 && K[i + 2] > A[i + 2] && K[i + 2] < A[i + 2] + 0.03) {
      // a leg through the skirt, tunic or boot: their outside is less than three centimetres behind it
      out.under++;
      const k = `${K[i] > SUIT ? "skirt" : K[i] - 1 === B.shaft ? "boot" : "tunic"}/${is > SUIT ? "leg piece" : "own"}`;
      out.hung[k] = (out.hung[k] ?? 0) + 1;
      kind = 4;
    } else if (is <= SUIT && S[i] > SUIT) {
      const own = is - 1, over = S[i] - SUIT - 1, sides = A[i + 1] && S[i + 1] && A[i + 1] !== S[i + 1];
      // through it: the outside of a section worn over this one is right behind, inside the wearer
      if (!sides && OVER[over]?.includes(own) && !(over === 31 && own === B.shaft && f.hose) && S[i + 3] === 1 && S[i + 2] > A[i + 2] && S[i + 2] < (L[i] === NONE ? A[i + 2] + 0.06 : L[i + 2])) {
        out.through++;
        out.pairs[`${over}/${own}`] = (out.pairs[`${over}/${own}`] ?? 0) + 1;
        kind = 4;
      }
    }
    if (map) { const at = ((SIZE - 1 - Math.floor(i / 4 / SIZE)) * SIZE + ((i / 4) % SIZE)) * 4, c = [[0, 0, 0], [150, 120, 100], [70, 80, 95], [255, 0, 255], [255, 40, 0]][kind]; map[at] = c[0]; map[at + 1] = c[1]; map[at + 2] = c[2]; map[at + 3] = 255; }
  }
  return out;
}

export type Job = { who: PersonId; code: string; light?: boolean; moves?: string[]; yaws?: number[]; pitch?: number; others?: boolean; extra?: number[]; without?: number[]; thin?: Record<number, number>; most?: number; turns?: boolean };
/**
 * Runs the moves and hands back a count for every look. `others`: posed as other players are, without planted feet. `most`: no
 * more looks than this at one move; `turns`: two sides at a time, front and back at one look and left and right at the next.
 */
async function run(job: Job, onShot?: (f: Awaited<ReturnType<typeof figure>>, move: string, shot: number) => void) {
  const { who, code, light = false, moves = Object.keys(MOVES), yaws = [0, 90, 180, 270], pitch = 8, others = false, most = Infinity, turns = false } = job;
  const f = await figure(who, code, light, job.extra, job.without, job.thin), out: Shot[] = [], dt = 1 / 60;
  for (const name of moves) {
    const m = { ...MOVES[name], shots: Math.min(MOVES[name].shots, most) }, poser = new Poser(f.rig), speed = m.speed ?? 0;
    let phase = 0, t = 1;
    const step = (at: number, moving: boolean) => {
      t += dt;
      if (moving) phase = advanceHumanGait(phase, speed, !!m.sprint, dt);
      const pose: HumanPose = {
        t, phase, at, move: moving ? (speed / SPEEDS.walk) * (m.sprint ? 1.45 : 1) : 0, action: moving || at < 0 ? "none" : m.action ?? "none", block: !!m.block && at >= 0, armed: true, ...(m.with ? { style: styleOf(m.with), two: secondHold(m.with, m.action === "gather") } : {}),
        strikeAt: m.action && /^(light|heavy)/.test(m.action) ? hitWindow(m.hit ?? m.action, true).at : undefined, ...(others || m.ride ? {} : { plant: moving ? strideAmp(speed, !!m.sprint) : 0 }),
      };
      poseHuman(poser, pose, dt);
      // it eases from one pose into the next by the time that has gone by since it last looked, as in the game
      f.skin.sync();
    };
    f.skin.ride = !!m.ride;
    f.left.visible = !m.with || m.with === "bow";
    const shoot = (shot: number) => {
      f.rig.group.updateMatrixWorld(true);
      f.follow();
      if (onShot) onShot(f, name, shot);
      else for (const yaw of turns && m.shots > 1 ? yaws.filter((_, i) => i % 2 === shot % 2) : yaws) out.push(look(f, name, shot, yaw, pitch));
    };
    // everyone starts from standing at ease
    for (let i = 0; i < 40; i++) step(-1, false);
    if (speed) {
      for (let i = 0; i < 90; i++) step(0, true);
      for (let s = 0; s < m.shots; s++) { const to = phase + (Math.PI * 2) / m.shots; while (phase < to) step(0, true); shoot(s); }
    } else {
      const steps = Math.round(m.seconds / dt);
      for (let i = 1, s = 0; i <= steps; i++) {
        step(m.action === "dead" ? i * dt : i / steps, false);
        // spread over the action, its end included only where it is held
        if (i === Math.round((steps * (s + 1)) / (m.shots === 1 || m.action === "dead" ? m.shots : m.shots + 0.5))) shoot(s++);
      }
    }
  }
  f.free();
  return out;
}

const lit = new THREE.Scene(), sun = new THREE.DirectionalLight(0xffe2b8, 2.8), rim = new THREE.DirectionalLight(0x8fa4ff, 1.4);
sun.position.set(-2.2, 3.4, 3); rim.position.set(2.5, 2.6, -3);
lit.add(sun, rim, new THREE.HemisphereLight(0xc4cce0, 0x6a5d53, 2.4));
/** One look as the game draws it, the place where most shows close up, and the same place as counted: wearer red, inside magenta. */
async function show(job: Job & { move: string; shot: number; yaw: number }) {
  const map = new Uint8ClampedArray(SIZE * SIZE * 4), c = document.createElement("canvas"), pen = c.getContext("2d")!, flat = document.createElement("canvas");
  c.width = SIZE * 3; c.height = flat.width = flat.height = SIZE;
  let found: Shot | null = null;
  await run({ ...job, moves: [job.move] }, (f, move, shot) => {
    if (shot !== job.shot) return;
    found = look(f, move, shot, job.yaw, job.pitch ?? 8, map);
    flat.getContext("2d")!.putImageData(new ImageData(map, SIZE, SIZE), 0, 0);
    // the square of an eighth of the picture that holds most of what was counted
    const part = SIZE / 16, sum = new Float64Array(256);
    for (let i = 0; i < SIZE * SIZE; i++) if (map[i * 4] === 255) sum[Math.floor(i / SIZE / part) * 16 + Math.floor((i % SIZE) / part)]++;
    let best = 0, x = 6, y = 6;
    for (let j = 0; j < 15; j++) for (let i = 0; i < 15; i++) { const n = sum[j * 16 + i] + sum[j * 16 + i + 1] + sum[j * 16 + i + 16] + sum[j * 16 + i + 17]; if (n > best) { best = n; x = i; y = j; } }
    const wide = SIZE / 4, left = THREE.MathUtils.clamp((x + 1) * part - wide / 2, 0, SIZE - wide), top = THREE.MathUtils.clamp((y + 1) * part - wide / 2, 0, SIZE - wide);
    lit.add(f.rig.group);
    renderer.setRenderTarget(null);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.setClearColor(0x6f747c, 1);
    for (const close of [false, true]) {
      if (close) camera.setViewOffset(SIZE, SIZE, left, top, wide, wide);
      renderer.clear();
      renderer.render(lit, camera);
      pen.drawImage(renderer.domElement, close ? SIZE : 0, 0);
    }
    camera.clearViewOffset();
    renderer.toneMapping = THREE.NoToneMapping;
    lit.remove(f.rig.group);
    pen.imageSmoothingEnabled = false;
    pen.drawImage(flat, left, top, wide, wide, SIZE * 2, 0, SIZE, SIZE);
  });
  return { found, url: c.toDataURL("image/jpeg", 0.88) };
}

(window as unknown as { matrix: unknown }).matrix = { run, show, moves: MOVES };
document.title = "ready";
