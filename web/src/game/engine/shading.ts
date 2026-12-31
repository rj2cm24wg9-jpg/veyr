import * as THREE from "three";

/**
 * Shading every material shares, installed once into three's shader chunks before anything compiles:
 *
 *  - air: aerial perspective on every tier. Mist pools in hollows, haze reddens and brightens toward the sun.
 *  - image-based specular: how strongly the HDR environment shows in reflections.
 *  - point lights that give nothing are skipped.
 *  - contact shadows and screen-space reflections (High): short marches through last frame's resolved picture,
 *    whose alpha channel holds its depth. Both are skipped, by a uniform, whenever there is no such picture.
 *
 * The values travel in two typed arrays put into three's own uniform tables. three clones those tables per
 * material but keeps a typed array by reference, so writing the array here reaches every built-in material
 * (including GLB materials, clones, and ones with their own onBeforeCompile) without touching any of them.
 */

/** [0] sun direction, glow strength; [1] glow colour, blue shift; [2] environment specular strength, light in the shade */
export const AIR = new Float32Array(12);
/** [0..3] this frame's view space to last frame's clip space; [4] contact, reflection, noise phase; [5] picture size, shadow taps */
const VIEW = new Float32Array(24);
AIR[8] = 1;

/**
 * Stands for a render target's picture in the uniform tables, which three clones for every material: it clones to itself.
 * The target's own texture cannot stand there, because three puts null in its place in each clone.
 */
class StandIn extends THREE.ExternalTexture {
  clone(): this {
    return this;
  }
}
const history = new StandIn(), clouds = new StandIn();
history.userData.owner = clouds.userData.owner = "shared";

/**
 * The clouds' noise (look/clouds.ts draws it) and where they stand: [0] drift, 1 / metres a repeat, how dark their shade is;
 * [1] the noise at which cloud begins and is thickest, their height; and how much a roof or a tree overhead takes from the
 * sky's light. Nothing is read while a shade is 0.
 */
export const CLOUD_MAP = new THREE.WebGLRenderTarget(512, 512, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, depthBuffer: false });
CLOUD_MAP.texture.name = "clouds";
CLOUD_MAP.texture.userData.owner = "shared";
/** After the map is drawn, or before it goes: what every lit material reads the clouds from. */
export function showClouds(renderer: THREE.WebGLRenderer | null) {
  clouds.sourceTexture = renderer ? (renderer.properties.get(CLOUD_MAP.texture) as { __webglTexture: WebGLTexture }).__webglTexture : null;
}
export const CLOUD_SKY = new Float32Array(8);

const AIR_DECL = `#ifndef VK_AIR
	#define VK_AIR
	uniform vec4 vkAir[3];
#endif`;

const FOG_PARS_VERTEX = `#ifdef USE_FOG
	varying vec3 vAirRay;
#endif`;

// the vector from the eye to the vertex, in world space (a row-vector product is the inverse rotation)
const FOG_VERTEX = `#ifdef USE_FOG
	vAirRay = mvPosition.xyz * mat3( viewMatrix );
#endif`;

const FOG_PARS_FRAGMENT = `#ifdef USE_FOG
	uniform vec3 fogColor;
	varying vec3 vAirRay;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
	${AIR_DECL}
#endif`;

const FOG_FRAGMENT = `#ifdef USE_FOG
	float airDist = length( vAirRay );
	#ifdef FOG_EXP2
		// thicker below eye level, thinner above it
		float airD = fogDensity * airDist * mix( 0.62, 1.45, exp( - max( 0.0, vAirRay.y * 0.5 + 4.0 ) * 0.16 ) );
		// short wavelengths scatter first, so distance cools before it fades
		vec3 airF = 1.0 - exp( - airD * airD * ( vec3( 1.0 ) + vkAir[ 1 ].w * vec3( - 0.12, 0.0, 0.18 ) ) );
	#else
		vec3 airF = vec3( smoothstep( fogNear, fogFar, airDist ) );
	#endif
	// forward scattering: haze lights up around the sun
	float airMu = max( 0.0, dot( vAirRay, vkAir[ 0 ].xyz ) / max( airDist, 1e-3 ) );
	float airMu2 = airMu * airMu;
	float airMu8 = airMu2 * airMu2 * airMu2 * airMu2;
	vec3 airCol = mix( fogColor, vkAir[ 1 ].rgb, vkAir[ 0 ].w * ( 0.25 * airMu2 + 0.75 * airMu8 ) );
	gl_FragColor.rgb = mix( gl_FragColor.rgb, airCol, airF );
#endif`;

const SCREEN_PARS = `
${AIR_DECL}
#ifdef USE_SHADOWMAP
	uniform highp sampler2D vkHistory;
	uniform vec4 vkView[ 6 ];
	uniform sampler2D vkCloudMap;
	uniform vec4 vkCloud[ 2 ];
	// lit: what the shadow maps leave of the sun. Where that is nothing, neither of the two below is worked out
	// the shade of the clouds: the point is followed along the sun's rays to the height they float at
	float vkCloudShade( vec3 vp, float lit ) {
		if ( lit <= 0.0 || vkCloud[ 0 ].w <= 0.0 ) return 1.0;
		vec3 w = cameraPosition + vp * mat3( viewMatrix );
		vec2 q = w.xz + vkAir[ 0 ].xz * ( ( vkCloud[ 1 ].z - w.y ) / max( vkAir[ 0 ].y, 0.1 ) );
		float n = textureLod( vkCloudMap, q * vkCloud[ 0 ].z + vkCloud[ 0 ].xy, 2.0 ).r;
		return 1.0 - vkCloud[ 0 ].w * smoothstep( vkCloud[ 1 ].x, vkCloud[ 1 ].y, n );
	}
	float vkNoise() {
		return fract( 52.9829189 * fract( dot( gl_FragCoord.xy + 5.588238 * vkView[ 4 ].z, vec2( 0.06711056, 0.00583715 ) ) ) );
	}
	vec4 vkLast( vec3 p ) {
		return vkView[ 0 ] * p.x + vkView[ 1 ] * p.y + vkView[ 2 ] * p.z + vkView[ 3 ];
	}
	float vkLastDepth( vec2 uv ) {
		return texelFetch( vkHistory, ivec2( uv * vkView[ 5 ].xy ), 0 ).a;
	}
	bool vkOff( vec2 uv ) {
		return any( lessThan( uv, vec2( 0.0 ) ) ) || any( greaterThanEqual( uv, vec2( 1.0 ) ) );
	}
	// the last centimetres between a thing and the ground, which a shadow map is too coarse to hold
	float vkContact( vec3 vp, vec3 n, vec3 l, float lit ) {
		float z = - vp.z;
		float slope = fwidth( z );
		if ( lit <= 0.0 || vkView[ 4 ].x <= 0.0 || z > 36.0 || dot( n, l ) <= 0.02 ) return 1.0;
		float bias = 0.006 + 0.003 * z;
		// a point well behind what last frame drew there has moved away since (a runner's own back): that picture would
		// shade it with itself, so it goes without. The slope allows for ground seen at a glancing angle
		vec4 at = vkLast( vp );
		vec2 uv0 = at.xy / at.w * 0.5 + 0.5;
		if ( at.w <= 0.0 || vkOff( uv0 ) || at.w - vkLastDepth( uv0 ) > bias + slope ) return 1.0;
		vec3 stp = l * ( clamp( z * 0.045, 0.14, 0.7 ) / 8.0 );
		vec3 p = vp + n * ( 0.008 + 0.003 * z ) + stp * vkNoise();
		for ( int s = 0; s < 8; s ++ ) {
			vec4 c = vkLast( p );
			vec2 uv = c.xy / c.w * 0.5 + 0.5;
			if ( c.w <= 0.0 || vkOff( uv ) ) return 1.0;
			float d = c.w - vkLastDepth( uv );
			if ( d > bias && d < 0.3 + 0.01 * z ) {
				return 1.0 - vkView[ 4 ].x * ( 1.0 - float( s ) / 10.0 ) * ( 1.0 - smoothstep( 24.0, 36.0, z ) );
			}
			p += stp;
		}
		return 1.0;
	}
	// rgb: what the mirror ray meets on screen; a: how far to trust it over the environment map
	vec4 vkReflect( vec3 vp, vec3 n, vec3 v, float rough ) {
		vec3 r = reflect( - v, n );
		float k = vkView[ 4 ].y * ( 1.0 - smoothstep( 0.25, 0.55, rough ) ) * ( 1.0 - smoothstep( 0.2, 0.6, r.z ) );
		if ( k <= 0.01 ) return vec4( 0.0 );
		float z = - vp.z;
		float j = vkNoise();
		r = normalize( r + ( fract( vec3( j, j * 7.13, j * 13.7 ) ) - 0.5 ) * rough * 0.35 );
		vec3 o = vp + n * ( 0.01 + 0.004 * z );
		float dt = 0.06 + 0.012 * z;
		float t0 = 0.0;
		float t = dt * ( 0.4 + j );
		for ( int s = 0; s < 20; s ++ ) {
			vec4 c = vkLast( o + r * t );
			vec2 uv = c.xy / c.w * 0.5 + 0.5;
			if ( c.w <= 0.05 || vkOff( uv ) ) return vec4( 0.0 );
			float d = c.w - vkLastDepth( uv );
			if ( d > 0.0 && d < dt * 1.5 + 0.12 ) {
				for ( int b = 0; b < 4; b ++ ) {
					float m = 0.5 * ( t0 + t );
					c = vkLast( o + r * m );
					if ( c.w > vkLastDepth( c.xy / c.w * 0.5 + 0.5 ) ) t = m; else t0 = m;
				}
				c = vkLast( o + r * t );
				uv = c.xy / c.w * 0.5 + 0.5;
				if ( vkOff( uv ) ) return vec4( 0.0 );
				vec2 e = smoothstep( vec2( 0.0 ), vec2( 0.1 ), uv ) * smoothstep( vec2( 0.0 ), vec2( 0.1 ), 1.0 - uv );
				return vec4( min( textureLod( vkHistory, uv, 0.0 ).rgb, vec3( 12.0 ) ), k * e.x * e.y );
			}
			t0 = t;
			dt *= 1.26;
			t += dt;
		}
		return vec4( 0.0 );
	}
#endif
`;

/**
 * The sun is the first directional light. With two shadow maps the second light is black and only carries the wide map
 * (look/sun-shadows.ts): the sun reads the close map, blends to the wide one toward its edge, and fades that out at its own
 * edge, where shadows used to stop in a line across the land.
 */
const SUN_SHADOW = "directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;";
const CONTACT = `#if UNROLLED_LOOP_INDEX == 0
		if ( receiveShadow && max( directLight.color.r, directLight.color.b ) > 0.001 ) {
			float vkLit = vkSunShadow();
			directLight.color *= vkLit * vkContact( geometryPosition, geometryNormal, directLight.direction, vkLit ) * vkCloudShade( geometryPosition, vkLit );
		}
		#elif UNROLLED_LOOP_INDEX > 2 || ( UNROLLED_LOOP_INDEX == 2 && NUM_DIR_LIGHT_SHADOWS < 3 )
		${SUN_SHADOW}
		#endif`;
const DIR_LOOP = "#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )";
const ADD_LIGHT = "RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );";
const ADD_SUN = `#if ! ( defined( USE_SHADOWMAP ) && UNROLLED_LOOP_INDEX > 0 && UNROLLED_LOOP_INDEX < 3 && NUM_DIR_LIGHT_SHADOWS > UNROLLED_LOOP_INDEX )
		${ADD_LIGHT}
		#endif`;
/**
 * The game keeps its number of point lights fixed (fires, lamps, the lantern, a boss's key light) because a change would
 * recompile every material, so by day a dozen or more stand dark. three runs the whole surface response for each of them
 * in every lit pixel all the same. A light that gives a pixel nothing is now left out: the sum is the same without it.
 */
const POINT_INFO = "getPointLightInfo( pointLight, geometryPosition, directLight );";
function skipDarkLights(chunk: string) {
  const from = chunk.indexOf(POINT_INFO), add = chunk.indexOf(ADD_LIGHT, from);
  if (from < 0 || add < 0) throw new Error("shading: three's point light loop has changed");
  return chunk.slice(0, from) + "if ( pointLight.color != vec3( 0.0 ) ) {\n\t\t" + chunk.slice(from, add) +
    `if ( directLight.visible ) { ${ADD_LIGHT} }\n\t\t}` + chunk.slice(add + ADD_LIGHT.length);
}
const SUN_MAPS = `
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	float vkEdge( vec4 c ) {
		vec2 e = abs( c.xy - 0.5 ) * 2.0;
		return max( e.x, e.y );
	}
	float vkSunShadow() {
		DirectionalLightShadow a = directionalLightShadows[ 0 ];
		vec4 p = vDirectionalShadowCoord[ 0 ];
		float e = vkEdge( p );
		#if NUM_DIR_LIGHT_SHADOWS > 1
			float wide = smoothstep( 0.78, 0.95, e );
			float s = 1.0;
			if ( wide < 1.0 ) s = getShadow( directionalShadowMap[ 0 ], a.shadowMapSize, a.shadowIntensity, a.shadowBias, a.shadowRadius, p );
			if ( wide > 0.0 ) {
				DirectionalLightShadow b = directionalLightShadows[ 1 ];
				vec4 q = vDirectionalShadowCoord[ 1 ];
				float t = getShadow( directionalShadowMap[ 1 ], b.shadowMapSize, b.shadowIntensity, b.shadowBias, b.shadowRadius, q );
				s = mix( s, mix( t, 1.0, smoothstep( 0.84, 0.99, vkEdge( q ) ) ), wide );
			}
			return s;
		#else
			float s = getShadow( directionalShadowMap[ 0 ], a.shadowMapSize, a.shadowIntensity, a.shadowBias, a.shadowRadius, p );
			return mix( s, 1.0, smoothstep( 0.8, 0.98, e ) );
		#endif
	}
	#if NUM_DIR_LIGHT_SHADOWS > 2
		// How much of the sky a place can see. The third map is the land from above (its x is the world's, its y runs along -z,
		// 180 m across and 259 m deep: SKY_MAP in look/sun-shadows.ts). Eight rays leave the place over the open side of its
		// surface; each is met, or not, by whatever stands under it a few metres on. Frames turn them, and frames are averaged
		float vkSkyOpen( vec3 n ) {
			vec4 p = vDirectionalShadowCoord[ 2 ];
			float shown = 1.0 - smoothstep( 0.82, 0.98, vkEdge( p ) );
			if ( shown <= 0.0 ) return 1.0;
			float turn = interleavedGradientNoise( gl_FragCoord.xy + 5.588238 * vkView[ 4 ].z );
			vec2 at = p.xy + vec2( n.x, - n.z ) * ( 0.3 / 180.0 );
			float open = 0.0;
			for ( int t = 0; t < 8; t ++ ) {
				float f = ( float( t ) + 0.5 ) / 8.0;
				float a = ( turn + float( t ) * 0.381966 ) * PI2;
				vec3 d = vec3( cos( a ) * sqrt( f ), sqrt( 1.0 - f ), sin( a ) * sqrt( f ) );
				float k = dot( d, n );
				if ( k < 0.0 ) d -= 2.0 * k * n;
				float u = fract( turn * 7.0 + float( t ) * 0.618034 );
				float far = 0.35 + 9.0 * u * u;
				float side = max( length( d.xz ), 1e-3 );
				if ( d.y < 0.05 ) { open += 0.55; continue; } // it looks at the ground, which is half lit
				open += texture( directionalShadowMap[ 2 ], vec3( at + vec2( d.x, - d.z ) / side * far / 180.0, p.z - ( far * d.y / side + 0.22 ) / 259.0 ) );
			}
			return mix( 1.0, open / 8.0, shown );
		}
	#endif
#endif
`;
const UNDER_SKY = `#if defined( USE_SHADOWMAP ) && defined( RE_IndirectDiffuse )
	// under the open sky shade is violet rather than the sky's plain blue, and fuller the lower the sun (look/daylight.ts)
	if ( vkAir[ 2 ].y > 0.0 ) {
		vec3 vkFill = vec3( 1.03, 0.9, 1.0 ) * vkAir[ 2 ].y;
		iblIrradiance = mix( iblIrradiance, vec3( dot( iblIrradiance, vec3( 0.3, 0.5, 0.2 ) ) ), 0.35 ) * vkFill;
		irradiance *= vkFill;
	}
#endif
#if defined( USE_SHADOWMAP ) && defined( RE_IndirectDiffuse ) && NUM_DIR_LIGHT_SHADOWS > 2
	if ( receiveShadow && vkCloud[ 1 ].w > 0.0 ) {
		float vkSeen = 1.0 - vkCloud[ 1 ].w * ( 1.0 - vkSkyOpen( normalize( geometryNormal * mat3( viewMatrix ) ) ) );
		irradiance *= vkSeen;
		iblIrradiance *= vkSeen;
		#if defined( RE_IndirectSpecular )
			radiance *= vkSeen;
			clearcoatRadiance *= vkSeen;
		#endif
	}
#endif
`;
// the taps turn a little with every frame, so what resolves frames over time (High) sees many more of them than one frame draws
const TAPS = /shadow = \(\s*(?:texture\( shadowMap, vec3\( shadowCoord\.xy \+ vogelDiskSample\( \d, 5, phi \) \* radius, shadowCoord\.z \) \)\s*\+?\s*){5}\) \* 0\.2;/;
const MORE_TAPS = `int taps = max( 5, int( vkView[ 5 ].z ) );
				shadow = 0.0;
				for ( int t = 0; t < taps; t ++ ) shadow += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( t, taps, phi ) * radius, shadowCoord.z ) );
				shadow /= float( taps );`;
const PHI = "interleavedGradientNoise( gl_FragCoord.xy ) * PI2;";

const ENV_ADD = "radiance += iblRadiance;";
// Matt ground and cloth must not mirror a pale sky: that bleaches the painted colour. Only smooth surfaces get the full share
const REFLECT = `#ifdef USE_SHADOWMAP
		vec4 vkSsr = vkReflect( geometryPosition, geometryNormal, geometryViewDir, material.roughness );
		iblRadiance = mix( iblRadiance * mix( vkAir[ 2 ].x, 0.24, smoothstep( 0.3, 0.75, material.roughness ) ), vkSsr.rgb, vkSsr.a );
	#else
		iblRadiance *= mix( vkAir[ 2 ].x, 0.55, smoothstep( 0.3, 0.75, material.roughness ) );
	#endif
	${ENV_ADD}`;

/** Replace one known line of a three chunk, and say so if a three upgrade has moved it. */
function patch(chunk: string, find: string, to: string) {
  if (!chunk.includes(find)) throw new Error(`shading: three's shader chunk no longer contains "${find}"`);
  return chunk.replace(find, to);
}

let installed = false;
/** Call once, before the first material compiles. */
export function installShading() {
  if (installed) return;
  installed = true;
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = FOG_PARS_VERTEX;
  C.fog_vertex = FOG_VERTEX;
  C.fog_pars_fragment = FOG_PARS_FRAGMENT;
  C.fog_fragment = FOG_FRAGMENT;
  C.lights_pars_begin += SCREEN_PARS;
  const [lightsBefore, sunOn] = patch(C.lights_fragment_begin, DIR_LOOP, "\u0000" + DIR_LOOP).split("\u0000");
  C.lights_fragment_begin = skipDarkLights(lightsBefore) + patch(patch(sunOn, SUN_SHADOW, CONTACT), ADD_LIGHT, ADD_SUN);
  if (!TAPS.test(C.shadowmap_pars_fragment)) throw new Error("shading: three's shadow filter has changed");
  C.shadowmap_pars_fragment = patch(C.shadowmap_pars_fragment.replace(TAPS, MORE_TAPS), PHI, "interleavedGradientNoise( gl_FragCoord.xy + 5.588238 * vkView[ 4 ].z ) * PI2;") + SUN_MAPS;
  C.lights_fragment_maps = patch(C.lights_fragment_maps, ENV_ADD, REFLECT);
  C.lights_fragment_end = UNDER_SKY + C.lights_fragment_end;
  // materials that build their own uniforms from this library (the companion's coat) pick the air up from here
  (THREE.UniformsLib.fog as Record<string, THREE.IUniform>).vkAir = { value: AIR };
  for (const lib of Object.values(THREE.ShaderLib)) {
    if (!lib.uniforms.fogColor) continue;
    lib.uniforms.vkAir = { value: AIR };
    if (!lib.uniforms.directionalLights) continue;
    lib.uniforms.vkView = { value: VIEW };
    lib.uniforms.vkHistory = { value: history };
    lib.uniforms.vkCloudMap = { value: clouds };
    lib.uniforms.vkCloud = { value: CLOUD_SKY };
  }
}

const c = new THREE.Color();
const linearGlow = new THREE.Color();
/**
 * The air for this frame. `glow` is the haze colour looking into the sun and `strength` how much of it shows (0..1).
 * `fill` is the strength of the light in the shade under the open sky (look/daylight.ts), 0 under a roof.
 */
export function setAir(sunDir: THREE.Vector3, glow: THREE.Color, strength: number, blueShift: number, specular: number, fill = 0) {
  linearGlow.copy(glow);
  AIR[0] = sunDir.x;
  AIR[1] = sunDir.y;
  AIR[2] = sunDir.z;
  AIR[3] = strength;
  AIR[7] = blueShift;
  AIR[8] = specular;
  AIR[9] = fill;
  encodeAir(false);
}

/**
 * Call before drawing the world. Straight to the screen (Low), three blends fog after display encoding and converts its
 * fog colour to match; the glow has to follow. Into an HDR target it stays linear.
 */
export function encodeAir(toScreen: boolean) {
  c.copy(linearGlow);
  if (toScreen) c.convertLinearToSRGB();
  AIR[4] = c.r;
  AIR[5] = c.g;
  AIR[6] = c.b;
}

export type ScreenHistory = { texture: THREE.Texture; width: number; height: number; viewToLast: THREE.Matrix4; frame: number };

/** Lets lit materials march last frame's picture until `endScreen`. Quietly does nothing if it is not on the GPU yet. */
export function beginScreen(renderer: THREE.WebGLRenderer, h: ScreenHistory, contact: number, reflection: number) {
  const gpu = (renderer.properties?.get(h.texture) as { __webglTexture?: WebGLTexture } | undefined)?.__webglTexture;
  if (!gpu) return;
  history.sourceTexture = gpu;
  h.viewToLast.toArray(VIEW, 0);
  VIEW[16] = contact;
  VIEW[17] = reflection;
  VIEW[18] = h.frame % 32;
  VIEW[20] = h.width;
  VIEW[21] = h.height;
}

/** Everything drawn outside the main picture (hands, previews, compiling) must not see it. */
export function endScreen() {
  VIEW[16] = VIEW[17] = 0;
  history.sourceTexture = null;
}

/** How many taps soften a shadow's edge (look/sun-shadows.ts). */
export function setShadowTaps(n: number) {
  VIEW[22] = n;
}

/** How much of the sky's light a roof or a tree overhead takes away, 0 (nothing, and nothing is read) to 1. */
export function setSkyShade(k: number) {
  CLOUD_SKY[7] = k;
}

/** For the tests. */
export const screenState = VIEW;
