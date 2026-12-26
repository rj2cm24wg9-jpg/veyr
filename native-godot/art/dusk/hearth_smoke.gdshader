shader_type spatial;
render_mode unshaded, depth_draw_never, cull_disabled;

// A single soft ribbon per flue. Keep the base fixed and carry the top
// downwind in world space so walking round the house never flips the wind.
varying float phase;
varying float fade;
void vertex() {
	vec3 flue = MODEL_MATRIX[3].xyz;
	float rise = 1.0 - UV.y;
	phase = dot(flue.xz, vec2(0.47, 0.73));
	fade = 1.0 - smoothstep(32.0, 56.0, distance(CAMERA_POSITION_WORLD, flue));
	vec3 wind = vec3(1.45, 0.0, -0.56) * rise * rise;
	vec3 world = flue + wind + INV_VIEW_MATRIX[0].xyz * VERTEX.x;
	world.y += 4.8 * rise;
	POSITION = PROJECTION_MATRIX * VIEW_MATRIX * vec4(world, 1.0);
}

void fragment() {
	float rise = 1.0 - UV.y;
	float wave = rise * 10.0 - TIME * 1.65 + phase;
	float curl = sin(wave) + 0.32 * sin(wave * 2.3 + phase);
	float x = UV.x - 0.5 - rise * 0.083 * curl;
	float width = 0.056 + rise * (0.25 + 0.05 * sin(wave * 1.7));
	float haze = 1.0 - smoothstep(0.0, width, abs(x));
	float core = 1.0 - smoothstep(0.0, width * 0.64, abs(x + rise * 0.032));
	ALBEDO = mix(vec3(0.26, 0.21, 0.32), vec3(0.92, 0.72, 0.59), smoothstep(0.1, 0.85, rise));
	ALPHA = fade * (haze * 0.32 + core * 0.19) * (1.0 - smoothstep(0.12, 0.98, rise));
}
