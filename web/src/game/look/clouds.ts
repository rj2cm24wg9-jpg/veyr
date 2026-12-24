import * as THREE from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { CLOUD_MAP, CLOUD_SKY, showClouds } from "../engine/shading.ts";

/**
 * Fair-weather clouds and the shade they drag across the land (the "Clouds" setting, Medium and above).
 *
 * One tiling map of noise is drawn on the graphics card at the start. The sky reads it to shape the clouds, and every lit
 * material reads it along the sun's rays to know whether it stands under one (engine/shading.ts), so a cloud that crosses
 * the sun darkens the ground you are standing on. "Lit" is a single sheet with light and relief; "Rich" walks through it.
 * Bad weather's grey deck (engine/sky-dusk.ts) is drawn over these, and the painted night sky under them.
 */

/** Metres across one repeat of the map, and how high the clouds float. */
export const CLOUD_TILE = 2300;
export const CLOUD_HEIGHT = 540;
/** The noise at which cloud begins and is thickest, at the given share of sky covered. */
export function cloudEdge(cover: number): [number, number] {
  const lo = 0.82 - 0.5 * cover;
  return [lo, lo + 0.17];
}
/** How clouded a fair sky is, 0 to 1: it drifts over the hours of the world's clock, so everyone in a realm sees the same. */
export function skyMood(hours: number) {
  return 0.5 + 0.3 * Math.sin(hours * 0.31) + 0.2 * Math.sin(hours * 0.83 + 2);
}
/** How dark a cloud's shade is: none at night, under a grey sky, or from a sun so low that one shade would cover a valley. */
export function cloudShade(sunY: number, dayK: number, overcast: number) {
  const t = Math.min(1, Math.max(0, (sunY - 0.12) / 0.2));
  return 0.62 * t * t * (3 - 2 * t) * dayK * Math.max(0, 1 - overcast * 1.4);
}

const NOISE = /* glsl */ `
varying vec2 vUv;
vec2 hash2( vec2 p, float n ) {
	p = mod( p, n );
	return fract( sin( vec2( dot( p, vec2( 127.1, 311.7 ) ), dot( p, vec2( 269.5, 183.3 ) ) ) ) * 43758.5453 );
}
float grad( vec2 p, float n ) {
	vec2 i = floor( p ), f = fract( p ), u = f * f * f * ( f * ( f * 6.0 - 15.0 ) + 10.0 );
	#define G( o ) dot( hash2( i + o, n ) * 2.0 - 1.0, f - o )
	return mix( mix( G( vec2( 0.0 ) ), G( vec2( 1.0, 0.0 ) ), u.x ), mix( G( vec2( 0.0, 1.0 ) ), G( vec2( 1.0 ) ), u.x ), u.y );
}
// round heads packed together: what makes a cloud read as a heap and not as smoke
float heads( vec2 p, float n ) {
	vec2 i = floor( p ), f = fract( p );
	float d = 1.0;
	for ( int y = -1; y <= 1; y ++ ) for ( int x = -1; x <= 1; x ++ ) {
		vec2 g = vec2( x, y );
		d = min( d, length( g + hash2( i + g, n ) - f ) );
	}
	return 1.0 - d;
}
float soft( vec2 p, float n ) {
	float s = 0.0, a = 0.5;
	for ( int o = 0; o < 4; o ++ ) { s += a * grad( p * n, n ); a *= 0.5; n *= 2.0; }
	return s;
}
void main() {
	vec2 warp = vec2( soft( vUv + 0.31, 6.0 ), soft( vUv + 0.77, 6.0 ) ) * 0.035;
	vec2 p = vUv + warp;
	float big = heads( p * 7.0, 7.0 ) * 0.56 + heads( p * 15.0, 15.0 ) * 0.29 + heads( p * 31.0, 31.0 ) * 0.15;
	float land = soft( vUv + 0.13, 3.0 ) * 1.5 + 0.5; // where the sky is busy and where it is open
	float fine = heads( vUv * 24.0, 24.0 ) * 0.55 + heads( vUv * 53.0, 53.0 ) * 0.3 + heads( vUv * 111.0, 111.0 ) * 0.15;
	float streak = soft( vec2( vUv.x + soft( vUv, 4.0 ) * 0.12, vUv.y * 4.0 ), 4.0 ) * 1.4 + 0.5;
	gl_FragColor = vec4( clamp( mix( big, land, 0.42 ), 0.0, 1.0 ), fine, streak, 1.0 );
}`;

const VERT = /* glsl */ `
varying vec3 vDir;
void main() {
	vDir = position;
	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`;

const FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform vec4 uField; // offset, 1 / tile, share shown
uniform vec4 uEdge; // where cloud begins, is thickest; height; noise phase
uniform vec3 uSun, uLit, uShade, uHaze;
uniform float uExposure, uGlow;
varying vec3 vDir;

// the inverse of the ACES fit three applies, so the colours below reach the screen as chosen whatever the lens does
vec3 untone( vec3 d ) {
	d = clamp( d, 0.0, 0.94 );
	vec3 a = 1.0 - 0.983729 * d;
	vec3 b = 0.0245786 - 0.4329510 * d;
	vec3 c = - ( 0.000090537 + 0.238081 * d );
	return ( - b + sqrt( b * b - 4.0 * a * c ) ) / ( 2.0 * a ) * 0.6 / max( uExposure, 0.2 );
}
float heap( vec2 p, float lift ) {
	return smoothstep( uEdge.x + lift, uEdge.y + lift, texture2D( uMap, p ).r );
}
void main() {
	vec3 dir = normalize( vDir );
	if ( dir.y < 0.012 ) discard;
	vec2 home = cameraPosition.xz * uField.z + uField.xy;
	// a ceiling that bends down toward the horizon: far clouds crowd together there, and keep some height to them
	vec2 away = normalize( dir.xz + 1e-5 );
	float reach = uEdge.z * 1.05 / ( dir.y + 0.26 );
	vec2 toSun = uSun.xz / max( uSun.y, 0.22 ) * uField.z;
	vec2 head = - away * uField.z; // toward the eye: up the picture, so toward a cloud's crown
	float mu = max( dot( dir, uSun ), 0.0 );
	float dense = 0.0, light = 0.0;
	#ifdef RICH
		// a slab of cloud, walked from its underside up
		float j = fract( 52.9829189 * fract( dot( gl_FragCoord.xy + 5.588238 * uEdge.w, vec2( 0.06711056, 0.00583715 ) ) ) );
		float through = 1.0;
		for ( int i = 0; i < 14; i ++ ) {
			float h = ( float( i ) + j ) / 14.0;
			vec2 p = home + dir.xz * reach * ( 1.0 + h * 0.2 ) * uField.z;
			// flat below, heaped above; the bites wander sideways with height, so the heaps are lumps and not columns
			float d = heap( p, h * h * 0.12 + ( 1.0 - smoothstep( 0.0, 0.12, h ) ) * 0.06 );
			if ( d <= 0.01 ) continue;
			float bite = texture2D( uMap, p * 4.1 + vec2( h * 0.9, - h * 0.55 ) ).g * 0.7 + texture2D( uMap, p * 11.3 + vec2( - h * 1.3, h * 1.9 ) ).g * 0.3;
			d = clamp( d - ( 1.0 - bite ) * ( 0.75 + 0.35 * h ) * ( 1.0 - d * 0.55 ), 0.0, 1.0 );
			if ( d <= 0.01 ) continue;
			float over = heap( p + toSun * 40.0, 0.03 + h * 0.1 ) + heap( p + toSun * 110.0, 0.06 + h * 0.12 );
			float lit = exp( - over * 0.75 ) * ( 0.4 + 0.6 * h ) * ( 0.7 + 0.6 * bite ) * 1.55;
			float take = 1.0 - exp( - d * 1.1 );
			light += through * take * lit;
			dense += through * take;
			through *= 1.0 - take;
			if ( through < 0.03 ) break;
		}
		light = dense > 0.0 ? light / dense : 0.0;
	#else
		vec2 p = home + dir.xz * reach * uField.z;
		float d = heap( p, 0.0 );
		if ( d > 0.0 ) {
			float bite = texture2D( uMap, p * 4.1 ).g;
			d = clamp( d - ( 1.0 - bite ) * 0.7 * ( 1.0 - d * 0.62 ), 0.0, 1.0 );
			// the sheet is flat, but it is lit as heaps are: bright crowns, a grey flat base
			float over = heap( p + toSun * 40.0, 0.02 ) + heap( p + toSun * 110.0, 0.05 );
			float crown = heap( p + head * 70.0, 0.0 ) + heap( p + head * 150.0, 0.0 );
			light = exp( - over * 0.4 - crown * 0.5 ) * ( 0.75 + 0.7 * bite ) * 1.25;
			dense = smoothstep( 0.0, 0.55, d );
		}
	#endif
	// high thin streaks behind the heaps
	float high = texture2D( uMap, ( home + dir.xz * reach * 2.1 * uField.z ) * 0.8 + 0.37 ).b;
	high = smoothstep( 0.56, 0.95, high ) * 0.42 * ( 1.0 - dense );
	float alpha = ( dense + high ) * smoothstep( 0.012, 0.16, dir.y ) * uField.w;
	if ( alpha < 0.004 ) discard;
	light = mix( clamp( light, 0.0, 1.0 ), 0.92, high / max( dense + high, 1e-3 ) );
	vec3 col = mix( uShade, uLit, light );
	// the bright rim of a cloud that stands before the sun
	col += uLit * uGlow * pow( mu, 14.0 ) * ( 1.0 - dense * 0.75 );
	col = mix( uHaze, untone( col ), smoothstep( 0.0, 0.3, dir.y ) );
	gl_FragColor = vec4( col, alpha );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`;

export type CloudSky = {
  /** the setting: 0 none, 1 one lit sheet, 2 walked through */
  level: number;
  time: number; frame: number;
  sunDir: THREE.Vector3; haze: THREE.Color;
  /** 0 night to 1 day; how much grey deck is drawn over these; how much of them this land's own sky lets show */
  dayK: number; overcast: number; share: number;
  exposure: number;
  /** a slow number in 0..1 that says how clouded today is */
  day: number;
};

const LIT_DAY = new THREE.Color().setRGB(0.93, 0.89, 0.82), LIT_LOW = new THREE.Color().setRGB(0.95, 0.56, 0.36), LIT_NIGHT = new THREE.Color().setRGB(0.12, 0.14, 0.22);
const SHADE_DAY = new THREE.Color().setRGB(0.45, 0.45, 0.54), SHADE_LOW = new THREE.Color().setRGB(0.27, 0.2, 0.33), SHADE_NIGHT = new THREE.Color().setRGB(0.045, 0.055, 0.1);

export function createClouds(renderer: THREE.WebGLRenderer) {
  const uniforms = {
    uMap: { value: CLOUD_MAP.texture as THREE.Texture },
    uField: { value: new THREE.Vector4(0, 0, 1 / CLOUD_TILE, 1) },
    uEdge: { value: new THREE.Vector4(0.6, 0.8, CLOUD_HEIGHT, 0) },
    uSun: { value: new THREE.Vector3(0, 1, 0) },
    uLit: { value: new THREE.Color() },
    uShade: { value: new THREE.Color() },
    uHaze: { value: new THREE.Color() },
    uExposure: { value: 1 },
    uGlow: { value: 0 },
  };
  const material = (rich: boolean) => new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false, uniforms, vertexShader: VERT, fragmentShader: FRAG, defines: rich ? { RICH: "" } : {},
  });
  const sheets = [material(false), material(true)];
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(810, 24, 12), sheets[0]);
  mesh.name = "clouds";
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = -1.5; // over the painted night, under the grey deck, behind smoke and leaves
  /** The map is drawn once, and again if the graphics card has lost it. */
  const drawn = () => (renderer.properties.get(CLOUD_MAP.texture) as { __webglTexture?: WebGLTexture }).__webglTexture !== undefined;
  const draw = () => {
    const quad = new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }", fragmentShader: NOISE, depthTest: false, depthWrite: false }));
    const was = renderer.getRenderTarget();
    renderer.setRenderTarget(CLOUD_MAP);
    quad.render(renderer);
    renderer.setRenderTarget(was);
    showClouds(renderer);
    (quad.material as THREE.Material).dispose();
    quad.dispose();
  };
  return {
    mesh,
    update(o: CloudSky) {
      const share = o.share * (1 - Math.min(1, o.overcast * 1.05)), on = o.level > 0 && share > 0.01;
      mesh.visible = on;
      if (on && !drawn()) draw();
      const [lo, hi] = cloudEdge(0.34 + 0.24 * o.day);
      // the wind aloft carries them a brisk walk's pace; the numbers stay small however long the world has run
      const ox = (o.time * 5.2 / CLOUD_TILE) % 1, oz = (o.time * 2.1 / CLOUD_TILE) % 1;
      CLOUD_SKY.set([ox, oz, 1 / CLOUD_TILE, on ? cloudShade(o.sunDir.y, o.dayK, o.overcast) * o.share : 0, lo, hi, CLOUD_HEIGHT]);
      if (!on) return;
      mesh.material = sheets[o.level > 1 ? 1 : 0];
      uniforms.uField.value.set(ox, oz, 1 / CLOUD_TILE, share * (0.55 + 0.45 * o.dayK));
      uniforms.uEdge.value.set(lo, hi, CLOUD_HEIGHT, o.frame % 32);
      uniforms.uSun.value.copy(o.sunDir);
      uniforms.uHaze.value.copy(o.haze);
      uniforms.uExposure.value = o.exposure;
      const low = 1 - THREE.MathUtils.smoothstep(o.sunDir.y, 0.05, 0.42);
      uniforms.uLit.value.copy(LIT_DAY).lerp(LIT_LOW, low).lerp(LIT_NIGHT, 1 - o.dayK);
      uniforms.uShade.value.copy(SHADE_DAY).lerp(SHADE_LOW, low).lerp(SHADE_NIGHT, 1 - o.dayK);
      uniforms.uGlow.value = 0.5 * o.dayK;
    },
    dispose() {
      mesh.geometry.dispose();
      for (const m of sheets) m.dispose();
      showClouds(null);
      CLOUD_MAP.dispose();
    },
  };
}
