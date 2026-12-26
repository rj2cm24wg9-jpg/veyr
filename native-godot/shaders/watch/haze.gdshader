shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_never;

varying vec3 point;

void vertex() {
	point = VERTEX;
}

void fragment() {
	// Follow the perimeter in world space so there is no seam behind the marker.
	vec2 p = point.xz;
	float wind = TIME * 0.38;
	float ridge = sin(p.x * 0.58 + wind) + sin(p.y * 0.85 + wind * 1.41);
	float wisp = sin(dot(p, vec2(1.73, 1.22)) + wind * 2.4 + point.y * 4.4);
	float level = UV.y + 0.11 * ridge + 0.042 * wisp;
	float bank = smoothstep(0.26, 0.96, level);
	float trail = 1.0 - smoothstep(0.0, 0.09, abs(level - 0.56));
	vec3 dusk = mix(vec3(0.62, 0.48, 0.68), vec3(0.97, 0.73, 0.55), 0.5 + 0.25 * ridge);
	// A cooler bank behind the northern oath carving frames the paired flames.
	float north = smoothstep(11.0, 15.6, -p.y);
	dusk = mix(dusk, vec3(0.32, 0.23, 0.48), north * 0.91);
	bank = mix(bank, smoothstep(0.04, 0.69, level), north);
	ALBEDO = OUTPUT_IS_SRGB ? dusk : dusk * dusk;
	ALPHA = ((0.58 + north * 0.21) * bank + 0.18 * trail) * smoothstep(2.0, 7.0, -VERTEX.z);
}
