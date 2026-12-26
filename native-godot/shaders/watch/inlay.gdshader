shader_type spatial;

uniform vec2 centre;
uniform float radius;
varying vec2 stone;

void vertex() {
	stone = (VERTEX.xz - centre) * (10.0 / radius);
	NORMAL = vec3(0.0, 1.0, 0.0);
}

float grain(vec2 p) {
	vec2 i = floor(p);
	vec2 f = smoothstep(vec2(0.0), vec2(1.0), fract(p));
	vec4 n = fract(sin(dot(i, vec2(17.0, 71.0)) + vec4(0.0, 17.0, 71.0, 88.0)) * 2134.0);
	return mix(mix(n.x, n.y, f.x), mix(n.z, n.w, f.x), f.y);
}

void fragment() {
	float r = length(stone);
	float outer = step(6.0, r);
	float band = r - mix(2.93, 9.02, outer);
	float angle = atan(stone.y, stone.x + 0.00001) / TAU;
	float block = angle * mix(16.0, 48.0, outer) + 0.5;
	float aa = clamp(fwidth(r), 0.006, 0.075);
	float grit = grain(stone * 31.0);
	float growth = grain(stone * 2.7) + 0.42 * grain(stone * 9.6) + 0.21 * grit;
	float border = abs(band) - mix(0.84, 1.12, outer) + 0.12 * (growth - 0.8);
	if (border > 0.0) {
		discard;
	}
	// Cut radial flagstones, with moss creeping from the broken edges and joints.
	float joint = min(fract(block), 1.0 - fract(block)) * 1.16;
	float edge = min(joint, -border) + 0.018 * (grit - 0.5);
	float facet = fract(sin(floor(block) * 26.4) * 923.7);
	vec3 slate = mix(vec3(0.21, 0.18, 0.26), vec3(0.47, 0.39, 0.39), facet * 0.42 + growth * 0.35);
	slate *= 0.44 + 0.56 * smoothstep(0.01, 0.055, edge);
	slate += 0.12 * (1.0 - smoothstep(0.0, 0.033, abs(edge - 0.065)));
	float moss = smoothstep(0.87, 1.21, growth + 0.43 * (1.0 - smoothstep(0.0, 0.25, edge)));
	slate = mix(slate, mix(vec3(0.16, 0.23, 0.13), vec3(0.48, 0.53, 0.22), grit), moss);

	// Eight standing stones share an axis with the lozenges. Split the paired
	// copper strands around each bone pin, then braid them back together.
	float pin = abs(fract(angle * 8.0 + 0.5) - 0.5) * r * TAU / 8.0;
	float diamond = abs(band) + pin * 0.88;
	float wire = abs(abs(band) - max(0.135, 0.49 - pin * 0.88));
	float fillet = abs(abs(band) - 0.61);
	float cut = min(min(wire, fillet), abs(diamond - 0.22));
	float metal = 1.0 - smoothstep(0.023, 0.025 + aa, cut);
	float bone = 1.0 - smoothstep(0.095, 0.10 + aa, diamond);
	float wear = 1.0 - 0.75 * moss;
	vec3 copper = mix(vec3(0.62, 0.30, 0.14), vec3(0.96, 0.67, 0.32), grit);
	vec3 pigment = mix(slate, copper, metal * wear);
	pigment = mix(pigment, vec3(0.97, 0.85, 0.62), bone);
	ALBEDO = OUTPUT_IS_SRGB ? pigment : pigment * pigment;
	ROUGHNESS = 0.93 - 0.44 * metal * wear;
	METALLIC = 0.29 * metal * wear;
	EMISSION = ALBEDO * (0.14 + 0.27 * metal * wear);
}
