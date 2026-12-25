import * as THREE from "three";

type Lit = THREE.Material & { color: THREE.Color; emissive: THREE.Color; emissiveIntensity: number; emissiveMap?: THREE.Texture | null };
const to = new THREE.Color();

/**
 * CB-02: a blow lifts the foe's own paint for a moment, so its face, armour and folds stay readable
 * (it used to be painted over with one flat pink). The colours it had before come back exactly,
 * and a body that glows of itself (a wraith, eyes and staffs with a glow map) keeps that glow throughout.
 */
export class StruckPaint {
  private base: THREE.Color[] = [];
  private glows: boolean[] = [];
  private lit = false;
  private mats: Lit[];
  constructor(mats: Lit[]) {
    this.mats = mats;
  }
  /** `k` 0 (its own colours) to 1; `tint` and `gain` come from systems/combat/struck.ts. Cheap to call at 0. */
  set(k: number, tint = 0xffc890, gain = 2) {
    const on = k > 0;
    if (!on && !this.lit) return;
    if (!this.lit) this.mats.forEach((m, i) => { (this.base[i] ??= new THREE.Color()).copy(m.color); this.glows[i] = !!m.emissiveMap || m.emissive.getHex() !== 0; });
    this.lit = on;
    for (let i = 0; i < this.mats.length; i++) {
      const m = this.mats[i];
      if (!this.glows[i]) {
        m.emissive.setHex(on ? tint : 0x000000);
        m.emissiveIntensity = 0.07 * k; // enough to show at night, when there is little light to lift
      }
      m.color.copy(this.base[i]);
      if (on) m.color.lerp(to.setHex(tint).multiply(this.base[i]).multiplyScalar(gain), k);
    }
  }
}
