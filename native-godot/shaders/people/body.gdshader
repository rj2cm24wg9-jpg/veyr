shader_type spatial;
// Skin that light sinks into, wet eyes, and the wearer's own clothes, which are also seen from within: up a wide sleeve, through
// a slit, down a collar.
render_mode cull_disabled;
#include "common.gdshaderinc"

uniform sampler2D base : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
uniform sampler2D bumps : hint_normal, filter_linear_mipmap_anisotropic, repeat_disable;
uniform sampler2D orm : hint_default_white, filter_linear_mipmap, repeat_disable; // shade, roughness, how far it is the coat's cloth
uniform vec3 tint[7]; // PersonLook.tints

varying vec4 kind; // x skin, y eye, zw how far across the eye, 0.5 its middle
varying vec3 dye;
varying float glint;

void vertex() {
	kind = CUSTOM0;
	int slot = int(MARK.w * 255.0 + 0.5);
	dye = slot == 2 ? mix(tint[1], tint[2], MARK.y) : tint[slot];
	// skin in the shade of the hair goes a little redder: some light still comes through it
	dye *= 1.0 - vec3(0.5, 0.62, 0.68) * MARK.x;
	if (!IN_SHADOW_PASS) { // shadows would fall on themselves
		float k = nearer(-(MODELVIEW_MATRIX * vec4(VERTEX, 1.0)).z, MARK.z * 255.0);
		PROJECTION_MATRIX[2][2] = PROJECTION_MATRIX[2][2] * k + FARTHEST * (k - 1.0);
		PROJECTION_MATRIX[3][2] *= k;
	}
}

void fragment() {
	vec3 painted = as_light(texture(base, UV).rgb);
	vec3 s = texture(orm, UV).rgb;
	vec3 c = painted * dye * mix(vec3(1.0), tint[3], s.b);
	// a quiet iris inside a dark ring, a white that is not paper, and the shade of the upper lid
	vec2 across = kind.zw * 2.0 - 1.0;
	float ring = length(across);
	vec3 eye = mix(c, vec3(dot(c, vec3(0.3, 0.59, 0.11))), c.b > c.r ? 0.5 : 0.0);
	eye *= 1.0 - 0.8 * smoothstep(0.32, 0.44, ring) * (1.0 - smoothstep(0.44, 0.54, ring));
	eye *= 0.85 - 0.45 * smoothstep(0.1, 0.5, across.y);
	c = mix(c, eye, kind.y);
	// the painters' reddest reds, round the eyes above all, look sore in warm light
	vec3 calm = c * max(vec3(1.0), 0.37 * painted.r / max(painted.ggg, vec3(0.01)));
	c.gb = mix(c.gb, calm.gb, 0.75 * kind.x);
	ALBEDO = as_shown(c);
	NORMAL = bumped(NORMAL, VERTEX, UV, texture(bumps, UV).rg);
	ROUGHNESS = max(s.g, 0.3 * kind.y);
	SPECULAR = mix(0.5, 0.3, kind.y);
	AO = s.r;
	// the bit of sky or window every wet eye mirrors, high on one side, as bright as the light about
	glint = kind.y * (1.0 - smoothstep(0.05, 0.12, distance(across, vec2(-0.16, 0.1))));
	EMISSION = as_shown(vec3(0.02 * glint) + smart(c));
}

void light() {
	float nl = dot(NORMAL, LIGHT);
	vec3 power = ATTENUATION * LIGHT_COLOR;
	// what sinks into skin on the lit side comes out a little past the edge of it, red furthest
	vec3 deep = kind.x * vec3(0.2, 0.12, 0.09);
	DIFFUSE_LIGHT += max((nl + deep) / (1.0 + deep), vec3(0.0)) * power / PI;
	vec3 spot = shine(NORMAL, LIGHT, VIEW, ROUGHNESS, vec3(0.04));
	// a thin oily film over the matt skin
	spot += kind.x * clamp(nl, 0.0, 1.0) * 0.05 * pow(max(dot(NORMAL, normalize(LIGHT + VIEW)), 0.0), 70.0) / PI;
	spot += glint * 0.35 * clamp(nl * 0.5 + 0.5, 0.0, 1.0) / PI;
	SPECULAR_LIGHT += spot * power * SPECULAR_AMOUNT;
}
