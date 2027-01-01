import * as THREE from "three";

export const LOOP: number;
export const FIRE_TYPES: Record<string, { size: number; width: number; height: number; spread: number; light: number; embers: number; smoke: number }>;
export class Fire extends THREE.Object3D {
  visible: boolean;
  intensity: number;
  wind: number;
  stoke(amount?: number): void;
  setType(name: string, size?: number): void;
  tick(dt: number): void;
  dispose(): void;
}
export class FireLayer {
  constructor(renderer: THREE.WebGLRenderer, options?: { resolution?: number; samples?: number; bloom?: number; exposure?: number });
  readonly fires: Fire[];
  bloom: number;
  exposure: number;
  resolution: number;
  add(options?: { type?: string; position?: [number, number, number]; intensity?: number; wind?: number; smoke?: number; embers?: number; light?: number; lights?: boolean; shadow?: boolean }): Fire;
  remove(fire: Fire): void;
  update(dt: number): void;
  /** could any fire that burns now be on the screen? If not, drawOver would change nothing */
  inView(camera: THREE.Camera): boolean;
  drawOver(colorTexture: THREE.Texture, depthTexture: THREE.DepthTexture, camera: THREE.Camera, target: THREE.WebGLRenderTarget): void;
  render(scene: THREE.Scene, camera: THREE.Camera): void;
  compileAsync(camera: THREE.Camera): Promise<void>;
}
