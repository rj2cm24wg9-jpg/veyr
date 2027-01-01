import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { beginScreen, endScreen } from "./shading.ts";
import { createTemporal } from "./temporal.ts";
import type { Gfx } from "./gfx.ts";

/** How a region's light is graded after tone mapping. */
export type Grade = { tint: number; sat: number; contrast: number; vignette: number; bloom: number; lift: number };
export type WeatherGrade = { tint?: number; haze?: number; lift?: number };

export const DEFAULT_GRADE: Grade = { tint: 0xffffff, sat: 1.08, contrast: 1.06, vignette: 0.2, bloom: 0.3, lift: 0 };

/** Per-tier post settings, shared by construction and setLite so the two cannot drift apart. */
const POST_TIERS = {
  // two samples, not four: the resolve pass gathers sixteen sub-pixel positions over time on top of them
  full: { samples: 2, bloomScale: 0.5, sharp: 0.35 },
  lite: { samples: 2, bloomScale: 0.25, sharp: 0.2 },
} as const;

const GradeShader = {
  defines: { PIVOT: "0.40" },
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTint: { value: new THREE.Color(0xffffff) },
    uSat: { value: 1 },
    uContrast: { value: 1 },
    uVignette: { value: 0.3 },
    uLift: { value: 0 },
    uFlash: { value: 0 },
    uFlashColor: { value: new THREE.Color(0xffffff) },
    uTime: { value: 0 },
    uSun: { value: new THREE.Vector2(0.5, 0.5) },
    uRays: { value: 0 },
    uRayColor: { value: new THREE.Color(0xffe2b0) },
    uPx: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
    uSharp: { value: POST_TIERS.full.sharp as number },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    #include <tonemapping_pars_fragment>
    uniform sampler2D tDiffuse; uniform vec3 uTint; uniform float uSat; uniform float uContrast;
    uniform float uVignette; uniform float uLift; uniform float uFlash; uniform vec3 uFlashColor; uniform float uTime;
    uniform vec2 uSun; uniform float uRays; uniform vec3 uRayColor; uniform vec2 uPx; uniform float uSharp;
    varying vec2 vUv;
    vec4 shown(vec3 rgb) { return sRGBTransferOETF(vec4(ACESFilmicToneMapping(rgb), 1.0)); }
    vec4 displaySample(vec2 uv) { return shown(texture2D(tDiffuse, uv).rgb); }
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + uTime) * 43758.5453); }
    void main() {
      vec4 c = displaySample(vUv);
      vec2 d = vUv - 0.5;
      // lens: the faintest colour fringe toward the corners
      float edge = dot(d, d);
      vec2 ca = d * edge * 0.0022;
      c.r = displaySample(vUv - ca).r;
      c.b = displaySample(vUv + ca).b;
      // unsharp mask: put back the crispness bloom and resampling take away
      vec3 blur = (displaySample(vUv + vec2(uPx.x, 0.0)).rgb + displaySample(vUv - vec2(uPx.x, 0.0)).rgb
        + displaySample(vUv + vec2(0.0, uPx.y)).rgb + displaySample(vUv - vec2(0.0, uPx.y)).rgb) * 0.25;
      c.rgb += (c.rgb - blur) * uSharp;
      // light shafts: march toward the sun, gathering whatever bright sky is not hidden.
      // PERF-01: 16 steps, not 22 — the shafts are soft and wide, so the shorter march reads the
      // same while saving six full-res texture taps per pixel on High (Medium/Lite skips rays).
      // They fade with the distance from the sun, and past where nothing is left of them the march is not made.
      float near = 1.0 - smoothstep(0.0, 0.8, length((vUv - uSun) * vec2(1.6, 1.0)));
      if (uRays > 0.004 && near > 0.0) {
        vec2 stepv = (uSun - vUv) / 16.0;
        vec2 p = vUv + stepv * h(vUv * 331.0);
        float acc = 0.0; float w = 1.0;
        for (int i = 0; i < 16; i++) {
          vec3 s = shown(textureLod(tDiffuse, clamp(p, 0.0, 1.0), 0.0).rgb).rgb;
          // only near-white sky (the sun and its glow) feeds the shafts, not ordinary bright blue
          acc += smoothstep(0.86, 1.0, dot(s, vec3(0.2126, 0.7152, 0.0722))) * w;
          w *= 0.95; p += stepv;
        }
        c.rgb += uRayColor * min(acc / 16.0, 0.5) * uRays * near;
      }
      vec3 col = c.rgb * uTint;
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, uSat);
      // painterly shadows: open the toe a little so shade reads as cool colour, never as black. The light itself now
      // keeps shade dark against sun (look/daylight.ts), so the grade only has to stop it from closing up.
      float sh = 1.0 - smoothstep(0.0, 0.42, l);
      col += vec3(0.024, 0.021, 0.034) * sh * sh + col * sh * 0.08;
      // the pivot is where the land sits in the picture: contrast parts light from shade instead of darkening both
      // in the dark the same step taken off every channel would turn olive into emerald: there the tone moves, not the hue
      float l1 = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 kept = col * max(0.0, (l1 - PIVOT) * uContrast + PIVOT) / max(l1, 0.001);
      col = mix((col - PIVOT) * uContrast + PIVOT, kept, 0.8 * (1.0 - smoothstep(0.15, 0.5, l1))) + uLift;
      // split tone: cool the shadows a touch, warm the highlights
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col += mix(vec3(0.004, -0.01, 0.018), vec3(0.018, 0.008, -0.016), smoothstep(0.15, 0.85, lum));
      float v = 1.0 - smoothstep(0.2, 0.85, length(d * vec2(1.15, 1.0)));
      col *= mix(1.0 - uVignette, 1.0, v);
      col = mix(col, uFlashColor, uFlash * (1.0 - v * 0.6));
      col += (h(vUv * 917.0) - 0.5) * 0.012;
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }`,
};

/** How dark a contact shadow gets, and how far screen-space reflections replace the environment map. */
const CONTACT = 0.72;
const REFLECTION = 0.9;

/**
 * Contact shading, faded out where its reach shrinks to a pixel or two: past that it finds only its own rounding, which
 * lay over distant hills in level dark bands. Counted in pixels, so a sharper picture keeps its shade further out.
 */
export const AO_OUTPUT =
  "vec4(vec3(mix(1., ao, smoothstep(1.2, 3., radius * resolution.y * .5 * cameraProjectionMatrix[1][1] / - viewPos.z))), 1.)";

/** Sky brightness (linear) from which it starts to glow, and at which it glows in full. The sun disc is 4 (sky.ts). */
export const SKY_GLOW = [1.6, 3.4] as const;
/** How much of it is then taken: the halo around the sun is wide, and in full it still whites out the view into the light. */
export const SKY_GLOW_SHARE = 0.22;
export const BLOOM_SOURCE = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform sampler2D tDepth;
  uniform float luminosityThreshold;
  uniform float smoothWidth;
  uniform float uDay;
  varying vec2 vUv;
  void main() {
    vec4 texel = texture2D( tDiffuse, vUv );
    float v = luminance( texel.xyz );
    float k = smoothstep( luminosityThreshold, luminosityThreshold + smoothWidth, v );
    // this pass is drawn small, so its colour is an average and one depth sample is not: with leaves against the sky a
    // single tap would flip from frame to frame. Any sky nearby makes it sky
    vec2 px = 1.5 / vec2( textureSize( tDepth, 0 ) );
    float far = max( max( texture2D( tDepth, vUv + px ).r, texture2D( tDepth, vUv - px ).r ),
      max( texture2D( tDepth, vUv + vec2( px.x, - px.y ) ).r, texture2D( tDepth, vUv + vec2( - px.x, px.y ) ).r ) );
    if ( far >= 1.0 ) k = mix( k, ${SKY_GLOW_SHARE.toFixed(2)} * smoothstep( ${SKY_GLOW[0].toFixed(2)}, ${SKY_GLOW[1].toFixed(2)}, v ), uDay );
    gl_FragColor = vec4( texel.rgb * k, k );
  }`;

/**
 * Medium: bloom, tone mapping, colour grade, vignette and a soft damage flash.
 * High adds ambient occlusion, velocity, temporal anti-aliasing and motion blur, and hands the resolved picture back to
 * the next frame's materials for contact shadows and reflections (engine/temporal.ts, engine/shading.ts).
 */
export function createPost(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }));
  // the scene is drawn once into its own multisampled target, whose depth feeds the ambient occlusion
  const depth = new THREE.DepthTexture(1, 1);
  const sceneRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: POST_TIERS.full.samples, depthTexture: depth });
  const overlayRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  const input = new ShaderPass(new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: sceneRT.texture } },
    vertexShader: GradeShader.vertexShader,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      varying vec2 vUv;
      float finiteRGB(float c) {
        return c >= 0.0 && c <= 65504.0 ? c : 0.0;
      }
      void main() {
        vec3 c = texture2D(tDiffuse, vUv).rgb;
        gl_FragColor = vec4(finiteRGB(c.r), finiteRGB(c.g), finiteRGB(c.b), 1.0);
      }`,
    depthTest: false,
    depthWrite: false,
  }), "");
  const renderInput = input.render.bind(input);
  input.render = (r, write, read, dt, masked) => renderInput(r, input.needsSwap ? write : read, read, dt, masked);
  composer.addPass(input);
  const ao = new GTAOPass(scene, camera, 1, 1);
  ao.setGBuffer(depth);
  ao.updateGtaoMaterial({ radius: 0.55, distanceExponent: 1.4, thickness: 1.2, scale: 1.15, samples: 12, distanceFallOff: 1, screenSpaceRadius: false });
  ao.gtaoMaterial.defines.FRAGMENT_OUTPUT = AO_OUTPUT;
  ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 8 });
  ao.blendIntensity = 0.85;
  composer.addPass(ao);
  const temporal = createTemporal(scene, camera, depth);
  for (const pass of [temporal.velocity, temporal.resolve, temporal.shutter]) composer.addPass(pass);
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), DEFAULT_GRADE.bloom, 0.55, 0.95);
  // The stock filter passes a bright pixel on whole. Under an open noon sky that is half the picture, and the wide
  // blurs spread it into a white veil over the land. Lamps and fires still glow as they did; the sky itself (nothing
  // was drawn there, so its depth is clear) glows only where the sun and its halo are. After dark the sky is no
  // longer bright, and flames, sparks and the moon stand against it, so the rule goes with the daylight.
  bloom.materialHighPassFilter.uniforms.tDepth = { value: depth };
  const uDay = (bloom.materialHighPassFilter.uniforms.uDay = { value: 0 });
  bloom.materialHighPassFilter.fragmentShader = BLOOM_SOURCE;
  composer.addPass(bloom);
  const grade = new ShaderPass(GradeShader);
  grade.material.toneMapped = false;
  grade.needsSwap = false;
  composer.addPass(grade);
  const u = grade.uniforms as typeof GradeShader.uniforms;
  const target = { ...DEFAULT_GRADE };
  const tint = new THREE.Color();
  let flash = 0;
  let settle = false;
  let rays = 0;
  let bloomScale: number = POST_TIERS.full.bloomScale;
  /** what the player has switched on, within what the tier can draw */
  let parts: Pick<Gfx, "ao" | "reflections" | "shafts" | "bloom"> = { ao: 1, reflections: true, shafts: true, bloom: true };
  let overlay: ((color: THREE.Texture, depth: THREE.DepthTexture, camera: THREE.Camera, target: THREE.WebGLRenderTarget) => boolean) | null = null;
  let weather: WeatherGrade = {};
  return {
    enabled: false,
    /** the composer's passes in order, named for the per-pass counter (engine/perfhud.ts) */
    passes: (): [string, object][] => [
      ["input", input], ["gtao", ao], ["velocity", temporal.velocity], ["taa", temporal.resolve], ["motion", temporal.shutter], ["bloom", bloom], ["grade", grade],
    ],
    /** Medium runs a lighter chain: quarter-res bloom, no light shafts, no ambient occlusion, nothing kept between frames. */
    setLite(lite: boolean) {
      const tier = lite ? POST_TIERS.lite : POST_TIERS.full;
      const samples = tier.samples;
      if (sceneRT.samples !== samples) {
        sceneRT.dispose();
        sceneRT.samples = samples;
      }
      if (lite && !this.lite) {
        composer.writeBuffer.dispose();
        temporal.release();
      }
      ao.enabled = !lite && parts.ao > 0;
      temporal.velocity.enabled = temporal.resolve.enabled = temporal.shutter.enabled = !lite;
      temporal.cut();
      input.needsSwap = !lite;
      bloomScale = tier.bloomScale;
      u.uSharp.value = tier.sharp;
      this.lite = lite;
    },
    lite: false,
    /** Single effects the player switched on or off. Call `setSize` afterwards: fine ambient occlusion is drawn larger. */
    setParts(p: typeof parts) {
      parts = p;
      ao.enabled = !this.lite && p.ao > 0;
      ao.updateGtaoMaterial({ samples: p.ao > 1 ? 16 : 12 });
      bloom.enabled = p.bloom;
    },
    /** The camera jumped: do not blend the old place into the new one. */
    cut: () => temporal.cut(),
    /** 0 (off) to 1; High only. */
    setMotionBlur: (amount: number) => temporal.setMotionBlur(amount),
    /** Where the sun is on screen (0..1) and how strongly its shafts should show. */
    setSun(x: number, y: number, strength: number, color: THREE.Color) {
      u.uSun.value.set(x, y);
      u.uRayColor.value.copy(color);
      rays = this.lite || !parts.shafts ? 0 : strength;
    },
    /** 0 (night, or under a roof) to 1: by day the open sky is not a lamp. */
    setDaylight(k: number) {
      uDay.value = k;
    },
    setSize(w: number, h: number, pr: number) {
      composer.setPixelRatio(pr);
      composer.setSize(w, h);
      bloom.setSize(Math.max(1, Math.floor(w * pr * bloomScale * 2)), Math.max(1, Math.floor(h * pr * bloomScale * 2)));
      sceneRT.setSize(Math.floor(w * pr), Math.floor(h * pr));
      overlayRT.setSize(Math.floor(w * pr), Math.floor(h * pr));
      temporal.setSize(Math.floor(w * pr), Math.floor(h * pr));
      const fine = parts.ao > 1 ? 0.75 : 0.5;
      ao.setSize(Math.floor(w * pr * fine), Math.floor(h * pr * fine));
      u.uPx.value.set(1 / (w * pr), 1 / (h * pr));
    },
    setOverlay(fn: typeof overlay) {
      overlay = fn;
    },
    setGrade(g: Grade) {
      Object.assign(target, g);
    },
    /** Batch 4 hook: grade-only weather response; precipitation rules belong to Batch 7. */
    setWeatherGrade(g: WeatherGrade) {
      weather = g;
    },
    /** Take the grade at once on the next frame instead of easing to it (the clock was moved behind a black screen). */
    settleGrade() {
      settle = true;
    },
    flash(color: number, amount: number) {
      u.uFlashColor.value.setHex(color);
      flash = Math.max(flash, amount);
    },
    render(dt: number) {
      const k = settle ? 1 : Math.min(1, dt * 1.5);
      settle = false;
      u.uTint.value.lerp(tint.setHex(weather.tint ?? target.tint, THREE.LinearSRGBColorSpace), k); // a tint of the finished picture, so its plain values
      u.uSat.value += (target.sat - u.uSat.value) * k;
      u.uContrast.value += (target.contrast - u.uContrast.value) * k;
      u.uVignette.value += (target.vignette - u.uVignette.value) * k;
      u.uLift.value += ((weather.lift ?? target.lift) - u.uLift.value) * k;
      bloom.strength += (target.bloom - bloom.strength) * k;
      flash = Math.max(0, flash - dt * 2.5);
      u.uFlash.value = flash;
      u.uRays.value += (rays - u.uRays.value) * Math.min(1, dt * 3);
      u.uTime.value = (u.uTime.value + dt) % 100;
      const full = !this.lite;
      if (full) temporal.begin(dt);
      try {
        renderer.setRenderTarget(sceneRT);
        if (full && temporal.ready) beginScreen(renderer, temporal.history, CONTACT, parts.reflections ? REFLECTION : 0);
        renderer.render(scene, camera);
        endScreen();
        input.uniforms.tDiffuse.value = sceneRT.texture;
        if (overlay?.(sceneRT.texture, depth, camera, overlayRT)) {
          input.uniforms.tDiffuse.value = overlayRT.texture;
        }
        renderer.setRenderTarget(null);
        composer.render(dt);
      } finally {
        endScreen();
        temporal.end();
      }
    },
  };
}

/** Each region's look: warm Hearthfen, gilded Kingdom, cold green Mire, iron-grey Keep, ash-white Wasteland. */
export const ZONE_GRADES: Record<string, Grade> = {
  over: { tint: 0xfff4e4, sat: 1.12, contrast: 1.12, vignette: 0.18, bloom: 0.3, lift: 0 },
  castle: { tint: 0xffe8d0, sat: 1.1, contrast: 1.1, vignette: 0.25, bloom: 0.45, lift: 0 },
  kingdom: { tint: 0xfff0d8, sat: 1.1, contrast: 1.05, vignette: 0.17, bloom: 0.32, lift: 0.005 },
  hunt: { tint: 0xeef4e0, sat: 1.0, contrast: 1.08, vignette: 0.23, bloom: 0.25, lift: 0 },
  kennel: { tint: 0xffe6d0, sat: 1.02, contrast: 1.1, vignette: 0.26, bloom: 0.4, lift: 0 },
  mire: { tint: 0xdff0dc, sat: 0.86, contrast: 1.1, vignette: 0.28, bloom: 0.35, lift: 0.01 },
  keep: { tint: 0xe4e8f0, sat: 0.82, contrast: 1.14, vignette: 0.29, bloom: 0.3, lift: 0 },
  waste: { tint: 0xece8e4, sat: 0.8, contrast: 1.2, vignette: 0.27, bloom: 0.2, lift: 0 },
  burger: { tint: 0xfff0d4, sat: 1.18, contrast: 1.05, vignette: 0.16, bloom: 0.32, lift: 0.005 },
  citadel: { tint: 0xd8e0f4, sat: 0.7, contrast: 1.18, vignette: 0.33, bloom: 0.55, lift: 0 },
};
