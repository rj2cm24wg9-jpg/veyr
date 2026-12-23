import * as THREE from "three";

/**
 * Lamplight in Hearthfen's homes. Every pane in the village is one mesh with one material, so a home's
 * panes carry a marker in their vertex colour (which that material otherwise ignores): each home then
 * lights at its own moment as the dusk deepens, with a candle's gradient behind a leaded pane.
 * No geometry and no draw calls are added; lantern glass and every other window are left as they were.
 */

/** A home's place in the evening, 0 first to 1 last, from its house seed: golden-ratio steps keep any few spread out. */
export function homeTurn(seed: number) {
  return (seed * 0.618034) % 1;
}

/** The vertex colour that marks a home's pane: full red, no green, its turn in the blue. */
export function homePaneColor(seed: number) {
  return new THREE.Color().setRGB(1, 0, homeTurn(seed));
}

/** Where on the game's lamp level (0 to 1) a home with this turn starts and finishes lighting. */
export const homeLightsAt = (turn: number) => [0.04 + turn * 0.6, 0.16 + turn * 0.6] as const;

/**
 * The game sets the windows' brightness as `0.15 + lamps * 1.6` (Game.ts); the lamp level is read back
 * from that, so this needs no hook of its own there.
 */
export function homeWindows<M extends THREE.Material>(mat: M): M {
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 color;\nvarying vec4 vPane;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
  vPane = vec4(uv, step(0.99, color.r) * step(color.g, 0.01), color.b);`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec4 vPane;")
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
  if (vPane.z > 0.5) {
    // emissive arrives multiplied by its intensity, and its red is full
    float lamps = clamp((emissive.r - 0.15) / 1.6, 0.0, 1.0);
    float due = ${homeLightsAt(0)[0]} + vPane.w * ${(homeLightsAt(1)[0] - homeLightsAt(0)[0]).toFixed(2)};
    float on = smoothstep(due, due + ${(homeLightsAt(0)[1] - homeLightsAt(0)[0]).toFixed(2)}, lamps);
    // a flame low in the room: gold by the sill, deepening to orange under the eaves and at the sides
    float side = abs(vPane.x - 0.5) * 2.0;
    float near = clamp(1.0 - length(vec2(side * 0.75, vPane.y - 0.3)), 0.0, 1.0);
    vec3 lamp = mix(vec3(0.5, 0.11, 0.02), vec3(2.0, 0.82, 0.16), near);
    // one bar across and the lead down each quarter
    float bar = 1.0 - 0.75 * (1.0 - step(0.045, abs(vPane.y - 0.56)));
    bar *= 1.0 - 0.6 * (1.0 - step(0.05, abs(side - 0.5)));
    totalEmissiveRadiance = mix(emissive * (0.15 / max(emissive.r, 0.15)), lamp * bar, on);
  }`);
  };
  mat.customProgramCacheKey = () => "home-windows";
  return mat;
}
