shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_never, shadows_disabled, world_vertex_coords;
// Chimney smoke: soft puffs that rise, spread and lean with the wind, for ever and with no particle system. INSTANCE_CUSTOM:
// x where in its rise a puff is, y its own chance.

#include "look.gdshaderinc"

uniform vec3 lit : source_color = vec3(0.80, 0.58, 0.50);
uniform vec3 shade : source_color = vec3(0.36, 0.30, 0.42);

varying float age;
varying float own;

void vertex() {
	vec3 root = MODEL_MATRIX[3].xyz;
	own = INSTANCE_CUSTOM.y;
	age = fract(INSTANCE_CUSTOM.x + TIME * 0.055);
	float size = mix(0.28, 1.9, sqrt(age));
	vec3 at = root + vec3(0.0, age * 6.5, 0.0);
	at.xz += WIND * age * age * 4.5 + vec2(sin(age * 9.0 + own * 6.0), cos(age * 7.0 + own * 9.0)) * 0.35 * age;
	vec3 side = INV_VIEW_MATRIX[0].xyz;
	vec3 up = INV_VIEW_MATRIX[1].xyz;
	float turn = own * 6.28 + age * 1.4;
	vec2 q = (UV - 0.5) * 2.0;
	q = vec2(q.x * cos(turn) - q.y * sin(turn), q.x * sin(turn) + q.y * cos(turn));
	VERTEX = at + (side * q.x + up * q.y) * size * 0.5;
}

void fragment() {
	vec2 q = UV - 0.5;
	float r = length(q) * 2.0;
	float puff = soft(UV * 3.5 + own * 17.0) * 0.6 + soft(UV * 8.0 + own * 5.0 - age * 2.0) * 0.4;
	float a = smoothstep(1.0, 0.15, r + (puff - 0.5) * 0.9);
	ALBEDO = mix(shade, lit, smoothstep(0.3, 0.8, puff + (0.5 - UV.y) * 0.4));
	ALPHA = a * 0.34 * smoothstep(0.0, 0.08, age) * pow(1.0 - age, 1.3);
}
