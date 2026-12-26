shader_type spatial;
// The lettering of the stops' boards. It can always be read, and stands out down the gallery when its lantern is lit.
// The sheet is painted once and has no smaller copies of itself, so each point takes the middle of what it covers.

uniform sampler2D sheet : source_color, filter_linear, repeat_disable;
uniform float lit = 0.0;

void fragment() {
	vec2 a = dFdx(UV), b = dFdy(UV);
	vec3 paint = vec3(0.0);
	for (int i = 0; i < 4; i++) {
		for (int j = 0; j < 4; j++) {
			paint += textureLod(sheet, UV + a * (float(i) - 1.5) * 0.25 + b * (float(j) - 1.5) * 0.25, 0.0).rgb;
		}
	}
	paint /= 16.0;
	ALBEDO = paint;
	ROUGHNESS = 0.9;
	EMISSION = paint * mix(vec3(0.45), vec3(1.25, 0.95, 0.6), min(lit, 1.0));
}
