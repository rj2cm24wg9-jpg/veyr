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

void fragment() {
	float grain = sin(dot(stone, vec3(19.0, 43.0, 12.0)) + 2.2 * sin(stone.x * 15.0 + stone.z * 9.0));
	float moss = (1.0 - smoothstep(0.09, 0.53, stone.y + grain * 0.08)) * (1.0 - metal);
	ALBEDO = mix(pigment * (0.87 + 0.08 * grain), vec3(0.28, 0.31, 0.16), moss);
	METALLIC = metal * 0.54;
	ROUGHNESS = 0.91 - metal * 0.55;
	EMISSION = pigment * metal * 0.26 + vec3(1.0, 0.43, 0.09) * glint * (0.09 + metal * 1.55);
}
