shader_type spatial;
render_mode unshaded, cull_front, depth_draw_never;

varying vec3 grove;

void vertex() {
	grove = VERTEX;
}

void fragment() {
	// Drift across the tree line in local metres, without a UV seam.
	vec2 p = grove.xz;
	float t = TIME * 0.24;
	float swell = sin(p.x * 0.68 + t) + sin(p.y * 0.91 - t * 1.3);
	float eddy = sin(dot(p, vec2(1.84, -1.39)) + t * 2.3 + swell);
	float h = grove.y - 0.32 * swell - 0.12 * eddy;
	float bank = 1.0 - smoothstep(-0.9, 2.85, h);
	float ribbon = 1.0 - smoothstep(0.03, 0.38, abs(h - 1.31 + 0.18 * eddy));
	float lit = smoothstep(7.4, 12.5, dot(p, vec2(-0.66, -0.75)));
	vec3 shadow = mix(vec3(0.21, 0.15, 0.34), vec3(0.55, 0.43, 0.66), smoothstep(-0.4, 1.92, h));
	vec3 pigment = mix(shadow, vec3(1.0, 0.65, 0.31), lit * smoothstep(0.2, 2.5, h));
	float density = bank * 0.8 + ribbon * 0.17 + lit * 0.32 * (1.0 - smoothstep(1.4, 3.0, h));
	// Feather both edges, including where the forest floor dips below the glade.
	density *= smoothstep(-1.65, 0.48, grove.y) * (1.0 - smoothstep(2.8, 3.96, grove.y));
	// Show the far bank only. The near arc must never cover a wind-up or floor mark.
	float far_bank = smoothstep(0.04, 0.38, abs(dot(NORMAL, VIEW)));
	float distance_fade = 1.0 - smoothstep(32.0, 46.0, length(NODE_POSITION_WORLD - CAMERA_POSITION_WORLD));
	ALBEDO = OUTPUT_IS_SRGB ? pigment : pigment * pigment;
	ALPHA = min(density, 0.92) * far_bank * smoothstep(3.0, 9.0, -VERTEX.z) * distance_fade;
}
