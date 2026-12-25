shader_type spatial;
// Hearthfen's floor, read from a plan of the village (art/look/hearthfen_plan.png): where the way is worn, where it is
// cobbled, where the soil lies bare, and the shade at the foot of things.

#include "ground.gdshaderinc"

uniform sampler2D plan : filter_linear_mipmap, repeat_disable;
const float LAND = 180.0;

varying vec3 place;
varying float flat_;

void vertex() {
	place = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	flat_ = NORMAL.y;
}

void fragment() {
	vec2 at = place.xz;
	float far = length(VERTEX);
	float nA = soft(at * 0.9);
	float nB = soft(at * 0.9 + 37.0);
	float ragged = soft(at * 3.7 + 11.0) * 0.62 + soft(at * 9.0 + 5.0) * 0.38 - 0.5;
	float broad = soft(at * 0.21 + 60.0);
	float wide = soft(at * 0.047 + 9.0);
	vec4 p = texture(plan, (at + (vec2(nA, nB) - 0.5) * 0.9) / LAND + 0.5);
	float way = smoothstep(0.32, 0.6, p.r + ragged * 0.55);
	float stone = smoothstep(0.32, 0.62, p.g + ragged * 0.5);
	float soil = smoothstep(0.28, 0.62, p.b + ragged * 0.6 + (nB - 0.5) * 0.3) * (1.0 - way);
	// earth has crept over the cobbles here and there
	float silt = smoothstep(0.52, 0.72, broad * 0.5 + nA * 0.5 + ragged * 0.25) * 0.8;
	stone *= 1.0 - silt;
	// where the pit has been dug to its edge: earth, read from the side
	bool side = flat_ < 0.5;
	if (side) {
		way = 1.0;
		soil = stone = 0.0;
	}
	float open = (1.0 - way) * (1.0 - soil);
	float drift = smoothstep(0.42, 0.62, broad * 0.65 + nA * 0.35 + ragged * 0.25);
	// under the wood's edge last year's leaves lie thick
	float wood = smoothstep(34.0, 46.0, length(at) + (broad - 0.5) * 14.0);
	float leafy = wood * smoothstep(0.4, 0.66, wide * 0.4 + nB * 0.35 + broad * 0.25 + ragged * 0.2);
	int kind[6] = { GRASS, MOSS, LITTER, DIRT, COBBLE, MUD };
	float w[6];
	w[0] = open * (1.0 - drift) * (1.0 - leafy);
	w[1] = open * drift * (1.0 - leafy);
	w[2] = open * leafy + soil * wood * 0.7;
	w[3] = way + soil * (1.0 - wood * 0.7);
	w[4] = 0.0;
	w[5] = way * smoothstep(0.55, 0.75, broad * 0.6 + nB * 0.4) * 0.7;
	for (int i = 0; i < 6; i++) {
		w[i] *= 1.0 - stone;
	}
	w[4] = stone;
	vec3 paint[6];
	paint[0] = mix(vec3(0.105, 0.128, 0.034), vec3(0.165, 0.142, 0.045), smoothstep(0.35, 0.8, wide * 0.5 + nA * 0.5));
	paint[1] = mix(vec3(0.075, 0.102, 0.026), vec3(0.115, 0.128, 0.032), nB);
	paint[2] = mix(vec3(0.150, 0.082, 0.040), vec3(0.120, 0.078, 0.050), nA);
	paint[3] = mix(vec3(0.190, 0.130, 0.080), vec3(0.150, 0.102, 0.066), broad);
	paint[4] = mix(vec3(0.225, 0.200, 0.190), vec3(0.170, 0.158, 0.168), nB);
	paint[5] = vec3(0.092, 0.062, 0.042);
	vec2 from = side ? vec2(place.x + place.z, place.y) : at;
	Ground g = lay(kind, w, paint, from, dFdx(from), dFdy(from), far);
	// the land is not one tone: broad drifts of light and shade
	vec3 c = g.color * (0.82 + 0.36 * (wide * 0.55 + broad * 0.45));
	// what stands on the ground takes the sky from it
	float shade = p.a;
	ALBEDO = c * (1.0 - 0.45 * shade);
	AO = (1.0 - 0.72 * shade) * mix(0.62, 1.0, smoothstep(0.1, 0.6, g.high));
	AO_LIGHT_AFFECT = 0.25;
	ROUGHNESS = g.rough;
	SPECULAR = 0.18;
	if (!side) {
		NORMAL = normalize((VIEW_MATRIX * vec4(g.lean.x, 1.0, g.lean.y, 0.0)).xyz);
	}
}
