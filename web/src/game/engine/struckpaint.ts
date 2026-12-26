import * as THREE from "three";

type Lit = THREE.Material & { color: THREE.Color; emissive: THREE.Color; emissiveIntensity: number };
const to = new THREE.Color();

/**
 * CB-02: a blow lifts the foe's own paint for a moment, so its face, armour and folds stay readable
 * (it used to be painted over with one flat pink). The colours it had before come back exactly.
 */
export class StruckPaint {
  private base: THREE.Color[] = [];
  private lit = false;
  private mats: Lit[];
  constructor(mats: Lit[]) {
    this.mats = mats;
  }
  /** `k` 0 (its own colours) to 1; `tint` and `gain` come from systems/combat/struck.ts. Cheap to call at 0. */
  set(k: number, tint = 0xffc890, gain = 2) {
    const on = k > 0;
    if (!on && !this.lit) return;
    if (!this.lit) this.mats.forEach((m, i) => (this.base[i] ??= new THREE.Color()).copy(m.color));
    this.lit = on;
    for (let i = 0; i < this.mats.length; i++) {
      const m = this.mats[i];
      m.emissive.setHex(on ? tint : 0x000000);
      m.emissiveIntensity = 0.07 * k; // enough to show at night, when there is little light to lift
      m.color.copy(this.base[i]);
      if (on) m.color.lerp(to.setHex(tint).multiply(this.base[i]).multiplyScalar(gain), k);
    }
  }
}
