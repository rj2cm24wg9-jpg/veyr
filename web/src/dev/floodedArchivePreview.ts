import * as THREE from "three";
import { ADV_ANIMS, ModelActor, loadModel } from "../game/engine/models";
import { BINDING, FloodedArchive, SHELVES } from "../game/play/bosses/floodedArchive";
import { PAGES, PRESS, type Warning } from "../game/play/bosses/floodedArchiveRules";
import "./floodedArchivePreview.css";

function at<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

const query = new URLSearchParams(location.search);
const probe = query.has("probe");
const party = Number(query.get("party") ?? "1");
let fight = new FloodedArchive(party, probe ? 1 : undefined);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
at("scene").append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0c1a1f);
const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
const hemisphere = new THREE.HemisphereLight(0xc9e8e5, 0x384048, 2);
const key = new THREE.DirectionalLight(0xffe2a9, 2.4);
key.position.set(-5, 12, 3);
scene.add(hemisphere, key);

const boxGeo = new THREE.BoxGeometry();
const diskGeo = new THREE.CircleGeometry(1, 96).rotateX(-Math.PI / 2);
const ringGeo = new THREE.RingGeometry(0.94, 1, 96).rotateX(-Math.PI / 2);
const columnGeo = new THREE.CylinderGeometry(1, 1, 1, 64);
const stone = new THREE.MeshStandardMaterial({ color: 0x31474a, roughness: 0.9 });
const paving = new THREE.MeshStandardMaterial({ color: 0x425858, roughness: 0.92 });
const water = new THREE.MeshStandardMaterial({ color: 0x142f45, roughness: 0.35 });
const oak = new THREE.MeshStandardMaterial({ color: 0x584236, roughness: 0.8 });
const brass = new THREE.MeshStandardMaterial({ color: 0xa07c4d, metalness: 0.45, roughness: 0.45 });
const parchment = new THREE.MeshStandardMaterial({ color: 0xf4d99f, emissive: 0x39220b });
const reflection = new THREE.MeshBasicMaterial({ color: 0xfff9dc, transparent: true, opacity: 0.83 });
const shadow = new THREE.MeshBasicMaterial({ color: 0x576c7f, transparent: true, opacity: 0.55 });
const openMat = new THREE.MeshBasicMaterial({ color: 0xf0df9b, transparent: true, opacity: 0.84 });
const tellMat = new THREE.MeshBasicMaterial({ color: 0xff9236, transparent: true, opacity: 0.36, depthWrite: false });
const edgeMat = new THREE.MeshBasicMaterial({ color: 0xffc85b });
const inkMat = new THREE.MeshBasicMaterial({ color: 0x6634a7, transparent: true, opacity: 0.67, depthWrite: false });

function box(parent: THREE.Object3D, material: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number) {
  const mesh = new THREE.Mesh(boxGeo, material);
  mesh.position.set(x, y, z);
  mesh.scale.set(w, h, d);
  parent.add(mesh);
  return mesh;
}

box(scene, stone, 0, -0.55, 0, 15.3, 0.85, 13);
box(scene, water, 0, -0.11, 0, 14.2, 0.09, 3.8);
for (const z of [-4.2, 4.2]) {
  for (const x of [-5.7, -3.4, -1.15, 1.15, 3.4, 5.7]) box(scene, paving, x, -0.1, z, 2.22, 0.18, 4.45);
}
box(scene, stone, 0, 1.1, -6.55, 15.3, 2.2, 0.62);
for (const x of [-7.3, -4.8, 4.8, 7.3]) box(scene, stone, x, 1.35, -6.18, 0.65, 2.7, 0.75);
for (const x of [-7.35, 7.35]) box(scene, stone, x, 0.25, 0, 0.55, 0.52, 13);
for (const x of [-4.8, 4.8]) box(scene, brass, x, 1.65, -5.77, 0.32, 0.48, 0.2);
box(scene, oak, PRESS.x, 0.26, PRESS.z, 1.45, 0.52, 0.78);
box(scene, brass, PRESS.x, 0.94, PRESS.z, 0.2, 0.85, 0.2);
const platen = box(scene, brass, PRESS.x, 0.73, PRESS.z, 1.1, 0.12, 0.62);
const hinge = new THREE.Group();
hinge.position.set(SHELVES.x, 0.07, 0.05);
scene.add(hinge);
for (const x of [-0.5, 0.5]) {
  box(hinge, oak, x, 0, 0, 0.91, 0.17, 3.7);
  for (const z of [-1.6, -0.8, 0, 0.8, 1.6]) box(hinge, brass, x, 0.1, z, 0.83, 0.05, 0.08);
}

const pages = PAGES.map(({ x, z }) => {
  const group = new THREE.Group();
  group.position.set(x, 0.97, z);
  scene.add(group);
  box(scene, stone, x, 0.32, z, 0.76, 0.64, 0.72);
  const mirrored = box(scene, reflection, x, 0.015, z + 0.42, 0.84, 0.018, 1.2);
  const phantom = box(scene, shadow, x, 0.015, z + 0.42, 0.58, 0.018, 0.72);
  box(group, parchment, 0, 0, 0, 0.38, 0.1, 0.65);
  const wings = [-1, 1].map(side => box(group, parchment, side * 0.34, 0.11, 0, 0.43, 0.07, 0.52));
  return { group, mirrored, phantom, wings };
});

const binding = new THREE.Mesh(ringGeo, openMat);
binding.position.set(BINDING.x, 0.028, BINDING.z);
binding.scale.setScalar(1.02);
scene.add(binding);
const warnings = Array.from({ length: 3 }, () => {
  const disk = new THREE.Mesh(diskGeo, tellMat);
  const edge = new THREE.Mesh(ringGeo, edgeMat);
  disk.renderOrder = 1;
  edge.renderOrder = 2;
  disk.visible = edge.visible = false;
  scene.add(disk, edge);
  return { disk, edge };
});
const bursts = Array.from({ length: 3 }, () => {
  const mesh = new THREE.Mesh(columnGeo, inkMat);
  scene.add(mesh);
  return mesh;
});

const [mage, knight, anim] = await Promise.all([
  loadModel("/models/adv_mage.glb"),
  loadModel("/models/adv_knight.glb"),
  loadModel(ADV_ANIMS),
]);
const keeper = new ModelActor(mage, 1.55, 1, 0xeed7a4, anim);
const reader = new ModelActor(knight, 1.16, 1, 0xc9e7f2, anim);
keeper.root.position.set(BINDING.x, 0, BINDING.z);
scene.add(keeper.root, reader.root);
let shown: Warning | null = null;
let time = 0;
let stopped = false;
let raf = 0;
let last = performance.now();
const keys = new Set<string>();
const movement = ["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowLeft", "ArrowDown", "ArrowRight"];
const button = (id: string) => at<HTMLButtonElement>(id);
const meter = (id: string) => at<HTMLMeterElement>(id);
const message = at("message");
const tell = at("tell");

function resize() {
  const frame = at("arena");
  camera.aspect = frame.clientWidth / frame.clientHeight;
  const pullback = Math.max(1, 1.18 / camera.aspect);
  camera.position.set(0, 19 * pullback, 12 * pullback);
  camera.lookAt(0, 0, -0.35);
  camera.updateProjectionMatrix();
  renderer.setSize(frame.clientWidth, frame.clientHeight, false);
}

function render(dt: number) {
  hinge.rotation.x = fight.walkway ? 0 : -Math.PI / 2;
  platen.position.y = fight.pinned ? 0.59 : 0.76;
  binding.visible = fight.started && fight.openBinding && !fight.finished;
  keeper.root.visible = fight.started && fight.hp > 0;
  keeper.root.rotation.y = Math.atan2(fight.player.x - BINDING.x, fight.player.z - BINDING.z);
  keeper.pose(fight.warning ? "Spellcast_Shoot" : "Idle", dt);
  reader.root.position.set(fight.player.x, 0.04, fight.player.z);
  reader.root.rotation.y = Math.atan2(fight.facing.x, fight.facing.z);
  reader.pose(keys.size ? "Running_A" : "Idle", dt);
  pages.forEach(({ group, mirrored, phantom, wings }, i) => {
    group.visible = fight.started && !fight.dismissed.has(i) && !(i === fight.truePage && (fight.carried || fight.pinned));
    mirrored.visible = group.visible && i === fight.truePage;
    phantom.visible = group.visible && i !== fight.truePage;
    group.position.y = 0.94 + Math.sin(time * 2.5 + i) * 0.1;
    wings.forEach((wing, j) => { wing.rotation.z = (j ? 1 : -1) * (0.4 + 0.26 * Math.sin(time * 7)); });
  });
  bursts.forEach((mesh, i) => {
    const footprint = fight.inkBurst?.disks[i];
    mesh.visible = !!footprint && !fight.finished;
    if (!footprint) return;
    const height = Math.sin(Math.PI * fight.inkBurstLeft / 0.35) * 1.4 + 0.03;
    mesh.position.set(footprint.x, height / 2, footprint.z);
    mesh.scale.set(footprint.radius, height, footprint.radius);
  });
  if (shown !== fight.warning) {
    shown = fight.warning;
    warnings.forEach(({ disk, edge }, i) => {
      const footprint = shown?.disks[i];
      disk.visible = edge.visible = !!footprint;
      if (!footprint) return;
      disk.position.set(footprint.x, 0.046, footprint.z);
      edge.position.set(footprint.x, 0.049, footprint.z);
      disk.scale.setScalar(footprint.radius);
      edge.scale.setScalar(footprint.radius);
    });
    tell.textContent = shown?.name ?? "";
  }
  if (shown) {
    const height = fight.walkway ? 0.19 : 0.046;
    for (const { disk, edge } of warnings) {
      disk.position.y = height;
      edge.position.y = height + 0.003;
    }
  }
  meter("keeper").max = fight.max;
  meter("keeper").value = fight.hp;
  meter("reader").value = fight.playerHp;
  const status = fight.phase === 3 && !fight.finished ? ` · Copies: ${fight.copied.join(" → ") || "waiting"}` : "";
  const text = fight.message + status;
  if (message.textContent !== text) message.textContent = text;
  button("mirror-west").disabled = fight.aligned[0];
  button("mirror-east").disabled = fight.aligned[1];
  button("press").disabled = !fight.carried;
  renderer.render(scene, camera);
}

function tick(dt: number) {
  time += dt;
  const axis = (a: string, b: string) => +(keys.has(a) || keys.has(b));
  fight.move(axis("KeyD", "ArrowRight") - axis("KeyA", "ArrowLeft"), axis("KeyS", "ArrowDown") - axis("KeyW", "ArrowUp"), dt);
  fight.update(dt);
}

function frame(now: number) {
  if (stopped) return;
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  tick(dt);
  render(dt);
  raf = requestAnimationFrame(frame);
}

for (const [id, run] of [
  ["mirror-west", () => fight.align(0)], ["mirror-east", () => fight.align(1)],
  ...PAGES.map((_, i) => [`page-${i}`, () => fight.pickPage(i)] as const),
  ["press", () => fight.pin()], ["shelves", () => fight.rotate()],
  ["strike", () => fight.strike()], ["dodge", () => fight.dodge()],
  ["retry", () => { fight = new FloodedArchive(party, probe ? 1 : undefined); }],
] as const) button(id).addEventListener("click", () => { run(); render(0); });

function hold(el: HTMLButtonElement, start: () => void, stop: () => void) {
  el.addEventListener("pointerdown", e => { el.setPointerCapture(e.pointerId); start(); });
  el.addEventListener("lostpointercapture", stop);
  el.addEventListener("keydown", e => { if (e.code === "Enter" || e.code === "Space") start(); });
  el.addEventListener("keyup", e => { if (e.code === "Enter" || e.code === "Space") stop(); });
  el.addEventListener("blur", stop);
}
hold(button("guard"), () => fight.guardOn(), () => fight.guardOff());
for (const el of document.querySelectorAll<HTMLButtonElement>("[data-move]")) {
  const code = el.dataset.move!;
  hold(el, () => keys.add(code), () => keys.delete(code));
}
window.addEventListener("keydown", e => {
  if (e.target instanceof HTMLButtonElement && (e.code === "Space" || e.code === "Enter")) return;
  if (movement.includes(e.code)) {
    e.preventDefault();
    keys.add(e.code);
  }
  if (e.repeat) return;
  if (e.code === "KeyJ") fight.strike();
  if (e.code === "KeyK") fight.guardOn();
  if (e.code === "Space") { e.preventDefault(); fight.dodge(); }
});
window.addEventListener("keyup", e => {
  keys.delete(e.code);
  if (e.code === "KeyK") fight.guardOff();
});
window.addEventListener("blur", () => { keys.clear(); fight.guardOff(); });
const observer = new ResizeObserver(() => { resize(); render(0); });
observer.observe(at("arena"));
window.addEventListener("pagehide", e => {
  if (e.persisted) return;
  stopped = true;
  cancelAnimationFrame(raf);
  observer.disconnect();
  keeper.dispose();
  reader.dispose();
  for (const material of [stone, paving, water, oak, brass, parchment, reflection, shadow, openMat, tellMat, edgeMat, inkMat]) material.dispose();
  for (const geo of [boxGeo, diskGeo, ringGeo, columnGeo]) geo.dispose();
  renderer.dispose();
});
resize();
render(0);
if (probe) {
  Object.assign(window, { archivePreview: {
    state: () => ({
      hp: fight.hp, playerHp: fight.playerHp, phase: fight.phase, player: fight.player, carried: fight.carried,
      pinned: fight.pinned, walkway: fight.walkway, copied: fight.copied, exposed: fight.exposed, warning: fight.warning,
      warningLeft: fight.warningLeft, lastWarningElapsed: fight.lastWarningElapsed,
    }),
    step: (frames: number) => { for (let i = 0; i < frames; i++) tick(1 / 60); render(0); },
  } });
} else {
  raf = requestAnimationFrame(frame);
}
