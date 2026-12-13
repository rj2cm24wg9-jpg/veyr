import * as THREE from "three";
import { dressMeshy, setNpcRenderer, type MeshyClips } from "@game/engine/npcdress.ts";
import { clipGroundSpeed } from "@game/engine/gait.ts";
import { planNpc } from "@game/play/npcplan.ts";
import { NPCS, type NpcDef } from "@game/play/npcs.ts";
import { KINGDOM_NPCS } from "@game/world/zones/kingdom_npcs.ts";

declare global {
  interface Window {
    __ready?: boolean;
    __report?: ViewerReport;
    __error?: string;
  }
}

type ViewerState = "idle" | "talk" | "walk" | "run";
type CameraMode = "front" | "side" | "close";
type ColorDiagnostic = { linear: number[]; hex: string } | null;
type MaterialDiagnostic = {
  meshes: string[];
  name: string;
  type: string;
  map: {
    set: boolean;
    imageSize: { width: number; height: number } | null;
    engineFormat: string | null;
    transcoderFormat: string | null;
    colorSpace: string | null;
  };
  specularIntensity: number | null;
  specularColor: ColorDiagnostic;
  specularIntensityMapSet: boolean;
  specularColorMapSet: boolean;
  ior: number | null;
  color: ColorDiagnostic;
  emissive: ColorDiagnostic;
  emissiveMapSet: boolean;
};
type ViewerReport = {
  state: ViewerState;
  camera: CameraMode;
  npcIndex: number | null;
  frameHeightM: number;
  requestedTime: number;
  simulatedTime: number;
  dt: number;
  footMarkers: { visible: boolean; count: number; diameterM: number; depthTest: boolean };
  lighting: { hemisphere: number; directional: number; toneMapping: string };
  ktx2Support: Record<"astc" | "etc1" | "etc2" | "dxt" | "bptc" | "pvrtc", boolean>;
  npcs: Array<{
    name: string;
    model: string;
    height: number;
    clips: Record<"idle" | "talk" | "greet" | "walk" | "run", string | null>;
    selected: Record<"idle" | "talk" | "greet" | "walk" | "run", string | null>;
    current: string;
    selectedClips: string[];
    walkV: number;
    runV: number | null;
    minFootY: number | null;
    materials: MaterialDiagnostic[];
  }>;
};

const WIDTH = 1024;
const HEIGHT = 640;
const DT = 1 / 30;
const STATE_VALUES = ["idle", "talk", "walk", "run"] as const;
const CAMERA_VALUES = ["front", "side", "close"] as const;
const query = new URLSearchParams(window.location.search);
const rawState = query.get("state");
const state: ViewerState = STATE_VALUES.includes(rawState as ViewerState) ? (rawState as ViewerState) : "idle";
const rawCamera = query.get("cam");
const cameraMode: CameraMode = CAMERA_VALUES.includes(rawCamera as CameraMode) ? (rawCamera as CameraMode) : "front";
const parsedNpcIndex = Number(query.get("npc") ?? 0);
const npcIndex = Number.isInteger(parsedNpcIndex) && parsedNpcIndex >= 0 && parsedNpcIndex < 5 ? parsedNpcIndex : 0;
const parsedTime = Number(query.get("t") ?? 0);
const requestedTime = Number.isFinite(parsedTime) ? Math.max(0, parsedTime) : 0;
const frames = Math.floor(requestedTime / DT + 1e-8);
const simulatedTime = frames * DT;
const names = ["Harl", "Old Mabry", "Brannoc", "Aldo", "Hob"];
const allNpcDefs: NpcDef[] = [...NPCS, ...KINGDOM_NPCS];
const specs = names.map((name) => {
  const def = allNpcDefs.find((candidate) => candidate.name === name);
  if (!def?.meshyBody) throw new Error(`No Meshy body definition for ${name}`);
  return { def, body: def.meshyBody as MeshyClips & { url: string }, height: planNpc(def).height };
});

const canvasHost = document.querySelector<HTMLDivElement>("#canvas")!;
const labelHost = document.querySelector<HTMLDivElement>("#labels")!;
const status = document.querySelector<HTMLDivElement>("#status")!;
const errorBox = document.querySelector<HTMLDivElement>("#error")!;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x3c4143);

const renderer = new THREE.WebGLRenderer({
  alpha: false,
  antialias: false,
  depth: true,
  powerPreference: "low-power",
});
renderer.setPixelRatio(1);
renderer.setSize(WIDTH, HEIGHT, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = false;
canvasHost.appendChild(renderer.domElement);
setNpcRenderer(renderer);

scene.add(new THREE.HemisphereLight(0xffffff, 0x686b6c, 2.0));
const keyLight = new THREE.DirectionalLight(0xffffff, 2.0);
keyLight.position.set(-3, 8, 6);
keyLight.castShadow = false;
scene.add(keyLight);

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(24, 24),
  new THREE.MeshStandardMaterial({ color: 0x777b7c, roughness: 1, metalness: 0 }),
);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.015;
ground.receiveShadow = false;
scene.add(ground);

const grid = new THREE.GridHelper(24, 96, 0x707576, 0x555b5d);
grid.position.y = 0.003;
const gridMaterial = grid.material as THREE.Material & { opacity: number; transparent: boolean };
gridMaterial.transparent = true;
gridMaterial.opacity = 0.58;
scene.add(grid);

const halfHeight = cameraMode === "close" ? 1.05 : 2.55;
const aspect = WIDTH / HEIGHT;
const camera = new THREE.OrthographicCamera(
  -halfHeight * aspect,
  halfHeight * aspect,
  halfHeight,
  -halfHeight,
  0.1,
  80,
);
camera.position.set(
  cameraMode === "side" ? 14 : 0,
  cameraMode === "close" ? 1.2 : 2.4,
  cameraMode === "front" ? 14 : cameraMode === "side" ? 0 : 6,
);
camera.lookAt(0, cameraMode === "close" ? 0.9 : 1, 0);
camera.updateProjectionMatrix();

const rowLine = new THREE.Line(
  new THREE.BufferGeometry().setFromPoints(
    cameraMode === "close"
      ? [new THREE.Vector3(-1, 0, 0), new THREE.Vector3(1, 0, 0)]
      : cameraMode === "front"
        ? [new THREE.Vector3(-5.4, 0, 0), new THREE.Vector3(5.4, 0, 0)]
        : [new THREE.Vector3(0, 0, -5.4), new THREE.Vector3(0, 0, 5.4)],
  ),
  new THREE.LineBasicMaterial({ color: 0xd1d3d3, depthTest: false, depthWrite: false }),
);
rowLine.renderOrder = 999;
scene.add(rowLine);

const footMarkerGeometry = new THREE.SphereGeometry(0.04, 8, 6);
const footMarkerMaterial = new THREE.MeshBasicMaterial({
  color: 0xff2020,
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
});

function project(point: THREE.Vector3) {
  const p = point.clone().project(camera);
  return { x: (p.x + 1) * 0.5 * WIDTH, y: (1 - p.y) * 0.5 * HEIGHT };
}

const textureFormatNames = new Map<number, string>();
for (const [name, value] of Object.entries(THREE)) {
  if (name.endsWith("Format") && typeof value === "number" && !textureFormatNames.has(value)) {
    textureFormatNames.set(value, name);
  }
}

const transcoderFormatByEngineFormat: Record<string, string> = {
  RGBA_ASTC_4x4_Format: "ASTC_4x4",
  RGBA_BPTC_Format: "BC7_M5",
  RGB_S3TC_DXT1_Format: "BC1",
  RGBA_S3TC_DXT1_Format: "BC1",
  RGBA_S3TC_DXT5_Format: "BC3",
  RGB_ETC1_Format: "ETC1",
  RGB_ETC2_Format: "ETC1",
  RGBA_ETC2_EAC_Format: "ETC2",
  RGB_PVRTC_4BPPV1_Format: "PVRTC1_4_RGB",
  RGBA_PVRTC_4BPPV1_Format: "PVRTC1_4_RGBA",
  RGB_BPTC_UNSIGNED_Format: "BC6H",
};

function transcoderFormat(texture: THREE.Texture) {
  const engineFormat = textureFormatNames.get(texture.format) ?? `format:${texture.format}`;
  if (transcoderFormatByEngineFormat[engineFormat]) return transcoderFormatByEngineFormat[engineFormat];
  if (engineFormat === "RGBAFormat") return texture.type === THREE.HalfFloatType ? "RGBA_HALF" : "RGBA32";
  return null;
}

function colorDiagnostic(color: THREE.Color | undefined): ColorDiagnostic {
  if (!color) return null;
  return {
    linear: color.toArray().map((value) => Number(value.toFixed(4))),
    hex: `#${color.getHexString()}`,
  };
}

function diagnoseMaterials(root: THREE.Object3D): MaterialDiagnostic[] {
  const meshesByMaterial = new Map<THREE.Material, Set<string>>();
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      const meshes = meshesByMaterial.get(material) ?? new Set<string>();
      meshes.add(mesh.name);
      meshesByMaterial.set(material, meshes);
    }
  });

  return [...meshesByMaterial].map(([material, meshes]) => {
    const pbr = material as THREE.Material & {
      map?: THREE.Texture | null;
      color?: THREE.Color;
      emissive?: THREE.Color;
      emissiveMap?: THREE.Texture | null;
      specularIntensity?: number;
      specularIntensityMap?: THREE.Texture | null;
      specularColor?: THREE.Color;
      specularColorMap?: THREE.Texture | null;
      ior?: number;
    };
    const map = pbr.map ?? null;
    const image = map ? (map.image ?? map.source?.data) as { width?: number; height?: number; videoWidth?: number; videoHeight?: number } | undefined : undefined;
    const width = image?.width ?? image?.videoWidth;
    const height = image?.height ?? image?.videoHeight;
    const engineFormat = map ? textureFormatNames.get(map.format) ?? `format:${map.format}` : null;
    return {
      meshes: [...meshes],
      name: material.name,
      type: material.type,
      map: {
        set: !!map,
        imageSize: width && height ? { width, height } : null,
        engineFormat,
        transcoderFormat: map ? transcoderFormat(map) : null,
        colorSpace: map?.colorSpace ?? null,
      },
      specularIntensity: pbr.specularIntensity ?? null,
      specularColor: colorDiagnostic(pbr.specularColor),
      specularIntensityMapSet: !!pbr.specularIntensityMap,
      specularColorMapSet: !!pbr.specularColorMap,
      ior: pbr.ior ?? null,
      color: colorDiagnostic(pbr.color),
      emissive: colorDiagnostic(pbr.emissive),
      emissiveMapSet: !!pbr.emissiveMap,
    };
  });
}

function findFoot(root: THREE.Object3D, side: "Left" | "Right") {
  const expected = `mixamorig${side}Foot`;
  let found = root.getObjectByName(expected) as THREE.Bone | undefined;
  if (!found) {
    root.traverse((object) => {
      if (!found && object.name.endsWith(`${side}Foot`)) found = object as THREE.Bone;
    });
  }
  return found;
}

function selectedSlots(
  names: MeshyClips,
  selected: Set<string>,
  stateName: ViewerState,
): ViewerReport["npcs"][number]["selected"] {
  const actual = (candidate: string | undefined) => candidate && selected.has(candidate) ? candidate : null;
  const currentFallback = stateName === "idle" && selected.size ? [...selected][0] : null;
  return {
    idle: actual(names.idle) ?? currentFallback,
    talk: actual(names.talk),
    greet: actual(names.greet),
    walk: actual(names.walk),
    run: actual(names.run),
  };
}

async function loadViewer() {
  const row = specs.map((spec, index) => {
    const offset = cameraMode === "close" ? 0 : (index - (specs.length - 1) / 2) * 1.6;
    const position = cameraMode === "side" ? new THREE.Vector3(0, 0, offset) : new THREE.Vector3(offset, 0, 0);
    return { ...spec, index, position };
  });

  const loaded = await Promise.all(row.map(async (spec) => {
    const dressed = await dressMeshy(spec.body.url, spec.height, spec.body);
    const actor = dressed.actor;
    actor.root.position.copy(spec.position);
    actor.root.visible = cameraMode !== "close" || spec.index === npcIndex;
    scene.add(actor.root);

    const internals = actor as unknown as {
      current: string;
      tpl: { scene: THREE.Object3D; clips: Map<string, THREE.AnimationClip> };
    };
    const walkClip = internals.tpl.clips.get(spec.body.walk);
    const runClip = spec.body.run ? internals.tpl.clips.get(spec.body.run) : undefined;
    const fitScale = actor.root.scale.y;
    const walkV = walkClip ? clipGroundSpeed(internals.tpl.scene, walkClip) * fitScale : 0;
    const runV = runClip ? clipGroundSpeed(internals.tpl.scene, runClip) * fitScale : null;
    const leftFoot = findFoot(actor.root, "Left");
    const rightFoot = findFoot(actor.root, "Right");
    const label = document.createElement("div");
    label.className = "label";
    label.textContent = `${spec.def.name}\n${spec.height.toFixed(2)} m`;
    if (cameraMode === "close" && spec.index !== npcIndex) label.style.display = "none";
    labelHost.appendChild(label);
    const dots = [0, 1].map(() => new THREE.Mesh(footMarkerGeometry, footMarkerMaterial));
    for (const dot of dots) {
      dot.renderOrder = 1000;
      dot.visible = false;
      scene.add(dot);
    }
    return {
      ...spec,
      actor,
      pose: dressed.pose,
      internals,
      leftFoot,
      rightFoot,
      label,
      dots,
      selected: new Set<string>(),
      minFootY: Infinity,
      walkV,
      runV,
      materials: diagnoseMaterials(actor.root),
    };
  }));

  function poseFor(spec: (typeof loaded)[number]) {
    const speed = state === "run"
      ? (spec.def.runSpeed ?? spec.def.speed ?? 1.35)
      : state === "walk"
        ? (spec.def.speed ?? 1.35)
        : 0;
    return {
      move: speed / 1.35,
      action: state === "talk" ? "talk" : "none",
      at: 0,
      block: false,
      armed: false,
    };
  }

  function sampleFeet(spec: (typeof loaded)[number]) {
    spec.actor.root.updateMatrixWorld(true);
    for (const foot of [spec.leftFoot, spec.rightFoot]) {
      if (!foot) continue;
      const world = foot.getWorldPosition(new THREE.Vector3());
      spec.minFootY = Math.min(spec.minFootY, world.y);
    }
    const current = spec.internals.current;
    if (current) spec.selected.add(current);
  }

  for (const spec of loaded) {
    spec.pose(poseFor(spec), 0);
    sampleFeet(spec);
  }
  for (let frame = 0; frame < frames; frame++) {
    for (const spec of loaded) {
      spec.pose(poseFor(spec), DT);
      sampleFeet(spec);
    }
  }

  const showFeet = state === "walk" || state === "run";
  rowLine.visible = showFeet;
  for (const spec of loaded) {
    const labelPoint = project(new THREE.Vector3(spec.position.x, -0.08, spec.position.z));
    spec.label.style.left = `${labelPoint.x}px`;
    spec.label.style.top = `${labelPoint.y + 5}px`;
    for (const [index, foot] of [spec.leftFoot, spec.rightFoot].entries()) {
      const dot = spec.dots[index];
      if (!foot || !showFeet || !spec.actor.root.visible) {
        dot.visible = false;
        continue;
      }
      dot.position.copy(foot.getWorldPosition(new THREE.Vector3()));
      dot.visible = true;
    }
  }

  renderer.render(scene, camera);

  const report: ViewerReport = {
    state,
    camera: cameraMode,
    npcIndex: cameraMode === "close" ? npcIndex : null,
    frameHeightM: halfHeight * 2,
    requestedTime,
    simulatedTime,
    dt: DT,
    footMarkers: {
      visible: showFeet,
      count: loaded.reduce((count, spec) => count + spec.dots.filter((dot) => dot.visible).length, 0),
      diameterM: 0.04,
      depthTest: false,
    },
    lighting: { hemisphere: 2, directional: 2, toneMapping: "NoToneMapping" },
    ktx2Support: {
      astc: renderer.extensions.has("WEBGL_compressed_texture_astc"),
      etc1: renderer.extensions.has("WEBGL_compressed_texture_etc1"),
      etc2: renderer.extensions.has("WEBGL_compressed_texture_etc"),
      dxt: renderer.extensions.has("WEBGL_compressed_texture_s3tc"),
      bptc: renderer.extensions.has("EXT_texture_compression_bptc"),
      pvrtc: renderer.extensions.has("WEBGL_compressed_texture_pvrtc")
        || renderer.extensions.has("WEBKIT_WEBGL_compressed_texture_pvrtc"),
    },
    npcs: loaded.map((spec) => ({
      name: spec.def.name,
      model: spec.body.url,
      height: spec.height,
      clips: {
        idle: spec.body.idle ?? null,
        talk: spec.body.talk ?? null,
        greet: spec.body.greet ?? null,
        walk: spec.body.walk,
        run: spec.body.run ?? null,
      },
      selected: selectedSlots(spec.body, spec.selected, state),
      current: spec.internals.current,
      selectedClips: [...spec.selected],
      walkV: Number(spec.walkV.toFixed(4)),
      runV: spec.runV === null ? null : Number(spec.runV.toFixed(4)),
      minFootY: Number.isFinite(spec.minFootY) ? Number(spec.minFootY.toFixed(5)) : null,
      materials: spec.materials,
    })),
  };
  window.__report = report;
  window.__ready = true;
  status.textContent = `state=${state}  t=${simulatedTime.toFixed(2)}s  cam=${cameraMode}${cameraMode === "close" ? ` npc=${npcIndex}` : ""}`;
  console.info("NPC_VIEWER_REPORT", JSON.stringify(report));
}

window.__ready = false;
loadViewer().catch((error: unknown) => {
  const message = error instanceof Error ? `${error.name}: ${error.message}\n${error.stack ?? ""}` : String(error);
  window.__error = message;
  errorBox.textContent = message;
  console.error("NPC_VIEWER_ERROR", message);
});
