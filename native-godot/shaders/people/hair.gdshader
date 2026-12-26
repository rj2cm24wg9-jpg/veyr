shader_type spatial;
render_mode cull_disabled, alpha_to_coverage;
// Hair, beard, brows and lashes: cut to strands, never mixed with what is behind them, so the order of drawing is no matter.
#include "common.gdshaderinc"

uniform sampler2D base : source_color, filter_linear_mipmap_anisotropic, repeat_disable; // grey strands, alpha
uniform vec3 tint[7]; // PersonLook.tints

varying vec4 kind; // x loose edge, y lower lash
varying vec3 dye;
varying vec3 along;

void vertex() {
	kind = CUSTOM0;
	dye = tint[int(MARK.w * 255.0 + 0.5)];
	if (!IN_SHADOW_PASS) { // shadows would fall on themselves
		float k = nearer(-(MODELVIEW_MATRIX * vec4(VERTEX, 1.0)).z, MARK.z * 255.0);
		PROJECTION_MATRIX[2][2] = PROJECTION_MATRIX[2][2] * k + FARTHEST * (k - 1.0);
		PROJECTION_MATRIX[3][2] *= k;
	}
}

void fragment() {
	vec4 painted = texture(base, UV);
	vec3 grey = as_light(painted.rgb);
	float strand = grey.g;
	vec3 c = grey * dye * (1.0 + 3.0 * kind.y);
	ALBEDO = as_shown(c);
	// a loose edge of a sheet ends in strands; the lower lashes are few, fine and pale
	ALPHA = min(painted.a - 0.25 * kind.y, 1.0 - kind.x + (strand - 0.22) * 0.9);
	ALPHA_SCISSOR_THRESHOLD = 0.45;
	ALPHA_ANTIALIASING_EDGE = 0.3;
	ALPHA_TEXTURE_COORDINATE = UV * vec2(textureSize(base, 0));
	EMISSION = as_shown(smart(c));
	ROUGHNESS = 0.75;
	SPECULAR = 0.25; // the sky's reflection turns dark hair grey and blue
	vec3 up = (VIEW_MATRIX * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
	along = normalize(up - NORMAL * dot(up, NORMAL) + NORMAL * (strand - 0.22) * 0.5 + 1e-4);
}

void light() {
	float nl = dot(NORMAL, LIGHT);
	vec3 power = ATTENUATION * LIGHT_COLOR;
	// a mass of threads has no hard edge to its shade
	DIFFUSE_LIGHT += clamp((nl + 0.25) / 1.25, 0.0, 1.0) * power / PI;
	// threads shine in a band across them, not in a spot
	float th = dot(along, normalize(LIGHT + VIEW));
	float band = pow(max(1.0 - th * th, 0.0), 30.0) * clamp(nl * 2.0 + 0.3, 0.0, 1.0);
	SPECULAR_LIGHT += power * band * 0.1 * (0.04 + ALBEDO) / PI * SPECULAR_AMOUNT;
}
