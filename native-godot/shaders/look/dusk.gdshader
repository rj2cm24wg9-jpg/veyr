shader_type sky;
// The painted dusk: gold where the sun goes down, rose above it, violet overhead and at its back, and torn clouds lit from
// below. Nothing in it moves, so the light it throws on the world is worked out once.

#include "look.gdshaderinc"

uniform vec3 high : source_color = vec3(0.150, 0.145, 0.330);
uniform vec3 back : source_color = vec3(0.400, 0.300, 0.480);
uniform vec3 rose : source_color = vec3(0.860, 0.500, 0.440);
uniform vec3 gold : source_color = vec3(1.000, 0.690, 0.360);
uniform vec3 below : source_color = vec3(0.160, 0.130, 0.190);

float torn(vec2 p) {
	// domain-warped, so the edges look drawn with a brush
	vec2 q = p + vec2(soft(p * 1.3 + 4.0), soft(p * 1.3 + 19.0)) * 0.9;
	return soft(q) * 0.5 + soft(q * 2.1 + 7.0) * 0.27 + soft(q * 4.3 + 3.0) * 0.15 + soft(q * 9.1) * 0.08;
}

void sky() {
	vec3 d = EYEDIR;
	vec3 sun = LIGHT0_ENABLED ? LIGHT0_DIRECTION : normalize(vec3(0.83, 0.34, -0.44));
	float up = max(d.y, 0.0);
	vec2 flat_sun = normalize(sun.xz);
	float toward = dot(normalize(d.xz + vec2(1e-5)), flat_sun) * 0.5 + 0.5; // 1 toward the sun, 0 away from it
	float near = pow(max(dot(d, sun), 0.0), 6.0);
	vec3 low = mix(back, mix(rose, gold, smoothstep(0.55, 1.0, toward)), smoothstep(0.12, 0.8, toward));
	vec3 mid = mix(mix(back, high, 0.45), mix(rose, back, 0.35), smoothstep(0.2, 0.95, toward));
	vec3 c = mix(low, mid, smoothstep(0.0, 0.26, up));
	c = mix(c, high, smoothstep(0.16, 0.85, up));
	c += gold * near * 0.35;
	if (AT_CUBEMAP_PASS) {
		// what lights the shade: cool from above, warm from the west, and a little of the ground's own colour from below
		COLOR = mix(c, below, smoothstep(0.02, -0.25, d.y));
	} else {
		if (d.y > 0.01) {
			vec2 p = d.xz / (d.y + 0.16);
			vec2 lit = flat_sun * 0.35;
			// high streaks drawn out along the wind
			vec2 s = vec2(dot(p, WIND) * 0.32, dot(p, vec2(-WIND.y, WIND.x)) * 1.5);
			float veil = smoothstep(0.50, 0.82, torn(s + 11.0)) * smoothstep(0.04, 0.3, d.y);
			c = mix(c, mix(mix(rose, back, 0.25), gold, near * 0.8 + 0.15 * toward) * 1.05, veil * 0.55);
			// low banks: dark violet bodies with a burning edge toward the sun
			float body = torn(p * 0.62 + 3.0);
			float edge = torn((p + lit) * 0.62 + 3.0);
			float bank = smoothstep(0.52, 0.66, body + 0.10 * smoothstep(0.35, 0.05, d.y)) * smoothstep(0.0, 0.10, d.y) * (1.0 - smoothstep(0.42, 0.72, d.y));
			float burn = smoothstep(0.0, 0.14, body - edge);
			vec3 shade = mix(back * 0.62, high, 0.35);
			vec3 light = mix(rose, gold * 1.25, toward);
			c = mix(c, mix(shade, light, burn * (0.35 + 0.65 * toward) + 0.18 * toward), bank * 0.88);
			// the first stars
			vec2 g = floor(p * 90.0);
			float star = step(0.9965, dot_of(g)) * smoothstep(0.35, 0.9, d.y) * (1.0 - bank) * (1.0 - toward * 0.6);
			c += vec3(0.8, 0.8, 1.0) * star * 0.5 * dot_of(g + 3.0);
		}
		float disc = dot(d, sun);
		c += vec3(1.0, 0.78, 0.45) * (smoothstep(0.99935, 0.9997, disc) * 6.0 + pow(max(disc, 0.0), 900.0) * 1.4 + pow(max(disc, 0.0), 60.0) * 0.22);
		COLOR = mix(c, mix(low, below, smoothstep(0.0, -0.3, d.y)), smoothstep(0.012, -0.01, d.y));
	}
}
