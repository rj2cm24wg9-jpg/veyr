import * as THREE from "three";

/** Where the flame stands beside the bed, in the bed's own space. */
export const FLAME = new THREE.Vector3(0.77, 0.455, 0.66);
/** A vertex this red is the flame itself, and burns whatever light falls on it. */
export const FLAME_RED = 2;
export const REACH = 5;

/** A slow, uneven breath of a few percent; never a blink. */
export const flicker = (seconds: number) => 1 + 0.035 * Math.sin(seconds * 5.1) + 0.025 * Math.sin(seconds * 8.7 + 1.3) + 0.02 * Math.sin(seconds * 13.9 + 0.4);

/**
 * One candle, worked out by the homestead's own material. A real light would be paid for by every lit surface on
 * screen; this costs no draw and only touches what the player has built. It is not shadowed.
 */
export function candlelit(material: THREE.MeshLambertMaterial) {
  /** world position, and how brightly it burns (0: out) */
  const candle = { value: new THREE.Vector4(0, 0, 0, 0) };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uCandle = candle;
    const swap = (from: string, to: string) => {
      if (!shader.fragmentShader.includes(from)) throw new Error("candlelight: no " + from);
      shader.fragmentShader = shader.fragmentShader.replace(from, to);
    };
    swap("#include <common>", "#include <common>\nuniform vec4 uCandle;");
    swap("#include <opaque_fragment>", `if ( uCandle.w > 0.0 ) {
		vec3 toCandle = ( viewMatrix * vec4( uCandle.xyz, 1.0 ) ).xyz + vViewPosition;
		float away = length( toCandle );
		float facing = max( 0.0, ( dot( normal, toCandle / max( away, 1e-4 ) ) + 0.2 ) / 1.2 );
		float pool = facing / ( 0.4 + away * away ) * ( 1.0 - smoothstep( ${(REACH * 0.5).toFixed(1)}, ${REACH.toFixed(1)}, away ) );
		outgoingLight += diffuseColor.rgb * vec3( 1.0, 0.56, 0.24 ) * pool * uCandle.w;
	}
	if ( vColor.r > 1.5 ) outgoingLight = vec3( 1.0, 0.53, 0.13 ) * 1.6;
	#include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => "homestead-candle";
  return candle;
}
