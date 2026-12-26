shader_type spatial;
render_mode cull_disabled;
// Armour. Plate and mail are metal or not, with nothing between; cloth and leather are matt.
#include "common.gdshaderinc"

uniform sampler2D base : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
uniform sampler2D bumps : hint_normal, filter_linear_mipmap_anisotropic, repeat_disable;
uniform sampler2D orm : hint_default_white, filter_linear_mipmap, repeat_disable; // shade, roughness, metal

varying vec3 facing; // how much of each colour it mirrors when looked at straight
varying float plate;

void vertex() {
	if (!IN_SHADOW_PASS) { // shadows would fall on themselves
		float k = nearer(-(MODELVIEW_MATRIX * vec4(VERTEX, 1.0)).z, MARK.z * 255.0);
		PROJECTION_MATRIX[2][2] = PROJECTION_MATRIX[2][2] * k + FARTHEST * (k - 1.0);
		PROJECTION_MATRIX[3][2] *= k;
	}
}

void fragment() {
	vec3 c = as_light(texture(base, UV).rgb);
	vec3 s = texture(orm, UV).rgb;
	plate = smoothstep(0.35, 0.75, s.b);
	ROUGHNESS = mix(max(s.g, 0.68), clamp(s.g, 0.3, 0.7), plate);
	// silver short of chalk and white wool short of a lamp in the sun; a little of its own colour stays where there is nothing to mirror
	float pale = smoothstep(0.2, 0.7, c.g);
	c *= 1.0 - mix(0.42, 0.25, plate) * pale;
	METALLIC = 0.85 * plate;
	facing = mix(vec3(0.04), c, METALLIC);
	// blackened steel and bronze a little brighter than the weak sky would show them
	c *= 1.0 + 0.5 * plate * (1.0 - pale);
	ALBEDO = as_shown(c);
	NORMAL = bumped(NORMAL, VERTEX, UV, texture(bumps, UV).rg);
	AO = s.r;
	EMISSION = as_shown(smart(c));
}

void light() {
	vec3 power = ATTENUATION * LIGHT_COLOR;
	DIFFUSE_LIGHT += max(dot(NORMAL, LIGHT), 0.0) * power / PI;
	vec3 spot = shine(NORMAL, LIGHT, VIEW, ROUGHNESS, facing) * power * SPECULAR_AMOUNT;
	// the light shines on plate as a bright spot, not as a second lamp that drowns the chest in its glow
	float glare = plate * max(max(spot.r, max(spot.g, spot.b)) - 1.0, 0.0);
	SPECULAR_LIGHT += spot * (1.0 + glare / (1.0 + 0.5 * glare)) / (1.0 + glare);
}
