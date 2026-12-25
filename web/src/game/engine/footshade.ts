/**
 * Low draws no shadows, so nobody there seems to touch the ground. This lays a soft dark patch under everyone near the traveller: one
 * instanced mesh, one draw, no picture. The game fills it anew each frame: begin, put, put, end.
 */
import * as THREE from "three";

/** At most so many patches, and none further from the eye than this (metres). */
export const MOST = 28, REACH = 30;
const DARK = 0.5, OVER = 0.03;
const m = new THREE.Matrix4();

export class FootShade {
  readonly mesh: THREE.InstancedMesh;
  private dark: THREE.InstancedBufferAttribute;
  private n = 0;
  private ex = 0;
  private ez = 0;

  constructor() {
    const disc = new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2);
    disc.deleteAttribute("uv");
    disc.deleteAttribute("normal");
    this.dark = new THREE.InstancedBufferAttribute(new Float32Array(MOST), 1).setUsage(THREE.DynamicDrawUsage);
    disc.setAttribute("dark", this.dark);
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      uniforms: { uLinear: { value: 0 } },
      vertexShader: "attribute float dark; varying vec2 vAt; varying float vDark; void main() { vAt = position.xz; vDark = dark; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }",
      // the violet of the game's own shade, in the colours of the screen; into a picture that is tone-mapped later, the same step in light
      fragmentShader: `uniform float uLinear; varying vec2 vAt; varying float vDark;
void main() {
  float a = vDark * (1.0 - smoothstep(0.1, 0.96, length(vAt)));
  gl_FragColor = vec4(mix(vec3(0.055, 0.04, 0.075), vec3(0.0018, 0.001, 0.0033), uLinear), mix(a, 1.0 - pow(1.0 - a, 2.2), uLinear));
}`,
    });
    this.mesh = new THREE.InstancedMesh(disc, material, MOST);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.name = "footshade";
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.count = 0;
    this.mesh.onBeforeRender = (renderer) => { material.uniforms.uLinear.value = renderer.getRenderTarget() ? 1 : 0; };
  }

  begin(eyeX: number, eyeZ: number) { this.n = 0; this.ex = eyeX; this.ez = eyeZ; }

  /** Someone whose feet are at (x, y, z): `wide` to either side, `long` before and behind, facing `yaw`. */
  put(x: number, y: number, z: number, wide: number, ground: (x: number, z: number) => number, long = wide, yaw = 0) {
    const off = Math.hypot(x - this.ex, z - this.ez);
    if (this.n >= MOST || off > REACH) return;
    const floor = ground(x, z), up = y - floor, k = DARK * (1 - THREE.MathUtils.smoothstep(up, 0.1, 1.4)) * (1 - THREE.MathUtils.smoothstep(off, REACH * 0.6, REACH));
    if (k < 0.02) return;
    const e = Math.max(0.2, 0.6 * wide), lean = (a: number, b: number) => THREE.MathUtils.clamp((a - b) / (2 * e), -0.9, 0.9);
    const gx = lean(ground(x + e, z), ground(x - e, z)), gz = lean(ground(x, z + e), ground(x, z - e)), s = Math.sin(yaw), c = Math.cos(yaw);
    m.set(
      c * wide, 0, s * long, x,
      (gx * c - gz * s) * wide, 1, (gx * s + gz * c) * long, floor + OVER,
      -s * wide, 0, c * long, z,
      0, 0, 0, 1,
    );
    this.mesh.setMatrixAt(this.n, m);
    this.dark.setX(this.n++, k);
  }

  end() {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    if (!this.n) return;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.dark.needsUpdate = true;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
