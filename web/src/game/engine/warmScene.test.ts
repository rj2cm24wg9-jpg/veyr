import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { FarSmall } from "./far-small.ts";
import { setLowTierModels } from "./lowTier.ts";
import { drawables, SceneWarmer, WarmUp } from "./warmScene.ts";

const box = new THREE.BoxGeometry();
const sky = (height: number) => new THREE.Texture({ height } as HTMLImageElement);

/** What three's own renderer does with a scene that matters here: whom it asks, and in what order. */
function stage(scene: THREE.Scene) {
  const gl = {
    SYNC_STATUS: 1, SIGNALED: 2, SYNC_GPU_COMMANDS_COMPLETE: 3, ready: true, syncs: 0,
    isContextLost: () => false, fenceSync: () => (gl.syncs++, {}), getSyncParameter: () => (gl.ready ? 2 : 0), deleteSync: () => void gl.syncs--, flush: () => {},
  };
  const shown: THREE.Object3D[][] = [], targets: unknown[] = [], scissored: boolean[] = [];
  let target: unknown = null, scissor = false;
  const renderer = {
    shadowMap: { enabled: true, autoUpdate: false, needsUpdate: false, drawn: 0 },
    getContext: () => gl, getRenderTarget: () => target, setRenderTarget: (t: unknown) => void (target = t),
    getScissorTest: () => scissor, setScissorTest: (on: boolean) => void (scissor = on), getScissor: (v: THREE.Vector4) => v, setScissor: () => {},
    render: (s: THREE.Scene, camera: THREE.Camera) => {
      s.onBeforeRender(renderer as never, s, camera, null as never, null as never, null as never);
      const list: THREE.Object3D[] = [];
      const walk = (o: THREE.Object3D) => {
        if (!o.visible) return;
        const lod = o as THREE.LOD;
        if (o.layers.test(camera.layers)) {
          if (lod.isLOD) { if (lod.autoUpdate) lod.update(camera); }
          else if (o !== s && !(o as THREE.Group).isGroup) list.push(o);
        }
        for (const c of o.children) walk(c);
      };
      walk(s);
      const m = renderer.shadowMap;
      if (m.enabled && (m.autoUpdate || m.needsUpdate)) { m.drawn++; m.needsUpdate = false; }
      for (const o of list) {
        const m = (o as THREE.Mesh).material as THREE.Material | undefined;
        if (m?.transparent && m.side === THREE.DoubleSide && !m.forceSinglePass) m.needsUpdate = true; // its two passes
      }
      targets.push(target);
      scissored.push(scissor);
      shown.push(list);
    },
  };
  const warmer = new SceneWarmer(renderer as unknown as THREE.WebGLRenderer, scene);
  warmer.slice = 0; // one material a step
  return { gl, shown, targets, scissored, renderer, warmer };
}

function setup() {
  const scene = new THREE.Scene(), a = new THREE.MeshBasicMaterial(), b = new THREE.MeshBasicMaterial();
  const one = new THREE.Mesh(box, a), again = new THREE.Mesh(box, a), two = new THREE.Mesh(box, b), away = new THREE.Mesh(box, new THREE.MeshBasicMaterial());
  away.layers.set(3); // another system has it hidden
  const light = new THREE.PointLight();
  scene.add(one, again, two, away, light);
  return { scene, one, again, two, away, light, ...stage(scene) };
}
const camera = new THREE.PerspectiveCamera();

test("one mesh of each material is listed, and none another system has hidden", () => {
  const { scene, one, two } = setup();
  assert.deepEqual(drawables(scene, new Set()), [one, two]);
});

test("a step draws one material with the lights, off screen, and puts the scene back", () => {
  const { one, again, two, away, light, shown, targets, renderer, warmer } = setup();
  warmer.begin(true);
  assert.equal(warmer.step(camera), true);
  assert.deepEqual(shown, [[one, light]]);
  assert.ok(targets[0], "not on the canvas");
  assert.equal(renderer.getRenderTarget(), null);
  assert.deepEqual([one, again, two].map((o) => o.layers.mask), [1, 1, 1]);
  assert.equal(away.layers.mask, 1 << 3);
  assert.equal(one.frustumCulled, true);
});

test("when the first drawing goes to the canvas, a step keeps to a corner of it", () => {
  const { targets, scissored, renderer, warmer } = setup();
  warmer.begin(false);
  warmer.step(camera);
  assert.deepEqual([targets, scissored], [[null], [true]]);
  assert.equal(renderer.getScissorTest(), false);
});

test("the next step waits for the graphics side, and it ends once that has caught up", () => {
  const { gl, shown, warmer } = setup();
  gl.ready = false;
  warmer.begin(true);
  warmer.step(camera);
  assert.equal(warmer.step(camera), true);
  assert.equal(shown.length, 1);
  gl.ready = true;
  assert.equal(warmer.step(camera), true);
  assert.equal(shown.length, 2);
  assert.equal(warmer.step(camera), false);
});

test("beginning again goes on with what was not drawn yet", () => {
  const { two, light, shown, warmer } = setup();
  warmer.begin(true);
  warmer.step(camera);
  warmer.begin(true);
  while (warmer.step(camera));
  assert.deepEqual(shown.slice(1), [[two, light]]);
});

test("given up part way, it leaves nothing waiting on the graphics side", () => {
  const { gl, warmer } = setup();
  gl.ready = false;
  warmer.begin(true);
  warmer.step(camera);
  assert.equal(gl.syncs, 1);
  warmer.dispose();
  assert.equal(gl.syncs, 0);
});

test("a step neither draws the shadows nor tells their keeper that they were drawn", () => {
  const { scene, renderer, warmer } = setup();
  let asked = 0;
  const keeper = (scene.onBeforeRender = () => { asked++; renderer.shadowMap.needsUpdate = true; });
  renderer.shadowMap.needsUpdate = true; // due, and still due afterwards
  warmer.begin(true);
  while (warmer.step(camera));
  assert.deepEqual([asked, renderer.shadowMap.drawn, renderer.shadowMap.needsUpdate], [0, 0, true]);
  assert.equal(scene.onBeforeRender, keeper);
});

test("a small thing left out from afar is back once you stand by it, though the scene was readied in between", () => {
  setLowTierModels(() => true);
  const scene = new THREE.Scene(), land = new THREE.Group();
  scene.fog = new THREE.FogExp2(0xffffff, 0.007);
  scene.add(land);
  const plank = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), new THREE.MeshLambertMaterial());
  // enough other materials for the choice to come round while the scene is being readied
  land.add(plank, ...Array.from({ length: 14 }, (_, i) => new THREE.Mesh(new THREE.BoxGeometry(8, 8, 8), new THREE.MeshLambertMaterial({ color: i + 1 }))));
  const far = new FarSmall(land, () => 390);
  land.add(far);
  const eye = new THREE.PerspectiveCamera(60, 2, 0.1, 1500), { renderer, warmer } = stage(scene);
  const stand = (metres: number) => { eye.position.set(0, 0, metres); eye.updateMatrixWorld(true); scene.updateMatrixWorld(true); };
  const draw = () => { for (let i = 0; i < 7; i++) renderer.render(scene, eye); };
  stand(230);
  draw();
  assert.ok(!plank.layers.test(eye.layers), "too far off to see");
  stand(5);
  warmer.begin(true);
  while (warmer.step(eye));
  draw();
  assert.ok(plank.layers.test(eye.layers));
  assert.equal(far.autoUpdate, true);
});

test("a material changed since it was readied is readied again", () => {
  const { scene, one, shown, warmer } = setup();
  warmer.begin(true);
  while (warmer.step(camera));
  assert.equal(drawables(scene, new Set()).length, 2);
  shown.length = 0;
  one.material.needsUpdate = true;
  warmer.begin(true);
  while (warmer.step(camera));
  assert.deepEqual(shown.map((s) => s[0]), [one]);
});

test("light from the sky, another lamp or another target makes every program another one: all is readied again", () => {
  const { scene, one, two, shown, warmer } = setup();
  const readied = (linear: boolean) => {
    shown.length = 0;
    warmer.begin(linear);
    while (warmer.step(camera));
    return shown.map((s) => s[0]);
  };
  assert.deepEqual(readied(true), [one, two]);
  assert.deepEqual(readied(true), []);
  scene.environment = sky(1024);
  assert.deepEqual(readied(true), [one, two]);
  scene.environment = sky(1024); // another picture of the same size: the same programs
  assert.deepEqual(readied(true), []);
  scene.add(new THREE.PointLight());
  assert.deepEqual(readied(true), [one, two]);
  assert.deepEqual(readied(false), [one, two]);
});

test("a see-through material with two sides, which every drawing marks as changed, is readied once", () => {
  const { scene, one, shown, warmer } = setup();
  Object.assign(one.material, { transparent: true, side: THREE.DoubleSide });
  for (let i = 0; i < 3; i++) {
    warmer.begin(true);
    while (warmer.step(camera));
  }
  assert.equal(shown.length, drawables(scene, new Set()).length);
});

test("light that comes while the scene is being readied: only what was drawn before it is done again", () => {
  const { scene, one, two, shown, warmer } = setup();
  warmer.begin(true);
  warmer.step(camera);
  scene.environment = sky(1024);
  while (warmer.step(camera));
  assert.deepEqual(shown.map((s) => s[0]), [one, two]);
  assert.equal(warmer.begin(true), 1);
  while (warmer.step(camera));
  assert.equal(shown[2][0], one);
});

/** A warm-up with `left` things to ready, one a step, and what it did. */
function course(left: number) {
  const seen = { left, lists: 0, stops: 0, ready: false };
  const up = new WarmUp(() => (seen.lists++, seen.left), () => --seen.left > 0, () => void seen.stops++);
  const wait = async () => void up.when().then(() => (seen.ready = true));
  return { seen, up, wait, told: () => new Promise((done) => setImmediate(done)) };
}

test("behind the title's painting it readies what there is, and looks once a second for what has arrived", () => {
  const { seen, up } = course(2);
  up.tick(0, true);
  assert.equal(up.busy, true);
  up.tick(16, true);
  up.tick(32, true);
  assert.deepEqual([up.busy, seen.left, seen.lists], [false, 0, 1]);
  seen.left = 1;
  up.tick(500, true);
  assert.equal(up.busy, false);
  up.tick(1001, true);
  assert.equal(up.busy, true);
  assert.equal(seen.stops, 0);
});

test("once the scene is to be seen it is held back until a fresh look finds nothing left", () => {
  const { seen, up } = course(5);
  up.tick(0, true);
  up.tick(16, false);
  assert.deepEqual([up.busy, seen.lists], [true, 2]);
  while (seen.left > 1) up.tick(32, false);
  seen.left = 2; // one more has arrived
  up.tick(48, false);
  assert.equal(up.busy, true);
  up.tick(64, false);
  assert.deepEqual([up.busy, seen.stops], [false, 1]);
  seen.left = 9;
  up.tick(5000, false);
  assert.equal(up.busy, false);
});

test("it is held back 12 s at most", () => {
  const { up } = course(1e6);
  up.tick(1000, false);
  up.tick(12999, false);
  assert.equal(up.busy, true);
  up.tick(13000, false);
  assert.equal(up.busy, false);
});

test("a world asked for from the title waits for what is left, and is told", async () => {
  const { seen, up, wait, told } = course(2);
  up.tick(0, true);
  await wait();
  up.tick(16, true);
  await told();
  assert.equal(seen.ready, false);
  up.tick(32, true);
  up.tick(48, true);
  await told();
  assert.deepEqual([seen.ready, up.busy], [true, false]);
});

test("ended part way (another platform chosen in Settings), the scene is drawn and who waits is told", async () => {
  const { seen, up, wait, told } = course(9);
  up.tick(0, true);
  await wait();
  up.end();
  up.end();
  await told();
  assert.deepEqual([seen.ready, up.busy, seen.stops], [true, false, 1]);
  up.tick(16, false);
  assert.equal(up.busy, false);
});
