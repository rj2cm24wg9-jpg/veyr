import * as THREE from "three";

/**
 * What makes a dead thing look half there: thin where it faces the eye, lit where it turns away, most itself in the face
 * and gone before it reaches the ground. Uniforms only, so every ghost and wraith shares one program.
 */
export function spectral<T extends THREE.MeshStandardMaterial>(mat: T, body: THREE.BufferGeometry, glow: number, clock: { value: number }): T {
  if (!body.boundingBox) body.computeBoundingBox();
  const { min, max } = body.boundingBox!; // in the numbers the corners were packed in, which are the ones the shader reads
  const span = new THREE.Vector2(min.y, 1 / Math.max(1e-6, max.y - min.y)), colour = new THREE.Color(glow);
  const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey;
  mat.onBeforeCompile = (shader, renderer) => {
    prev.call(mat, shader, renderer);
    shader.uniforms.uSpan = { value: span };
    shader.uniforms.uSpiritGlow = { value: colour };
    shader.uniforms.uSpiritTime = clock;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vMist; varying float vSpirit; uniform vec2 uSpan;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSpirit = (position.y - uSpan.x) * uSpan.y; vMist = position.xz * uSpan.y;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vMist; varying float vSpirit; uniform vec3 uSpiritGlow; uniform float uSpiritTime;")
      .replace(
        "#include <opaque_fragment>",
        `{
          float edge = 1.0 - saturate(abs(dot(normalize(vViewPosition), normal))); edge *= edge;
          float drift = 0.5 + 0.5 * sin(vSpirit * 17.0 - uSpiritTime * 1.3 + 2.0 * sin((vMist.x + vMist.y) * 11.0 + uSpiritTime * 0.7));
          diffuseColor.a = min(1.0, diffuseColor.a * (mix(0.8, 1.4, smoothstep(0.55, 0.92, vSpirit)) + 1.5 * edge)) * smoothstep(0.02 + 0.1 * drift, 0.42, vSpirit);
          outgoingLight += uSpiritGlow * (edge + 0.12 * drift);
        }
        #include <opaque_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => `${key.call(mat)}|spectral`;
  return mat;
}
