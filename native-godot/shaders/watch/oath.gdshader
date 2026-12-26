shader_type spatial;

// Marker palette alpha in tenths: carving, copper, bone inlay, flame.
varying vec3 paint;
varying vec3 glow;

void vertex() {
	paint = OUTPUT_IS_SRGB ? COLOR.rgb : pow(COLOR.rgb, vec3(2.2));
	vec3 offset = vec3(abs(VERTEX.x), VERTEX.yz) - vec3(1.254, 1.88, 0.22);
	float wind = sin(TIME * 4.1 + 2.5 * VERTEX.x);
	float spill = (0.28 + wind * 0.042) / (0.32 + dot(offset, offset));
	glow = vec3(1.0, 0.38, 0.075) * spill;
	if (COLOR.a > 0.25) {
		float h = max(0.0, VERTEX.y - 1.7);
		VERTEX.x += h * (0.12 * wind - 0.11);
		VERTEX.y += h * 0.12 * sin(TIME * 7.5 + VERTEX.x * 5.0);
		glow = mix(vec3(3.0, 1.62, 0.43), vec3(1.24, 0.23, 0.02), h * 1.45);
	} else if (COLOR.a > 0.15) {
		glow += paint * 0.93;
	}
}

void fragment() {
	ALBEDO = paint;
	ROUGHNESS = mix(0.82, 0.39, step(0.05, COLOR.a));
	float rim = 1.0 - max(0.0, dot(NORMAL, VIEW));
	EMISSION = glow + paint * 0.16 + vec3(0.12, 0.07, 0.19) * rim * rim;
}
