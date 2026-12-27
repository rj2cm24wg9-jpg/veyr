shader_type spatial;

varying vec3 stone;

void vertex() {
	stone = VERTEX;
}

float fleck(vec2 p) {
	vec2 i = floor(p);
	vec2 f = smoothstep(vec2(0.0), vec2(1.0), fract(p));
	vec4 n = fract(sin(dot(i, vec2(17.0, 71.0)) + vec4(0.0, 17.0, 71.0, 88.0)) * 2134.0);
	return mix(mix(n.x, n.y, f.x), mix(n.z, n.w, f.x), f.y);
}

void fragment() {
	vec2 p = stone.xz + stone.y * vec2(0.62, 0.83);
	float grain = fleck(p * 41.0);
	float growth = smoothstep(0.68, 0.97, fleck(p * 3.6) * 0.78 + grain * 0.36);
	float inlay = step(0.05, COLOR.a);
	vec3 lichen = mix(vec3(0.14, 0.19, 0.11), vec3(0.48, 0.51, 0.24), grain);
	vec3 pigment = mix(COLOR.rgb * (0.83 + grain * 0.32), lichen, growth * (1.0 - inlay));
	ALBEDO = OUTPUT_IS_SRGB ? pigment : pigment * pigment;
	ROUGHNESS = 0.93 - inlay * 0.41;
	METALLIC = 0.33 * inlay;
	EMISSION = ALBEDO * (0.15 + inlay * 0.21);
}
