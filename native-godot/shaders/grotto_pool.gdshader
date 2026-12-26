shader_type spatial;
render_mode unshaded, depth_draw_never, cull_disabled;
// A pool under dripping stone: rings where each drop lands, and the caps' light on its rim (web world/glowcapGrotto.ts).

uniform float now;
uniform float wide = 1.0; // metres from the middle to the rim
uniform vec4 drip_a = vec4(0.0, 0.0, 0.0, 1.0); // where it lands from the middle, its phase, seconds between two
uniform vec4 drip_b = vec4(0.0, 0.0, 0.0, 1.0);
uniform vec2 falls = vec2(0.8); // seconds each drop is in the air
const vec3 DEEP = vec3(0.0040, 0.0232, 0.0331);
const vec3 WARM = vec3(1.0, 0.3515, 0.0395);
const vec3 COOL = vec3(0.0497, 0.4735, 0.5520);

float ring(vec2 p, vec4 drip, float fall) {
	float age = mod(now + drip.z - fall, drip.w);
	float d = length(p - drip.xy);
	float front = age * 0.75;
	float one = (d - front) * 13.0;
	float two = (d - front * 0.62) * 15.0;
	return (exp(-one * one) + 0.6 * exp(-two * two)) * exp(-age * 1.35);
}

void fragment() {
	vec2 p = (UV * 2.0 - 1.0) * wide;
	float a = atan(p.y, p.x);
	float edge = length(p) / (wide * (0.86 + 0.08 * sin(a * 3.0) + 0.05 * sin(a * 7.0)));
	float rip = ring(p, drip_a, falls.x) + ring(p, drip_b, falls.y);
	float sway = sin(p.x * 5.0 + now * 0.6) * sin(p.y * 4.2 - now * 0.5);
	float warm = smoothstep(0.35, 0.95, edge) * max(0.0, 0.16 + 0.5 * sway);
	ALBEDO = DEEP * (1.0 - 0.6 * smoothstep(0.8, 1.0, edge)) + WARM * warm * 0.5
			+ COOL * (0.16 + 0.08 * sway) * (1.0 - smoothstep(0.8, 1.02, edge)) + (WARM * 0.5 + 0.35) * rip;
	ALPHA = (1.0 - smoothstep(0.95, 1.0, edge)) * 0.92;
}
