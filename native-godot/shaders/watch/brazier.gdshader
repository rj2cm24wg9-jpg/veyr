shader_type spatial;

// All four baskets, coals and cinders share one surface and Hearthfen's existing lights.
varying vec3 pigment;
varying float heat;

void vertex() {
	pigment = OUTPUT_IS_SRGB ? COLOR.rgb : COLOR.rgb * COLOR.rgb;
	heat = 0.0;
	float seed = dot(VERTEX.xz, vec2(3.3, 4.2));
	if (COLOR.a > 0.25) {
		float origin = round((COLOR.a * 10.0 - 3.0) * 4.0) * 0.25;
		float rise = fract(TIME * 0.65 + origin * 0.73);
		VERTEX.x += rise * (0.72 + 0.25 * sin(seed + 9.0 * rise));
		VERTEX.y = 1.64 + 2.2 * rise + VERTEX.y - origin;
		heat = 2.8 * (1.0 - rise);
	} else if (COLOR.a > 0.15) {
		float h = max(0.0, VERTEX.y - 2.55);
		float gust = sin(TIME * 6.0 + seed + h * 3.0);
		VERTEX.x += h * (0.18 + gust * 0.14);
		VERTEX.y += h * 0.17 * sin(TIME * 8.0 + seed);
		pigment = mix(vec3(1.0, 0.69, 0.16), pigment, smoothstep(0.0, 0.65, h));
		heat = 2.0 - h * 1.35;
	}
}

void fragment() {
	ALBEDO = pigment;
	ROUGHNESS = 0.62;
	EMISSION = pigment * (0.16 + heat);
}
