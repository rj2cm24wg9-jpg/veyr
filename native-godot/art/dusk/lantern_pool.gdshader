shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, shadows_disabled;

varying float fade;
void vertex() {
	fade = 1.0 - smoothstep(10.0, 17.0, distance(CAMERA_POSITION_WORLD, MODEL_MATRIX[3].xyz));
}

void fragment() {
	vec2 p = 2.0 * UV - 1.0;
	float light = max(0.0, 1.0 - dot(p, p));
	// A wide copper edge and a smaller golden centre. Keep the road grain visible.
	ALBEDO = mix(vec3(0.72, 0.23, 0.04), vec3(1.0, 0.57, 0.14), light * light);
	ALPHA = 0.52 * light * light * light * fade;
}
