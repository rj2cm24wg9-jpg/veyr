import type * as THREE from "three";

/**
 * Three works out the matrix of every object in the scene on every frame, hidden ones too: each bone of a person gone
 * indoors, of the stand-in body behind a loaded one, of a whole land you are not in. This one, while it is not `visible`,
 * leaves itself and all it holds as they are, and puts everything right on the first frame it is shown again.
 *
 * Asking where something inside it stands still works meanwhile: getWorldPosition, attach and updateWorldMatrix(true, …)
 * bring what they need up to date themselves. Its own updateMatrixWorld(true) does nothing while it is hidden: before
 * reading `matrixWorld` straight off its parts, call updateWorldMatrix(true, true) instead.
 */
export function sleepWhenHidden<T extends THREE.Object3D>(o: T): T {
  const walk = o.updateMatrixWorld;
  let stale = false;
  o.updateMatrixWorld = function (this: T, force?: boolean) {
    if (!this.visible) {
      stale = true;
      return;
    }
    // its parent may have moved meanwhile, and said so to nobody
    walk.call(this, force || stale);
    stale = false;
  };
  return o;
}

let bodies = 0;

/**
 * How much time a body's pose has to catch up on, or null to leave it as it is this frame: every frame while it is seen,
 * one in four while it is out of the picture, and all that is owed at once when it comes back.
 */
export class PoseClock {
  private owed = 0;
  /** bodies take their turns on different frames */
  private n = bodies++;

  due(dt: number, seen: boolean): number | null {
    this.owed += dt;
    if (++this.n % 4 && !seen) return null;
    const d = this.owed;
    this.owed = 0;
    return d;
  }
}
