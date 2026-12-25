shader_type spatial;
render_mode cull_disabled, world_vertex_coords, shadows_disabled;
// Tufts of grass round the eye (scripts/look/grass.gd). UV.y runs from the root (0) to the tip (1). Toward `reach` the
// blades sink into the ground instead of vanishing.

#include "look.gdshaderinc"

uniform float reach = 24.0;

varying vec3 paint;

void vertex() {
	vec3 root = MODEL_MATRIX[3].xyz;
	float up = UV.y;
	float own = dot_of(root.xz * 3.1);
	float away = distance(root.xz, CAMERA_POSITION_WORLD.xz);
	float grown = 1.0 - smoothstep(reach * 0.62, reach, away + own * 3.0);
	VERTEX = mix(root - vec3(0.0, 0.03, 0.0), VERTEX, grown);
	float blow = gust(root.xz, TIME);
	vec2 bend = WIND * (0.05 + 0.20 * blow) * (0.7 + 0.3 * sin(TIME * 2.6 + own * 6.3 + dot(root.xz, vec2(0.7, 0.9))));
	VERTEX.xz += bend * up * up;
	VERTEX.y -= dot(bend, bend) * up * 0.5;
	// lit like the ground it stands on
	NORMAL = normalize(vec3(NORMAL.x * 0.35, 1.0, NORMAL.z * 0.35));
	paint = COLOR.rgb * mix(0.34, 1.0, up) * (0.8 + 0.4 * own);
	paint = mix(paint, paint * vec3(1.35, 1.12, 0.62), up * smoothstep(0.35, 0.9, soft(root.xz * 0.35)));
}

void fragment() {
	ALBEDO = paint;
	ROUGHNESS = 0.9;
	SPECULAR = 0.12;
	if (!FRONT_FACING) {
		NORMAL = -NORMAL;
	}
	BACKLIGHT = paint * vec3(0.85, 0.9, 0.35);
}
