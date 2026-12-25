shader_type spatial;
// The hills outside Hearthfen. The land's own colour (WildsShape.color) says what grows there: green is grass and moss,
// violet-brown is heather over old leaves, grey is bare rock; steep ground is rock too.

#include "ground.gdshaderinc"

varying vec3 place;
varying vec3 up;
varying vec3 paint_here;

void vertex() {
	place = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	up = NORMAL;
	paint_here = paint_of(COLOR.rgb);
}

void fragment() {
	vec2 at = place.xz;
	float far = length(VERTEX);
	vec3 n = normalize(up);
	float nA = soft(at * 0.9);
	float nB = soft(at * 0.9 + 37.0);
	float ragged = soft(at * 3.7 + 11.0) * 0.62 + soft(at * 9.0 + 5.0) * 0.38 - 0.5;
	float broad = soft(at * 0.21 + 60.0);
	float wide = soft(at * 0.047 + 9.0);
	vec3 c = paint_here;
	// red over green: heather; blue over green: rock
	float heath = smoothstep(-0.06, 0.38, (c.r - c.g) / max(c.g, 0.001) + ragged * 0.35);
	float bare = smoothstep(0.1, 0.62, (c.b - c.g) / max(c.g, 0.001) + ragged * 0.3);
	float steep = smoothstep(0.9, 0.74, n.y + ragged * 0.12);
	float rock = max(bare, steep);
	float drift = smoothstep(0.42, 0.62, broad * 0.65 + nA * 0.35 + ragged * 0.25);
	float patch_ = smoothstep(0.58, 0.72, soft(at * 0.31 + 90.0) * 0.7 + nB * 0.3 + ragged * 0.2);
	int kind[6] = { GRASS, MOSS, LITTER, DIRT, ROCK, CLIFF };
	float w[6];
	w[0] = (1.0 - heath) * (1.0 - drift);
	w[1] = max((1.0 - heath) * drift, heath * 0.62 * smoothstep(0.3, 0.6, nB + ragged * 0.4));
	w[2] = heath * (1.0 - patch_);
	w[3] = patch_ * 0.8;
	for (int i = 0; i < 4; i++) {
		w[i] *= 1.0 - rock;
	}
	w[4] = rock * (1.0 - steep * 0.8);
	w[5] = rock * steep;
	vec3 heather = mix(vec3(0.128, 0.076, 0.082), vec3(0.150, 0.100, 0.062), nA);
	vec3 paint[6];
	paint[0] = mix(vec3(0.105, 0.128, 0.034), vec3(0.165, 0.142, 0.045), smoothstep(0.35, 0.8, wide * 0.5 + nA * 0.5));
	paint[1] = mix(mix(vec3(0.075, 0.102, 0.026), vec3(0.115, 0.128, 0.032), nB), heather, heath);
	paint[2] = mix(vec3(0.150, 0.088, 0.050), heather, 0.5);
	paint[3] = vec3(0.165, 0.112, 0.072);
	paint[4] = mix(vec3(0.190, 0.168, 0.170), vec3(0.150, 0.138, 0.160), broad);
	paint[5] = mix(vec3(0.180, 0.158, 0.158), vec3(0.135, 0.124, 0.145), nB);
	// steep faces are read from the side they face, not from above, where the scan would smear
	bool aside = n.y < 0.66;
	vec2 from = aside ? (abs(n.x) > abs(n.z) ? place.zy : place.xy) : at;
	Ground g = lay(kind, w, paint, from, dFdx(from), dFdy(from), far);
	ALBEDO = g.color * (0.8 + 0.4 * (wide * 0.55 + broad * 0.45));
	AO = mix(0.62, 1.0, smoothstep(0.1, 0.6, g.high));
	AO_LIGHT_AFFECT = 0.25;
	ROUGHNESS = g.rough;
	SPECULAR = 0.18;
	vec3 lean = aside ? vec3(0.0, -g.lean.y, 0.0) : vec3(g.lean.x, 0.0, g.lean.y);
	NORMAL = normalize((VIEW_MATRIX * vec4(n + lean, 0.0)).xyz);
}
