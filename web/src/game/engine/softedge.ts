import * as THREE from "three";

/**
 * Fur, cloth and skin scatter light at a glancing angle: the edge of a wolf is paler than its flank. three's standard material has
 * no such term, and without it a dark body in the shade of a bright day is one flat black shape. The edge takes its light from
 * the sky that fills the shade, so it dims and turns colour with the hour, and bare metal has none: it mirrors.
 */
const STRENGTH = 0.28;
const AFTER = "#include <lights_fragment_end>";
const EDGE = `${AFTER}
	#if defined( USE_ENVMAP ) && defined( RE_IndirectDiffuse )
		float vkEdgeOn = 1.0 - saturate( dot( geometryNormal, geometryViewDir ) );
		reflectedLight.indirectDiffuse += iblIrradiance * RECIPROCAL_PI * vkEdgeOn * vkEdgeOn * vkEdgeOn * ( 1.0 - metalnessFactor ) * ${STRENGTH};
	#endif`;
const done = new WeakSet<THREE.Material>();

/** For the bodies with maps of their own (Medium and up); a light body with one painted coat is left as it is. */
export function softEdge<T extends THREE.MeshStandardMaterial>(mat: T): T {
  if (done.has(mat) || !(mat.normalMap || mat.roughnessMap)) return mat;
  done.add(mat);
  const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey;
  mat.onBeforeCompile = (shader, renderer) => {
    prev.call(mat, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(AFTER, EDGE);
  };
  mat.customProgramCacheKey = () => `${key.call(mat)}|edge`;
  mat.needsUpdate = true;
  return mat;
}

/** Every such part of a loaded body. Not for what it holds: hang the weapon on afterwards. */
export function softEdges<T extends THREE.Object3D>(body: T): T {
  body.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (m?.isMeshStandardMaterial) softEdge(m);
  });
  return body;
}
