shader_type spatial;
render_mode unshaded, shadows_disabled;

varying float warmth;
varying vec2 pane;

void vertex() {
	warmth = INSTANCE_CUSTOM.r;
	// Kit.house uses a 75 by 70 cm pane. Keep the timber return on its sides.
	pane = VERTEX.xy / vec2(0.375, 0.35);
}

void fragment() {
	vec2 p = abs(pane);
	vec2 aa = max(fwidth(pane), vec2(0.01));
	vec2 edge = smoothstep(vec2(0.84) - aa, vec2(0.84) + aa, p);
	vec2 bar = 1.0 - smoothstep(vec2(0.048) - aa, vec2(0.048) + aa, p);
	float wood = max(max(edge.x, edge.y), max(bar.x, bar.y));
	vec3 glass = mix(vec3(0.94, 0.39, 0.13), vec3(1.32, 0.83, 0.38), warmth);
	glass *= 1.0 - 0.19 * dot(p, p) - 0.10 * pane.y;
	ALBEDO = mix(glass, vec3(0.24, 0.115, 0.09), wood);
}
