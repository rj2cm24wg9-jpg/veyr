shader_type spatial;
// The deep's rock: the vertex colour, broken up by broad dry-brush strokes that follow the beds of the rock. No textures,
// so it costs the Series S no memory. Alpha below 1 is an ore that shines.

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
	ROUGHNESS = 0.95;
	EMISSION = paint * (1.0 - COLOR.a) * (0.5 + stroke);
}
