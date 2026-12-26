shader_type spatial;
// The deep's rock: the vertex colour, broken up by broad dry-brush strokes that follow the beds of the rock. No textures,
// so it costs the Series S no memory. Alpha below 1 is an ore that shines.

// 1 shows where the pick has cut: every face for itself, lighter above than below, and the stone gives a little light
// itself, as the web game's cave stone does (selfLit). For a tunnel no lamp stands in.
uniform float cut = 0.0;

varying vec3 place;

float grain(vec3 p) {
	vec3 i = floor(p);
	vec3 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	vec4 n = vec4(0.0, 57.0, 113.0, 170.0) + dot(i, vec3(1.0, 57.0, 113.0));
	vec4 a = fract(sin(mod(n, 6283.0)) * 4375.85);
	vec4 b = fract(sin(mod(n + 1.0, 6283.0)) * 4375.85);
	vec4 x = mix(a, b, f.x);
	vec2 y = mix(x.xz, x.yw, f.y);
	return mix(y.x, y.y, f.z);
}

void vertex() {
	place = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	float stroke = grain(place * vec3(1.3, 5.0, 1.3)) * 0.6 + grain(place * vec3(5.0, 11.0, 5.0)) * 0.4;
	vec3 paint = pow(COLOR.rgb, vec3(2.2));
	// shade leans violet, light leans warm
	ALBEDO = paint * mix(vec3(0.62, 0.58, 0.78), vec3(1.3, 1.2, 1.08), stroke);
	vec3 own = vec3(0.0);
	float rock = cut * (1.0 - smoothstep(-0.012, 0.004, COLOR.g - COLOR.r)); // soil is the one ground greener than it is red: its moss stays
	if (rock > 0.0) {
		vec3 face = normalize(cross(dFdy(place), dFdx(place)));
		face *= sign(dot(face, (INV_VIEW_MATRIX * vec4(VIEW, 0.0)).xyz)); // towards the eye, whichever way the renderer counts
		float lit = 0.5 + 0.5 * dot(face, normalize(vec3(0.45, 0.8, 0.3)));
		float beds = smoothstep(0.3, 0.7, grain(place * vec3(1.6, 6.5, 1.6) + 7.0));
		float chips = smoothstep(0.2, 0.8, grain(place * vec3(8.0, 15.0, 8.0)));
		float chipped = mix(1.0, (0.4 + 1.5 * lit) * mix(0.72, 1.2, beds) * mix(0.8, 1.2, chips), rock);
		ALBEDO *= chipped;
		// a fixed share as well, or coal stays black; the Compatibility renderer is much darker in a hole
		own = OUTPUT_IS_SRGB ? ALBEDO * 0.3 + vec3(0.040, 0.034, 0.036) * chipped * chipped : ALBEDO * 0.16 + vec3(0.012, 0.010, 0.011) * chipped * chipped;
	}
	ROUGHNESS = 0.95;
	EMISSION = paint * (1.0 - COLOR.a) * (0.5 + stroke) + own * rock;
}
