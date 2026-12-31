import * as THREE from "three";
import { Sky as PhysicalSky } from "three/examples/jsm/objects/Sky.js";
import { tag } from "./tag";
import { buildDeck, buildDome, buildStars } from "./sky-dusk.ts";
import { skyPhase, sunLook, underlight } from "./sky-phase.ts";

/** Physical atmosphere by day; the Painted Dusk dome, moon and stars (sky-dusk.ts) take over as the sun goes down. */
export type Sky = {
  mesh: THREE.Group;
  /** the physical sky dome and the cloud deck, for rendering the sky into the environment light (engine/ibl.ts) */
  dome: THREE.Mesh;
  deck: THREE.Mesh;
  set: (o: { sunDir: THREE.Vector3; sunColor: THREE.Color; night: number; time: number; cloud: number; storm?: number; haze?: THREE.Color; exposure?: number; morning?: boolean; moonAngle?: number; bare?: boolean }) => void;
};

/** Brightest value the sky may write (linear, before exposure); the sun disc sits here. */
const SKY_MAX = 4.0;

export function buildSky(): Sky {
  const physical = new PhysicalSky();
  physical.scale.setScalar(450);
  physical.name = "physical-sky";
  physical.frustumCulled = false;
  // it stands at the far plane (z = w) and writes no depth: drawn after everything solid, only the sky that shows is shaded
  physical.renderOrder = 1000;
  const dome = buildDome();
  const nightStars = buildStars();
  const group = tag(new THREE.Group(), "sky", "shared");
  group.name = "sky";
  // WEATHER-01: the cloud deck. The physical sky has no notion of cover, so an overcast sky is a grey
  // shell drawn over it (and over the stars); it is not drawn at all under a clear sky.
  const clouds = buildDeck(), deck = clouds.mesh;
  const deckDay = new THREE.Color(0x8d959f), deckNight = new THREE.Color(0x0c0e13), deckStorm = new THREE.Color(0x4b5159);
  const deckViolet = new THREE.Color(0x4a3f66), glowDusk = new THREE.Color(0.85, 0.3, 0.09), glowDawn = new THREE.Color(0.8, 0.34, 0.28);
  group.add(physical, dome.mesh, nightStars.mesh, deck);
  // The stock shader leaves the sun disc near 60 000 and the Mie halo around it in the
  // thousands. Under bloom that energy spread over the whole frame, so looking toward
  // the sun washed the screen white. Roll the radiance off softly above 1, keeping hue,
  // so the disc still reads as the brightest thing without flooding the image.
  physical.material.fragmentShader = physical.material.fragmentShader.replace(
    "gl_FragColor = vec4( texColor, 1.0 );",
    `float skyPeak = max( max( texColor.r, texColor.g ), texColor.b );
			// the haze round the sun rolls off early and warms, or the whole view into the light is white; the disc alone goes on up
			float skyFrom = 0.6, skyRoom = mix( 1.1, SKY_MAX - skyFrom, smoothstep( 60.0, 600.0, skyPeak ) );
			if ( skyPeak > skyFrom ) {
				float skyOver = 1.0 - exp( -( skyPeak - skyFrom ) / ( skyRoom * 2.0 ) );
				texColor *= ( skyFrom + skyRoom * skyOver ) / skyPeak;
				texColor *= mix( vec3( 1.0 ), vec3( 1.05, 0.97, 0.8 ), skyOver * 0.9 );
			}
			gl_FragColor = vec4( texColor * uDim, 1.0 );`,
  ).replace("uniform float mieDirectionalG;", "uniform float mieDirectionalG;\n\t\tuniform float uDim;");
  (physical.material.uniforms as Record<string, { value: unknown }>).uDim = { value: 1 };
  physical.material.defines = { ...physical.material.defines, SKY_MAX: SKY_MAX.toFixed(2) };
  physical.material.needsUpdate = true;
  const uniforms = physical.material.uniforms as Record<string, { value: unknown }>;
  return {
    mesh: group,
    dome: physical,
    deck,
    set({ sunDir, night, time, cloud, storm = 0, haze, exposure = 1, morning = false, moonAngle = Math.PI, bare = false }) {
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
      // the lens opens for the land (look/daylight.ts); the sky was already bright enough, so it gives most of that back
      uniforms.uDim.value = Math.min(1, exposure ** -0.85);
      uniforms.cloudCoverage.value = bare ? 0 : 0.4; // three's own flat clouds stand in where look/clouds.ts draws none
      const phase = skyPhase(night, cloud, morning);
      // hidden by day, so daylight costs no extra draw
      dome.mesh.visible = phase.dome > 0.005;
      // once the dome is opaque the atmosphere under it cannot be seen, so it is not drawn
      physical.visible = phase.dome < 0.999;
      if (dome.mesh.visible) {
        const u = dome.uniforms;
        u.uAlpha.value = phase.dome;
        u.uDusk.value = phase.dusk;
        u.uDawn.value = morning ? 1 : 0;
        u.uPhase.value = moonAngle;
        u.uMoon.value = phase.moon;
        u.uRiver.value = phase.stars;
        u.uCloud.value = Math.min(1, cloud);
        u.uTime.value = time;
        u.uExposure.value = exposure;
        (u.uSun.value as THREE.Vector3).copy(sunDir);
        const disc = sunLook(sunDir.y, cloud);
        (u.uDisc.value as THREE.Vector4).set(disc.radius, disc.ember, disc.seen, disc.glow);
        const flat = Math.sqrt((1 - disc.height * disc.height) / Math.max(1e-6, sunDir.x * sunDir.x + sunDir.z * sunDir.z));
        (u.uSunAt.value as THREE.Vector3).set(sunDir.x * flat, disc.height, sunDir.z * flat);
        if (haze) (u.uHaze.value as THREE.Color).copy(haze);
      }
      nightStars.mesh.visible = phase.stars > 0.01;
      nightStars.uniforms.uAlpha.value = phase.stars;
      nightStars.uniforms.uTime.value = time;
      deck.visible = cloud > 0.02;
      if (deck.visible) {
        const u = clouds.uniforms, low = underlight(night, storm);
        u.uOpacity.value = Math.min(1, cloud * 0.94 + storm * 0.06);
        u.uTime.value = time;
        (u.uSun.value as THREE.Vector3).copy(sunDir);
        (u.uColor.value as THREE.Color).copy(deckDay).lerp(deckStorm, Math.min(1, storm)).lerp(deckNight, Math.min(1, night * 1.05)).lerp(deckViolet, phase.dusk * 0.55);
        (u.uGlow.value as THREE.Color).copy(morning ? glowDawn : glowDusk).multiplyScalar(low);
      }
    },
  };
}
