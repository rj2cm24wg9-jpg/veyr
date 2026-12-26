shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled;
// The glow round a lamp (engine/particles.ts, buildGlows): faint by day, after dark a bright heart in a wide amber pool.

#include "hour.gdshaderinc"

varying flat float warm;
varying flat float strong;

void vertex() {
	vec3 at = MODEL_MATRIX[3].xyz;
	warm = smoothstep(0.45, 1.15, hour_moon.w);
	strong = hour_moon.w * (0.88 + 0.12 * sin(TIME * 9.0 - at.x * 3.1 - at.z * 1.7));
	vec4 eye = VIEW_MATRIX * vec4(at, 1.0);
	// never more than 300 of the 720 lines of the picture, however near
	eye.xy += VERTEX.xy * min(4.0 * (1.0 + 0.45 * warm), -eye.z * 0.8333333 / PROJECTION_MATRIX[1][1]);
	POSITION = PROJECTION_MATRIX * eye;
}

void fragment() {
	vec2 d = UV - 0.5;
	float r = dot(d, d) * 4.0;
	float a = r > 1.0 ? 0.0 : mix(exp(-r * 4.0) * 0.9, exp(-r * 18.0) * 0.6 + exp(-r * 5.0) * 0.15 * (1.0 - r), warm);
	ALBEDO = vec3(1.0, 0.43415, 0.11697) * strong * a;
	ALPHA = a;
}
