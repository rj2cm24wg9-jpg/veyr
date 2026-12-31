import * as THREE from "three";

const CAP = 4000; // ms: a driver that is slower than this is not waited for any longer
/** the next frame, or a moment later in a tab that gets none */
const pause = () => new Promise<void>((done) => {
  setTimeout(done, 100);
  if (typeof requestAnimationFrame !== "undefined") requestAnimationFrame(() => done());
});
/** whether `o` is being drawn as part of `scene` */
const shown = (o: THREE.Object3D | null, scene: THREE.Object3D): boolean => !!o && o.visible && (o === scene || shown(o.parent, scene));

/** every texture the materials under `root` hold directly */
export function texturesOf(root: THREE.Object3D) {
  const out = new Set<THREE.Texture>();
  root.traverse((o) => {
    const mat = (o as THREE.Mesh).material;
    for (const m of Array.isArray(mat) ? mat : mat ? [mat] : [])
      for (const v of Object.values(m)) if ((v as THREE.Texture | null)?.isTexture) out.add(v as THREE.Texture);
  });
  return out;
}

/**
 * Getting things ready for the graphics chip before they are drawn. A program that is linked at its first draw holds that
 * picture up for as long as the driver takes; asked for beforehand it is built beside the game.
 */
export function createWarmer(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
  // the world is drawn into a target, never straight to the canvas, and that decides the colour space of the program
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  const compile = (root: THREE.Object3D) => {
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    try {
      // (its lights would be counted twice if it stands in the scene already, and the count is part of every program)
      return shown(root, scene) ? renderer.compileAsync(scene, camera) : renderer.compileAsync(root, camera, scene); // the programs are chosen before this returns
    } finally {
      renderer.setRenderTarget(before);
    }
  };
  /** Builds the programs of `root`, lit as the scene is. Settles when they are ready, or after `cap` ms. Never rejects. */
  const programs = async (root: THREE.Object3D, cap = CAP) => {
    try {
      await Promise.race([compile(root), new Promise((done) => setTimeout(done, cap))]);
    } catch (e) {
      console.warn("veyrmarch: shaders not built ahead", e);
    }
  };
  return {
    programs,
    /** The same, with the pictures sent first, a few to a frame. */
    async all(root: THREE.Object3D, cap?: number) {
      const until = performance.now() + (cap ?? CAP);
      let n = 0;
      for (const t of texturesOf(root)) {
        if (performance.now() > until) break;
        if (!t.image || t.version === 0) continue;
        renderer.initTexture(t);
        if (++n % 2 === 0) await pause();
      }
      await programs(root, Math.max(400, until - performance.now()));
    },
    dispose: () => target.dispose(),
  };
}
