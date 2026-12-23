import * as THREE from "three";
import { Sky as PhysicalSky } from "three/examples/jsm/objects/Sky.js";
import { tag } from "./tag";

/** Physical atmosphere plus a small deterministic star field for the night half of the cycle. */
export type Sky = {
  mesh: THREE.Group;
  /** the physical sky dome and the cloud deck, for rendering the sky into the environment light (engine/ibl.ts) */
  dome: THREE.Mesh;
  deck: THREE.Mesh;
  set: (o: { sunDir: THREE.Vector3; sunColor: THREE.Color; night: number; time: number; cloud: number; storm?: number }) => void;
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

/** Brightest value the sky may write (linear, before exposure); the sun disc sits here. */
const SKY_MAX = 4.0;

export function buildSky(): Sky {
  const physical = new PhysicalSky();
  physical.scale.setScalar(450);
  physical.name = "physical-sky";
  physical.frustumCulled = false;
  const nightStars = stars();
  const group = tag(new THREE.Group(), "sky", "shared");
  group.name = "sky";
  // WEATHER-01: the cloud deck. The physical sky has no notion of cover, so an overcast sky is a grey
  // shell drawn over it (and over the stars); it is not drawn at all under a clear sky.
  const deckMat = new THREE.MeshBasicMaterial({ color: 0x8a929c, side: THREE.BackSide, transparent: true, opacity: 0, depthWrite: false, fog: false });
  const deck = new THREE.Mesh(new THREE.SphereGeometry(820, 16, 8), deckMat);
  deck.name = "cloud-deck";
  deck.frustumCulled = false;
  deck.visible = false;
  // first of the see-through things, so smoke, leaves and rain against the sky are drawn over it
  deck.renderOrder = -1;
  const deckDay = new THREE.Color(0x8d959f), deckNight = new THREE.Color(0x0c0e13), deckStorm = new THREE.Color(0x4b5159);
  group.add(physical, nightStars, deck);
  // The stock shader leaves the sun disc near 60 000 and the Mie halo around it in the
  // thousands. Under bloom that energy spread over the whole frame, so looking toward
  // the sun washed the screen white. Roll the radiance off softly above 1, keeping hue,
  // so the disc still reads as the brightest thing without flooding the image.
  physical.material.fragmentShader = physical.material.fragmentShader.replace(
    "gl_FragColor = vec4( texColor, 1.0 );",
    `float skyPeak = max( max( texColor.r, texColor.g ), texColor.b );
			if ( skyPeak > 1.0 ) {
				float skyRoom = SKY_MAX - 1.0;
				texColor *= ( 1.0 + skyRoom * ( 1.0 - exp( -( skyPeak - 1.0 ) / skyRoom ) ) ) / skyPeak;
			}
			gl_FragColor = vec4( texColor, 1.0 );`,
  );
  physical.material.defines = { ...physical.material.defines, SKY_MAX: SKY_MAX.toFixed(2) };
  physical.material.needsUpdate = true;
  const uniforms = physical.material.uniforms as Record<string, { value: unknown }>;
  return {
    mesh: group,
    dome: physical,
    deck,
    set({ sunDir, sunColor, night, cloud, storm = 0 }) {
      // Rayleigh is deliberately reduced after sunset: the old gradient kept too
      // much warm daylight in the horizon and made the night captures read as dusk.
      uniforms.turbidity.value = THREE.MathUtils.lerp(8, 2.4, 1 - night);
      // LIGHTING-01: day rayleigh was 1.8 (three.js Sky example default is 1),
      // which blew the daytime sky out to near-white. 1.1 keeps the blue.
      uniforms.rayleigh.value = THREE.MathUtils.lerp(0.035, 1.1, 1 - night);
      uniforms.mieCoefficient.value = THREE.MathUtils.lerp(0.0002, 0.004, 1 - night);
      // a tighter forward lobe would make a smaller, hotter halo; 0.7 keeps the glow soft and narrow
      uniforms.mieDirectionalG.value = THREE.MathUtils.lerp(0.55, 0.7, 1 - night);
      (uniforms.sunPosition.value as THREE.Vector3).copy(sunDir).multiplyScalar(1000);
      // shown from where their fade starts, so they ease in rather than appearing at 20% opacity
      nightStars.visible = night > 0.35;
      (nightStars.material as THREE.PointsMaterial).opacity = THREE.MathUtils.smoothstep(night, 0.35, 0.85) * (1 - Math.min(1, cloud * 1.3));
      deck.visible = cloud > 0.02;
      if (deck.visible) {
        deckMat.opacity = Math.min(1, cloud * 0.94 + storm * 0.06);
        deckMat.color.copy(deckDay).lerp(deckStorm, Math.min(1, storm)).lerp(deckNight, Math.min(1, night * 1.05));
      }
    },
  };
}
