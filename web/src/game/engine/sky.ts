import * as THREE from "three";
import { Sky as PhysicalSky } from "three/examples/jsm/objects/Sky.js";
import { tag } from "./tag";

/** Physical atmosphere plus a small deterministic star field for the night half of the cycle. */
export type Sky = {
  mesh: THREE.Group;
  set: (o: { sunDir: THREE.Vector3; sunColor: THREE.Color; night: number; time: number; cloud: number }) => void;
};

function stars() {
  const positions = new Float32Array(420 * 3);
  let s = 0x6d2b79f5;
  const random = () => {
    s = Math.imul(s ^ (s >>> 15), 1 | s);
    s = (s + Math.imul(s ^ (s >>> 7), 61 | s)) ^ s;
    return ((s ^ (s >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = 0; i < 420; i++) {
    const a = random() * Math.PI * 2;
    const y = 0.08 + random() * 0.9;
    const r = Math.sqrt(1 - y * y);
    positions[i * 3] = Math.cos(a) * r * 840;
    positions[i * 3 + 1] = y * 840;
    positions[i * 3 + 2] = Math.sin(a) * r * 840;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({ color: 0xc8d8ff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.85, depthWrite: false });
  const mesh = new THREE.Points(geo, mat);
  mesh.name = "stars";
  mesh.frustumCulled = false;
  return mesh;
}

export function buildSky(): Sky {
  const physical = new PhysicalSky();
  physical.scale.setScalar(450);
  physical.name = "physical-sky";
  physical.frustumCulled = false;
  const nightStars = stars();
  const group = tag(new THREE.Group(), "sky", "shared");
  group.name = "sky";
  group.add(physical, nightStars);
  const uniforms = physical.material.uniforms as Record<string, { value: unknown }>;
  return {
    mesh: group,
    set({ sunDir, sunColor, night }) {
      // Rayleigh is deliberately reduced after sunset: the old gradient kept too
      // much warm daylight in the horizon and made the night captures read as dusk.
      uniforms.turbidity.value = THREE.MathUtils.lerp(8, 2.4, 1 - night);
      // LIGHTING-01: day rayleigh was 1.8 (three.js Sky example default is 1),
      // which blew the daytime sky out to near-white. 1.1 keeps the blue.
      uniforms.rayleigh.value = THREE.MathUtils.lerp(0.035, 1.1, 1 - night);
      uniforms.mieCoefficient.value = THREE.MathUtils.lerp(0.0002, 0.006, 1 - night);
      uniforms.mieDirectionalG.value = THREE.MathUtils.lerp(0.55, 0.8, 1 - night);
      (uniforms.sunPosition.value as THREE.Vector3).copy(sunDir).multiplyScalar(1000);
      nightStars.visible = night > 0.45;
      (nightStars.material as THREE.PointsMaterial).opacity = THREE.MathUtils.smoothstep(night, 0.35, 0.85);
    },
  };
}
