import * as THREE from "three";

/**
 * W10: whether the warden still wakes. Beaten, Bram lies where he fell, and a realm that has beaten him lays him down again
 * whenever it loads, so his body in the world says what the save says: to everyone in a shared realm, from anywhere in the
 * overworld, and through a rematch (he gets up). This reads it there; nothing is stored or sent, and if he cannot be found
 * the roots stay awake. bram-rest.test.ts holds it to the real Bram (play/bosses/bram.ts): his build, and how low he lies.
 */
const BUILD = { tall: 2.05 / 1.8, shoulder: 0.19 * 1.35 }; // nobody else has both
/** Metres from his feet to his head, under which he is down: the code-built body kneels at 1.2 and never fights under 1.7; the model lies flat. */
export const DOWN = { built: 1.45, model: 0.8 };
/** Seconds he must have been down, or up again: longer than he is ever winded on his knees (bram.ts); then for the sap to run out, and to come back. */
export const REST = { after: 2.4, ebb: 8, wake: 1.5 };

const near = (a: number, b: number) => Math.abs(a - b) < 1e-3;
const isBram = (o: THREE.Object3D) => {
  const m = o.children[0] as THREE.SkinnedMesh | undefined;
  if (!near(o.scale.y, BUILD.tall) || !m?.isSkinnedMesh) return false;
  return near(Math.abs(m.skeleton.getBoneByName("shoulderR")?.position.x ?? 0), BUILD.shoulder);
};

/** Is he down? Undefined while he is not in the world. Read after the frame's matrices are up to date. */
export function bramDown(world: THREE.Object3D) {
  let body: THREE.Object3D | undefined, parts = 0, head: THREE.Object3D | undefined;
  return (): boolean | undefined => {
    if (body?.parent !== world) { body = world.children.find(isBram); parts = 0; }
    if (!body) return undefined;
    const model = !body.children[0].visible; // the modelled body has loaded and stands in for the built one
    if (parts !== body.children.length) {
      parts = body.children.length;
      head = (model ? body.children[parts - 1] : body.children[0]).getObjectByName("head");
    }
    if (!head) return undefined;
    return head.matrixWorld.elements[13] - body.matrixWorld.elements[13] < (model ? DOWN.model : DOWN.built);
  };
}

/** 0 while he wakes, 1 once he is at rest. Seen happening, it takes its time; come upon later, it is already so. */
export function bramRest(world: THREE.Object3D) {
  const down = bramDown(world);
  let rest = 0, laid = false, since = 0, last = -Infinity, known = false;
  return (now: number) => {
    const d = down(), dt = now - last;
    if (!known || dt > 2) { laid = !!d; rest = laid ? 1 : 0; }
    last = now;
    known = d !== undefined;
    if (!!d === laid) since = now; // (his head comes up for a moment as he settles: only a lasting change counts)
    else if (now - since >= REST.after) laid = !laid;
    return (rest = THREE.MathUtils.clamp(rest + (laid ? dt / REST.ebb : -dt / REST.wake), 0, 1));
  };
}
