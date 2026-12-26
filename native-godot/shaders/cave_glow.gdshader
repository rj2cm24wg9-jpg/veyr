shader_type spatial;
// Crystals and glow-caps: the colour each one is given, which it also gives off itself.

void fragment() {
	vec3 paint = pow(COLOR.rgb, vec3(2.2));
	float edge = 1.0 - clamp(dot(NORMAL, VIEW), 0.0, 1.0);
	ALBEDO = paint;
	ROUGHNESS = 0.35;
	EMISSION = paint * (0.45 + 0.9 * edge * edge);
}
