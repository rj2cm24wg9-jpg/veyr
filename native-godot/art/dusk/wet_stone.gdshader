shader_type spatial;
uniform sampler2D stone : source_color, filter_linear_mipmap_anisotropic, repeat_enable;

void fragment() {
	float side = abs(UV.x);
	vec2 uv = vec2(0.5 + UV.x * 0.45, UV.y / 4.4);
	vec3 cobble = texture(stone, uv).rgb;
	// Broken courses along the edge, with narrow dark joints and worn bevels.
	float course = UV.y * 1.85 + sign(UV.x) * 0.37 + side * 0.25;
	float block = fract(sin(floor(course) * 15.71) * 114.3);
	float seam = abs(fract(course) - 0.5);
	float bevel = 1.0 - smoothstep(0.41, 0.5, seam);
	float rim = smoothstep(0.59, 0.64, side) * (1.0 - smoothstep(0.76, 0.80, side));
	vec3 curb = mix(vec3(0.23, 0.19, 0.27), vec3(0.52, 0.43, 0.39), block);
	curb = (curb * 0.72 + cobble * 0.28) * (0.46 + 0.54 * bevel);
	float moss = smoothstep(0.76, 0.93, side + 0.09 * (cobble.g - cobble.r));
	// The exposed faces catch the violet sky at grazing angles. Keep the
	// joints, raised edges and moss dull, even under the doorway spill.
	float damp = smoothstep(0.14, 0.38, cobble.r) * (1.0 - smoothstep(0.48, 0.61, side));
	float grazing = 1.0 - clamp(dot(NORMAL, VIEW), 0.0, 1.0);
	EMISSION = vec3(0.09, 0.11, 0.19) * damp * grazing * grazing;
	vec3 paving = mix(cobble * vec3(0.78, 0.84, 0.98), curb, rim);
	ALBEDO = mix(paving, cobble * vec3(0.53, 0.82, 0.42), moss);
	ROUGHNESS = mix(0.94, 0.28, damp);
	SPECULAR = 0.48;
}
