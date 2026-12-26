shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_never, shadows_disabled, fog_disabled, skip_vertex_transform;
// A front seen from afar: grey curtains of rain drifting along the horizon, and the dark rolling shelf of a storm low over
// the land it comes from (web/src/game/look/falling.ts, FAR_FRAG). It hangs 150 m off, wherever the eye is.

#include "look.gdshaderinc"
#include "hour.gdshaderinc"
#include "weathered.gdshaderinc"
#include "older.gdshaderinc"

uniform float shelf = 0.0; // how far the storm's shelf has come up
uniform float snowy = 0.0;

varying vec3 ray;

float around(vec2 p, float wrap) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	float x0 = mod(i.x, wrap);
	float x1 = mod(i.x + 1.0, wrap);
	return mix(mix(dot_of(vec2(x0, i.y)), dot_of(vec2(x1, i.y)), f.x), mix(dot_of(vec2(x0, i.y + 1.0)), dot_of(vec2(x1, i.y + 1.0)), f.x), f.y);
}

void vertex() {
	ray = VERTEX;
	VERTEX = mat3(VIEW_MATRIX) * VERTEX;
}

void fragment() {
	vec3 r = normalize(vec3(-ray.x, ray.y, -ray.z)); // on the browser game's map
	float hard = sky_fall.z;
	float blow = sky_fall.w;
	vec3 light = hour_haze.rgb * 1.45 + vec3(0.055, 0.062, 0.078);
	float az = atan(r.x, r.z) / TAU + 0.5;
	float up = r.y;
	float lean = az + up * blow * 0.09;
	float broad = around(vec2(lean * 11.0 - TIME * 0.012 * (0.4 + blow), 3.0), 11.0) * 0.65 + around(vec2(lean * 29.0 - TIME * 0.03 * (0.4 + blow), 9.0), 29.0) * 0.35;
	float comb = around(vec2(lean * 420.0, up * 3.0 + TIME * 0.7), 420.0) * 0.5 + around(vec2(lean * 170.0, up * 1.5 + TIME * 0.4), 170.0) * 0.5;
	float veil = smoothstep(0.32, 0.78, broad) * mix(0.7 + 0.5 * comb, 1.0, snowy) * hard;
	veil *= smoothstep(-0.12, 0.02, up) * smoothstep(0.42, 0.05, up) * 0.62;
	float bank = 0.5 + 0.5 * cos((az - 0.5) * TAU - atan(0.952, 0.305));
	vec2 q = vec2(az * 18.0 - TIME * 0.006, up * 9.0);
	float roll = around(q, 18.0) * 0.5 + around(q * vec2(3.0, 2.3) + vec2(-TIME * 0.02, TIME * 0.013), 54.0) * 0.32 + around(q * vec2(9.0, 6.0) + vec2(0.0, -TIME * 0.03), 162.0) * 0.18;
	float under = 0.07 + 0.05 * bank + (roll - 0.5) * 0.07;
	float dark_part = shelf * smoothstep(under - 0.012, under + 0.05, up) * smoothstep(0.62, 0.2, up - bank * 0.12 + (roll - 0.5) * 0.3) * (0.3 + 0.65 * bank);
	vec3 dark = light * mix(vec3(0.2, 0.215, 0.27), vec3(0.5, 0.52, 0.58), smoothstep(0.35, 0.8, roll) * (1.0 - smoothstep(0.0, 0.16, abs(up - under - 0.05))));
	float lit = sky_bolt.w * pow(max(dot(normalize(ray), normalize(sky_bolt.xyz * vec3(1.0, 0.6, 1.0))), 0.0), 10.0);
	dark += vec3(0.55, 0.62, 0.95) * lit * (0.35 + 0.9 * roll);
	float a = dark_part + veil * (1.0 - dark_part);
	ALBEDO = mix(light * mix(vec3(0.56, 0.6, 0.68), vec3(1.05), snowy) + vec3(0.5, 0.58, 0.8) * lit * 0.4, dark, dark_part / max(a, 0.001));
	ALPHA = a;
	ALBEDO = written(ALBEDO); // the Compatibility renderer wants the colour of the screen (older.gdshaderinc)
}
