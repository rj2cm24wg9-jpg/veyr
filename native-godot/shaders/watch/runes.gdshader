shader_type spatial;

varying vec3 pigment;
varying float metal;
varying float glint;
varying vec3 stone;

void vertex() {
	pigment = OUTPUT_IS_SRGB ? COLOR.rgb : COLOR.rgb * COLOR.rgb;
	metal = step(0.05, COLOR.a);
	stone = VERTEX;
	// The four baskets are a square at radius 10.8, starting 30 degrees from +Z.
	// Fold into one quadrant for the nearest flame, without extra light nodes.
	vec2 axes = mat2(vec2(0.965926, -0.258819), vec2(0.258819, 0.965926)) * VERTEX.xz;
	vec2 offset = abs(axes) - vec2(7.63675);
	float height = VERTEX.y - 2.65;
	float flicker = 0.89 + 0.11 * sin(TIME * 6.0 + dot(VERTEX.xz, vec2(3.3, 4.2)));
	glint = flicker / (1.0 + dot(offset, offset) + height * height);
}

float fleck(vec2 p) {
	vec2 i = floor(p);
	vec2 f = smoothstep(vec2(0.0), vec2(1.0), fract(p));
	vec4 n = fract(sin(dot(i, vec2(17.0, 71.0)) + vec4(0.0, 17.0, 71.0, 88.0)) * 2134.0);
	return mix(mix(n.x, n.y, f.x), mix(n.z, n.w, f.x), f.y);
}

void fragment() {
	vec2 p = stone.xz + stone.y * vec2(0.62, 0.83);
	float grain = fleck(p * 37.0);
	float patches = fleck(p * 4.3);
	float moss = (1.0 - smoothstep(0.15, 0.54, stone.y + 0.55 * (patches - 0.5) + grain * 0.13)) * (1.0 - metal);
	vec3 lichen = mix(vec3(0.14, 0.19, 0.11), vec3(0.41, 0.45, 0.22), grain);
	vec3 rock = pigment * (0.56 + 0.32 * patches + 0.24 * grain);
	ALBEDO = mix(mix(rock, pigment, metal), OUTPUT_IS_SRGB ? lichen : lichen * lichen, moss);
	METALLIC = metal * 0.54;
	ROUGHNESS = 0.91 - metal * 0.55;
	EMISSION = pigment * metal * 0.26 + vec3(1.0, 0.43, 0.09) * glint * (0.09 + metal * 1.55);
}
