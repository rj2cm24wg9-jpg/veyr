shader_type spatial;
render_mode specular_schlick_ggx;

// The baked palette uses alpha tenths for cloth, brass and hot enamel.
varying vec3 paint;
varying float finish;

void vertex() {
	paint = OUTPUT_IS_SRGB ? COLOR.rgb : pow(COLOR.rgb, vec3(2.2));
	finish = COLOR.a;
}

void fragment() {
	float brass = step(0.05, finish);
	float hot = step(0.15, finish);
	float edge = 1.0 - max(dot(NORMAL, VIEW), 0.0);
	ALBEDO = paint;
	ROUGHNESS = mix(0.88, 0.38, brass);
	METALLIC = 0.32 * brass;
	EMISSION = paint * (0.24 + hot * 4.0) + vec3(0.09, 0.05, 0.13) * edge * edge;
}
