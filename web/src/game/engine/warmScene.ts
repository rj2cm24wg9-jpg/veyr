import * as THREE from "three";

/**
 * Readies a scene for its first drawing a few materials at a time. The first draw of a material links its program and
 * hands over its textures and shapes, and whatever then asks the graphics side a question waits for all of it: a world
 * drawn whole for the first time held the page for seconds. Here each step really draws a few materials, on a target
 * of a few pixels, and the next one waits until the graphics side says it is done, without holding the page meanwhile.
 */
export class SceneWarmer {
  private waiting: Drawable[] = [];
  private seen = new Set<string>();
  private fence: WebGLSync | null = null;
  private target: THREE.WebGLRenderTarget | null = null;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  /** ms one step may take before the page is let go */
  slice = 24;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
    this.renderer = renderer;
    this.scene = scene;
  }

  /** Lists what has not been drawn yet, and says how much. `linear`: the first real drawing goes to a linear target, not the screen. */
  begin(linear: boolean): number {
    if (linear) this.target ??= new THREE.WebGLRenderTarget(16, 9, { type: THREE.HalfFloatType });
    else this.drop();
    this.waiting = drawables(this.scene, this.seen, this.around());
    return this.waiting.length;
  }

  /** One step. False once everything listed is drawn and the graphics side has caught up. */
  step(camera: THREE.Camera, now = () => performance.now()): boolean {
    const { renderer, scene } = this, gl = renderer.getContext() as WebGL2RenderingContext;
    if (this.fence) {
      if (!gl.isContextLost() && gl.getSyncParameter(this.fence, gl.SYNC_STATUS) !== gl.SIGNALED) return true;
      this.release();
    }
    if (!this.waiting.length) return false;
    const from = now(), around = this.around(), wake = still(renderer, scene), was = renderer.getRenderTarget();
    const cut = renderer.getScissorTest(), corner = renderer.getScissor(new THREE.Vector4());
    // the canvas itself may be in sight: no more than a corner of it is touched
    if (!this.target) renderer.setScissor(0, 0, 1, 1), renderer.setScissorTest(true);
    renderer.setRenderTarget(this.target);
    try {
      do {
        const o = this.waiting.shift()!, culled = o.frustumCulled;
        o.layers.mask = 1;
        o.frustumCulled = false;
        try {
          renderer.render(scene, camera);
        } finally {
          o.layers.mask = 0;
          o.frustumCulled = culled;
          this.seen.add(around + look(o)); // only now: a drawing changes the version of a see-through material with two sides
        }
      } while (this.waiting.length && now() - from < this.slice);
    } finally {
      if (!this.target) renderer.setScissor(corner), renderer.setScissorTest(cut);
      renderer.setRenderTarget(was);
      wake();
    }
    this.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    return true;
  }

  /** What every program depends on besides its material: the target, the lights there are, the shadows, and light from the sky. */
  private around() {
    const lights: string[] = [];
    this.scene.traverseVisible((o) => {
      if ((o as THREE.Light).isLight) lights.push(o.type + o.castShadow);
    });
    return [!!this.target, ...lights.sort(), this.renderer.shadowMap.enabled, (this.scene.environment as THREE.Texture<{ height: number }> | null)?.image.height, ""].join();
  }

  private release() {
    if (this.fence) (this.renderer.getContext() as WebGL2RenderingContext).deleteSync(this.fence);
    this.fence = null;
  }

  private drop() {
    this.target?.dispose();
    this.target = null;
  }

  dispose() {
    this.waiting = [];
    this.release();
    this.drop();
  }
}

/** When the scene is readied: while something covers it, then, before it is first seen, what is left (12 s at most). */
export class WarmUp {
  /** something is waiting to be readied: the scene is not drawn meanwhile */
  busy = false;
  wanted = false;
  private open = false;
  private over = false;
  private lookAt = 0;
  private until = 0;
  private done = () => {};
  private readonly ready = new Promise<void>((done) => (this.done = done));
  private list: () => number;
  private step: () => boolean;
  private stop: () => void;

  /** `list` says how much there is to ready, `step` does some of it and says whether there is more, `stop` lets go. */
  constructor(list: () => number, step: () => boolean, stop: () => void) {
    this.list = list;
    this.step = step;
    this.stop = stop;
  }

  /** Once a frame. */
  tick(now: number, covered: boolean) {
    if (this.over) return;
    if (!this.open && (!covered || this.wanted)) {
      this.open = true;
      this.busy = false;
      this.until = now + 12000;
    }
    if (this.busy) this.busy = this.step();
    // nothing waiting: has anything arrived since? (asked once a second while the scene is covered)
    if (!this.busy && (this.open || now >= this.lookAt)) {
      this.lookAt = now + 1000;
      this.busy = this.list() > 0;
    }
    if (this.open && (!this.busy || now >= this.until)) this.end();
  }

  /** The scene is wanted, covered or not: resolves once it can be drawn without holding the page. */
  when(): Promise<void> {
    this.wanted = true;
    return this.ready;
  }

  end() {
    if (this.over) return;
    this.busy = false;
    this.over = true;
    this.stop();
    this.done();
  }
}

type Drawable = THREE.Object3D & { material?: THREE.Material | THREE.Material[]; isMesh?: boolean; isPoints?: boolean; isLine?: boolean; isSprite?: boolean; isInstancedMesh?: boolean; isSkinnedMesh?: boolean };
const drawn = (o: Drawable) => !!(o.isMesh || o.isPoints || o.isLine || o.isSprite) && !!o.material;

/** Its material and kind of mesh: another program each. A material changed since (another preset, say) is another again. */
function look(o: Drawable) {
  const { instanceColor, receiveShadow } = o as THREE.InstancedMesh;
  return [
    ...[o.material!].flat().map((m) => `${m.uuid}:${m.version}`),
    o.isInstancedMesh, o.isSkinnedMesh, !!instanceColor, receiveShadow, ...Object.keys((o as THREE.Mesh).geometry?.attributes ?? {}).sort(),
  ].join();
}

/** What would be drawn, one of each look, leaving out what `seen` has under the same light. */
export function drawables(scene: THREE.Object3D, seen: ReadonlySet<string>, around = ""): Drawable[] {
  const found = new Map<string, Drawable>();
  scene.traverseVisible((o: Drawable) => {
    if (!drawn(o) || !(o.layers.mask & 1)) return;
    const key = around + look(o);
    if (!seen.has(key) && !found.has(key)) found.set(key, o);
  });
  return [...found.values()];
}

/**
 * Leaves nothing to draw (lights stay: they decide which programs are made) and stops what acts on a drawing: what picks
 * detail by distance (an LOD: engine/far-small.ts) shows and hides things by layer in the middle of one, and what keeps
 * the shadows would take them as drawn. Returns what puts it all back.
 */
function still({ shadowMap }: THREE.WebGLRenderer, scene: THREE.Scene) {
  const masks = new Map<THREE.Object3D, number>(), choosers: { autoUpdate: boolean }[] = [];
  scene.traverse((o: Drawable) => {
    const lod = o as unknown as THREE.LOD;
    if (lod.isLOD && lod.autoUpdate) choosers.push(lod);
    if (drawn(o)) masks.set(o, o.layers.mask);
  });
  const { autoUpdate, needsUpdate } = shadowMap, keeper = scene.onBeforeRender;
  for (const c of choosers) c.autoUpdate = false;
  for (const o of masks.keys()) o.layers.mask = 0;
  shadowMap.autoUpdate = shadowMap.needsUpdate = false;
  scene.onBeforeRender = () => {};
  return () => {
    scene.onBeforeRender = keeper;
    Object.assign(shadowMap, { autoUpdate, needsUpdate });
    for (const [o, mask] of masks) o.layers.mask = mask;
    for (const c of choosers) c.autoUpdate = true;
  };
}
