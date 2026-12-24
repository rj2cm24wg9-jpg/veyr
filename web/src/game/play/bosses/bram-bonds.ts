import * as THREE from "three";
import { loadModel } from "../../engine/models.ts";
import { tag } from "../../engine/tag.ts";

/**
 * The roots that hold Bram. Asleep he stands bound in them, and once Cookie's music has stopped he pulls at them. Waking, he
 * tears loose: they are flung out along the ground and sink away. Beaten, they come up once more, open round where he lies, and
 * flower; a realm that has beaten him finds them so. All of it follows from his state and its clock, which every client has.
 */
const KIT = "/models/over_prop_bram_bonds_a.glb"; // Blender, scripts/w10/make_bram_bonds.py: shape 0 is "open", 1 is "bloom"

/** Through his waking (3 s): the first stroke of his bell, when he tears loose, and until when he roars. */
export const WAKES = { long: 3, free: 0.3, roar: 0.82 } as const;
/** Seconds for the roots to fly open, to lie there before they sink, and after his fall until they come up and until they have flowered. */
const T = { fling: 0.28, lie: 0.5, sink: 0.7, after: 1.6, rise: 1.2, bloom: 2.6 } as const;
const DEEP = 0.9, SEEN = 40, SUNK = 0.46; // (the kit stands on its lowest root)

/** How the roots stand. `depth`: metres under the ground. */
export type Hold = { open: number; bloom: number; depth: number; glow: number; pull: number };
const ease = (x: number) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };

/** `awake`: seconds since he began to wake, below 0 while he sleeps; `laid`: seconds he has lain beaten, below 0 when he has not. Null: nothing of them to be seen. */
export function holdOf(awake: number, laid: number, stirred: boolean, time: number): Hold | null {
  if (laid >= 0) {
    const up = ease((laid - T.after) / T.rise);
    return up > 0 ? { open: 1, bloom: ease((laid - T.after - T.rise * 0.6) / T.bloom), depth: DEEP * (1 - up), glow: 0.12, pull: 0 } : null;
  }
  if (awake < 0) {
    // a heave every few seconds, dying away: he is pulling at them
    const s = time % 5, heave = stirred ? Math.exp(-s * 1.3) * Math.min(1, s * 6) : 0;
    return { open: 0.05 * heave, bloom: 0, depth: 0, glow: stirred ? 0.3 + 0.5 * heave : 0.2, pull: heave };
  }
  const free = WAKES.free * WAKES.long, since = awake - free;
  if (since < 0) { const k = awake / free; return { open: 0.12 * k * k, bloom: 0, depth: 0, glow: 0.4 + 0.6 * k, pull: 0.5 + k }; }
  const gone = (since - T.fling - T.lie) / T.sink;
  if (gone >= 1) return null;
  const out = Math.min(1, since / T.fling);
  return { open: Math.max(0.12, out * (2 - out)), bloom: 0, depth: DEEP * ease(gone), glow: 1.0 * (1 - Math.min(1, since / (T.fling + T.lie))), pull: 0 };
}

export class BramBonds {
  private mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial> | null = null;
  private glow = { value: 0 };
  private gone = false;
  private laid = { x: NaN, z: NaN };
  private up = new THREE.Vector3();
  private foot = 0;
  constructor(parent: THREE.Object3D) {
    void loadModel(KIT).then(({ scene }) => {
      const from = scene.getObjectByName("bonds") as THREE.Mesh | undefined;
      if (this.gone || !from?.geometry) return;
      const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
      mat.onBeforeCompile = (s) => {
        s.uniforms.uGlow = this.glow;
        s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying float vSap;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvSap = uv.x;");
        s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vSap; uniform float uGlow;")
          .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * (vSap > 0.75 ? uGlow : vSap > 0.25 ? 0.42 : 0.0);");
      };
      mat.customProgramCacheKey = () => "bram-bonds";
      this.mesh = tag(new THREE.Mesh(from.geometry, mat), "prop");
      this.mesh.name = "bram-bonds";
      this.mesh.updateMorphTargets();
      this.mesh.visible = this.mesh.frustumCulled = false;
      parent.add(this.mesh);
    }, () => {}); // without them he sleeps and wakes as he always did
  }

  /** `near`: metres from the player to him. */
  show(x: number, z: number, ground: (x: number, z: number) => number, hold: Hold | null, near: number, time: number) {
    const m = this.mesh;
    if (!m) return;
    m.visible = !!hold && near < SEEN;
    if (!hold || !m.visible) return;
    if (Math.hypot(x - this.laid.x, z - this.laid.z) > 0.05 || !(this.laid.x === this.laid.x)) {
      this.laid = { x, z };
      const d = 1.6;
      this.foot = ground(x, z);
      this.up.set(ground(x - d, z) - ground(x + d, z), 2 * d, ground(x, z - d) - ground(x, z + d)).normalize();
      m.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, this.up); // they lie along the slope
    }
    const shake = hold.pull * 0.035;
    m.position.set(x + Math.sin(time * 41) * shake, this.foot - SUNK - hold.depth, z + Math.cos(time * 37) * shake);
    m.morphTargetInfluences![0] = hold.open;
    m.morphTargetInfluences![1] = hold.bloom;
    this.glow.value = hold.glow;
  }

  dispose() {
    this.gone = true;
    this.mesh?.removeFromParent(); // its shape is the kit's, and stays with it
    this.mesh?.material.dispose();
    this.mesh = null;
  }
}
