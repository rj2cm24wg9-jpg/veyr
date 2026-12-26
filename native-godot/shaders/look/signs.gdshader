shader_type spatial;
render_mode shadows_disabled, specular_disabled;
// Hearthfen's painted boards, papers and slates, and what hangs or stands about the stall: all off one sheet. No shadow falls on
// them, as in the browser game, so that words are read wherever they hang.

#include "look.gdshaderinc"
#include "hour.gdshaderinc"
#include "older.gdshaderinc"

uniform sampler2D signs : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
uniform float copper = 0.0; // what Corrin wants today: 0 hide, 1 copper, whose board is painted beside the slate

varying vec3 paint;

void vertex() {
	paint = paint_of(COLOR.rgb);
}

void fragment() {
	FOG = air(mat3(INV_VIEW_MATRIX) * VERTEX);
	vec2 uv = UV;
	if (copper > 0.5 && uv.x > 875.5 / 1024.0 && uv.y > 511.5 / 768.0 && uv.y < 640.5 / 768.0) {
		uv += vec2(-728.0 / 1024.0, 128.0 / 768.0);
	}
	ALBEDO = read(textureGrad(signs, uv, dFdx(UV), dFdy(UV))).rgb * paint;
	ROUGHNESS = 1.0;
	FINISH(1.0, 1.0, 0.0)
}

#define GLANCE 0.0
#include "plain_light.gdshaderinc"
