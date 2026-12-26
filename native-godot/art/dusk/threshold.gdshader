shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, shadows_disabled;

varying float warmth;
varying float fade;
void vertex() {
	warmth = INSTANCE_CUSTOM.r;
	fade = 1.0 - smoothstep(15.0, 28.0, distance(CAMERA_POSITION_WORLD, MODEL_MATRIX[3].xyz));
}

void fragment() {
	// The door fills the narrow end. The penumbra widens across the ground.
	float reach = UV.y;
	float across = abs(UV.x - 0.5);
	float beam = 1.0 - smoothstep(0.17 - reach * 0.12, 0.20 + reach * 0.30, across);
	float falloff = (1.0 - reach) * (1.0 - reach);
	ALBEDO = mix(vec3(1.0, 0.40, 0.09), vec3(1.0, 0.66, 0.24), warmth);
	ALPHA = fade * beam * falloff * (0.36 + 0.28 * warmth);
}
