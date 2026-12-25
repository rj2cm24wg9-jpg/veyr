import * as THREE from "three";

/**
 * The Painted Dusk half of the sky: one gradient dome (dusk warmth, violet shade, moon, thin cloud,
 * star river) and one Points cloud of stars. Two draw calls after sunset, none by day.
 */

/** Where the moon hangs: low enough to sit in a third-person frame, just left of north. */
export const MOON_DIR = new THREE.Vector3(0.21, 0.31, 0.93).normalize();
/** the silver the water mirrors back from that moon */
export const MOON_GLINT = new THREE.Color(0.32, 0.4, 0.62);

const color = (hex: number) => ({ value: new THREE.Color(hex) });

export function buildDome() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uAlpha: { value: 0 },
      uDusk: { value: 0 },
      uMoon: { value: 0 },
      uRiver: { value: 0 },
      uCloud: { value: 0 },
      uTime: { value: 0 },
      uExposure: { value: 1 },
      uSun: { value: new THREE.Vector3(0, 0, 1) },
      /** sunLook(): radius, ember, seen, glow */
      uDisc: { value: new THREE.Vector4() },
      uSunAt: { value: new THREE.Vector3(0, 0, 1) },
      uMoonDir: { value: MOON_DIR },
      uPhase: { value: Math.PI },
      uHaze: color(0x141c30),
      // display colours: the shader undoes the tone curve so these reach the screen as written
      uNightTop: color(0x0d1434),
      uNightMid: color(0x1e2a57),
      uNightLow: color(0x3d4672),
      uDuskTop: color(0x2f2e62),
      uDuskMid: color(0x7d567e),
      uDuskWarm: color(0xf09a55),
      uDuskCool: color(0x6b5a8c),
      // the late afternoon, before the rose comes
      uGoldTop: color(0xac9450),
      uGoldMid: color(0xeec232),
      uGoldWarm: color(0xffd628),
      uGoldCool: color(0xb89472),
      // sunrise is the same sky in rose and cooler violet, so morning does not read as evening
      uDawn: { value: 0 },
      uDawnTop: color(0x5a6aa8),
      uDawnMid: color(0xc4829a),
      uDawnWarm: color(0xffb98a),
      uDawnCool: color(0x8a78a8),
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uPhase, uAlpha, uDusk, uDawn, uMoon, uRiver, uCloud, uTime, uExposure;
      uniform vec3 uDawnTop, uDawnMid, uDawnWarm, uDawnCool, uGoldTop, uGoldMid, uGoldWarm, uGoldCool;
      uniform vec3 uSun, uMoonDir, uHaze, uNightTop, uNightMid, uNightLow, uDuskTop, uDuskMid, uDuskWarm, uDuskCool;
      uniform vec4 uDisc;
      uniform vec3 uSunAt;
      varying vec3 vDir;

      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y);
      }
      float fbm(vec2 p) { return noise(p) * 0.55 + noise(p * 2.13 + 7.1) * 0.3 + noise(p * 4.37 + 3.7) * 0.15; }

      // inverse of the ACES fit three applies (RRT+ODT), per channel
      vec3 untone(vec3 d) {
        d = clamp(d, 0.0, 0.92);
        vec3 a = 1.0 - 0.983729 * d;
        vec3 b = 0.0245786 - 0.4329510 * d;
        vec3 c = -(0.000090537 + 0.238081 * d);
        return (-b + sqrt(b * b - 4.0 * a * c)) / (2.0 * a) * 0.6 / max(uExposure, 0.2);
      }

      void main() {
        vec3 dir = normalize(vDir);
        float y = max(dir.y, 0.0);
        float toSun = max(dot(normalize(dir.xz + 1e-5), normalize(uSun.xz + 1e-5)) * 0.5 + 0.5, 0.0); // a hair below 0 has no power, and would leave a black speck

        vec3 night = mix(mix(uNightLow, uNightMid, smoothstep(0.02, 0.24, y)), uNightTop, smoothstep(0.2, 0.75, y));
        // evening starts gold and deepens to rose and violet as the gradient closes over the day sky
        float gold = (1.0 - uDawn) * (1.0 - smoothstep(0.6, 0.86, uAlpha));
        vec3 low = mix(mix(mix(uDuskCool, uGoldCool, gold), uDawnCool, uDawn), mix(mix(uDuskWarm, uGoldWarm, gold), uDawnWarm, uDawn), pow(toSun, 2.2));
        // trees and roofs hide the horizon from the village, so both ends of the day reach up past them
        vec3 mid = mix(mix(uDuskMid, uGoldMid, gold), uDawnMid, uDawn);
        vec3 top = mix(mix(uDuskTop, uGoldTop, gold), uDawnTop, uDawn);
        vec3 dusk = mix(mix(low, mid, smoothstep(0.03, 0.42, y)), top, smoothstep(0.45, 0.95, y));
        // while it is gold the painted sky covers more of the blue than the hour would, most toward the sun
        float hold = gold * smoothstep(0.08, 0.4, uAlpha);
        vec3 col = mix(night, dusk, max(uDusk, hold));

        // the sun going down, inside its warm corner
        float s = max(dot(dir, uSun), 0.0);
        col += uDusk * vec3(0.55, 0.26, 0.07) * pow(s, 12.0);

        // thin painted cloud: copper-lit toward the sunset, slate at night
        vec2 plane = dir.xz / (y + 0.16);
        float wisp = smoothstep(0.52, 0.82, fbm(plane * vec2(0.55, 1.5) + vec2(uTime * 0.006, 0.0)));
        wisp *= smoothstep(0.03, 0.12, y) * (1.0 - smoothstep(0.3, 0.62, y)) * (1.0 - uCloud);
        vec3 wispCol = mix(vec3(0.075, 0.09, 0.17), mix(vec3(0.24, 0.12, 0.2), vec3(0.85, 0.33, 0.13), toSun * toSun), uDusk);
        col = mix(col, wispCol, wisp * 0.6);

        // the star river, a soft band across the night
        float band = 1.0 - smoothstep(0.0, 0.32, abs(dot(dir, normalize(vec3(0.72, 0.38, -0.58)))));
        col += uRiver * band * smoothstep(0.05, 0.3, y) * fbm(dir.xz * 7.0 + dir.y * 5.0) * vec3(0.045, 0.05, 0.085);

        // moon: bone disc with soft seas and a cool halo
        vec3 right = normalize(cross(uMoonDir, vec3(0.0, 1.0, 0.0)));
        vec3 up = cross(right, uMoonDir);
        vec2 m = vec2(dot(dir, right), dot(dir, up)) / 0.044;
        float facing = step(0.0, dot(dir, uMoonDir));
        float r = length(m);
        float disc = facing * (1.0 - smoothstep(0.94, 1.04, r));
        float away = acos(clamp(dot(dir, uMoonDir), -1.0, 1.0));
        // the face is a ball lit from the side: the terminator waxes from the right and wanes to the left
        float lit = (1.0 - cos(uPhase)) * 0.5;
        vec3 ball = vec3(m, sqrt(max(1.0 - r * r, 0.0)));
        float day = smoothstep(-0.06, 0.12, dot(ball, vec3(sin(uPhase), 0.0, -cos(uPhase))));
        col += uMoon * lit * (vec3(0.11, 0.14, 0.24) * exp(-away * 22.0) + vec3(0.03, 0.045, 0.1) * exp(-away * 5.0));
        float sea = smoothstep(0.42, 0.72, fbm(m * 2.1 + 4.0));
        float shade = smoothstep(0.55, 1.5, length(m - vec2(-0.55, 0.3)));
        vec3 face = mix(vec3(0.86, 0.83, 0.72), vec3(0.5, 0.52, 0.56), sea * 0.75) * (1.0 - 0.45 * shade);
        // the unlit part keeps a faint earthshine, so a thin moon still reads as round
        face = mix(col + vec3(0.035, 0.04, 0.06), face, day);
        col = mix(col, face, disc * uMoon * (1.0 - wisp * 0.5));

        // the horizon melts into the same air the distant trees fade to
        vec3 lin = mix(uHaze, untone(col), smoothstep(0.0, 0.13, dir.y));
        float alpha = max(uAlpha, hold * mix(0.5, 0.95, toSun));

        // a warm band at the sun's own height, so the light in the sky goes down with it
        float lift = dir.y - max(uSunAt.y, 0.0);
        float band2 = uDisc.w * exp(-lift * lift * 90.0) * pow(toSun, 10.0) * smoothstep(-0.02, 0.02, dir.y);
        vec3 glow = mix(vec3(1.0, 0.82, 0.42), vec3(1.0, 0.45, 0.18), uDisc.y);
        lin = mix(lin, untone(glow), band2 * 0.55);
        alpha = max(alpha, band2 * 0.6);

        // the sun itself, over the haze so that it sets on the horizon line; flattened a little as it lands
        vec3 across = normalize(cross(uSunAt, vec3(0.0, 1.0, 0.0)));
        vec2 q = vec2(dot(dir, across), dot(dir, cross(across, uSunAt)) * (1.0 + 0.2 * uDisc.y)) / uDisc.x;
        float sunR = length(q);
        float front = step(0.0, dot(dir, uSunAt)) * smoothstep(-0.008, 0.008, dir.y) * uDisc.z;
        float disc2 = front * (1.0 - smoothstep(0.9, 1.05, sunR));
        float halo = front * exp(-max(sunR - 1.0, 0.0) * 1.6);
        vec3 coin = mix(vec3(1.0, 0.9, 0.5), vec3(1.0, 0.46, 0.16), uDisc.y);
        lin = mix(lin, untone(glow), halo * 0.35);
        lin = mix(lin, untone(coin) * 1.25, disc2);
        gl_FragColor = vec4(lin, max(alpha, max(disc2, halo * 0.6)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(800, 24, 12), mat);
  mesh.name = "dusk-dome";
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = -3;
  return { mesh, uniforms: mat.uniforms };
}

/**
 * The cloud deck: the same grey cover as before, now with painted billows, and at sunset and sunrise
 * a low underlight toward the sun. One draw call, only while there is cloud.
 */
export function buildDeck() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uColor: color(0x8a929c),
      uGlow: color(0x000000),
      uSun: { value: new THREE.Vector3(0, 0, 1) },
      uOpacity: { value: 0 },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor, uGlow, uSun;
      uniform float uOpacity, uTime;
      varying vec3 vDir;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y);
      }
      float fbm(vec2 p) { return noise(p) * 0.55 + noise(p * 2.13 + 7.1) * 0.3 + noise(p * 4.37 + 3.7) * 0.15; }
      void main() {
        vec3 dir = normalize(vDir);
        float y = max(dir.y, 0.0);
        float n = fbm(dir.xz / (y + 0.22) * vec2(1.1, 1.8) + vec2(uTime * 0.012, 0.0));
        float toSun = dot(normalize(dir.xz + 1e-5), normalize(uSun.xz + 1e-5)) * 0.5 + 0.5;
        vec3 col = uColor * (0.62 + 0.76 * n);
        col += uGlow * (1.0 - smoothstep(0.04, 0.55, y)) * (0.15 + 0.85 * toSun * toSun) * smoothstep(0.3, 0.75, n);
        gl_FragColor = vec4(col, uOpacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(820, 16, 8), mat);
  mesh.name = "cloud-deck";
  mesh.frustumCulled = false;
  mesh.visible = false;
  // first of the see-through things, so smoke, leaves and rain against the sky are drawn over it
  mesh.renderOrder = -1;
  return { mesh, uniforms: mat.uniforms };
}

export function buildStars(count = 900) {
  const position = new Float32Array(count * 3);
  const tint = new Float32Array(count * 3);
  const star = new Float32Array(count * 2); // size in CSS pixels, twinkle phase
  let s = 0x6d2b79f5;
  const random = () => {
    s = Math.imul(s ^ (s >>> 15), 1 | s);
    s = (s + Math.imul(s ^ (s >>> 7), 61 | s)) ^ s;
    return ((s ^ (s >>> 14)) >>> 0) / 4294967296;
  };
  const river = new THREE.Vector3(0.72, 0.38, -0.58).normalize();
  const v = new THREE.Vector3();
  const c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const a = random() * Math.PI * 2;
    const y = random() * 2 - 1;
    v.set(Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y));
    // every other star is drawn in toward the river, so the band is denser than the rest of the sky
    if (i % 2) v.addScaledVector(river, -v.dot(river) * (0.75 + random() * 0.25)).normalize();
    v.y = Math.abs(v.y) * 0.94 + 0.06;
    v.normalize().multiplyScalar(780).toArray(position, i * 3);
    const bright = Math.pow(random(), 4);
    const warm = random();
    c.setHex(warm > 0.86 ? 0xffd6a0 : warm > 0.45 ? 0xdfe8ff : 0xaec4ff).multiplyScalar(0.3 + bright * 1.5);
    c.toArray(tint, i * 3);
    star[i * 2] = 1.3 + bright * 2.6;
    star[i * 2 + 1] = random() * Math.PI * 2;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geo.setAttribute("tint", new THREE.BufferAttribute(tint, 3));
  geo.setAttribute("star", new THREE.BufferAttribute(star, 2));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uAlpha: { value: 0 }, uTime: { value: 0 }, uPx: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec3 tint; attribute vec2 star; uniform float uTime, uPx, uAlpha; varying vec3 vC; varying float vOut;
      void main() {
        // stars come out one by one: the brightest while the west is still warm, the faint crowd at full dark
        float bright = clamp((star.x - 1.3) / 2.6, 0.0, 1.0);
        float due = 0.75 * (1.0 - sqrt(bright)) * (0.45 + 0.55 * fract(star.y * 3.7));
        vOut = smoothstep(due, due + 0.2, uAlpha);
        float twinkle = 0.8 + 0.2 * sin(uTime * (1.2 + fract(star.y) * 2.0) + star.y);
        vC = tint * twinkle;
        // and the first of them stand out, larger than they will look among the rest
        gl_PointSize = star.x * uPx * (1.0 + 0.9 * bright * (1.0 - uAlpha));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vC; varying float vOut;
      void main() {
        float a = 1.0 - smoothstep(0.35, 1.0, length(gl_PointCoord - 0.5) * 2.0);
        gl_FragColor = vec4(vC, a * vOut);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Points(geo, mat);
  mesh.name = "stars";
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = -2;
  mesh.onBeforeRender = (renderer) => { mat.uniforms.uPx.value = renderer.getPixelRatio(); };
  return { mesh, uniforms: mat.uniforms };
}
