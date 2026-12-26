shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled;
// The stars of engine/sky-dusk.ts, all in one draw at the back of everything. They come out one by one, the brightest while
// the west is still warm. VERTEX is where one stands, UV its corner, UV2 its size and its beat, CUSTOM0 its colour.

#include "look.gdshaderinc"
#include "hour.gdshaderinc"
#include "older.gdshaderinc"

uniform sampler2D clouds : filter_linear, repeat_enable;

varying flat vec3 tint;

// how deep the back of everything lies
#ifdef OLDER
const float BACK = -1.0;
#else
const float BACK = 0.0;
#endif

void vertex() {
	float bright = clamp((UV2.x - 1.3) / 2.6, 0.0, 1.0);
	float due = 0.75 * (1.0 - sqrt(bright)) * (0.45 + 0.55 * fract(UV2.y * 3.7));
	float shown = smoothstep(due, due + 0.2, hour_moon.y);
	vec3 d = VERTEX;
	// a cloud before it puts it out
	vec2 p = hour_drift.xy + d.xz * CLOUD_REACH / (d.y + 0.26);
	shown *= 1.0 - smoothstep(hour_cloud.x, hour_cloud.y, textureLod(clouds, p, 1.0).r) * hour_cloud.z;
	tint = CUSTOM0.rgb * shown * (0.8 + 0.2 * sin(TIME * (1.2 + fract(UV2.y) * 2.0) + UV2.y));
	float size = UV2.x * (1.0 + 0.9 * bright * (1.0 - hour_moon.y)) / 720.0;
	vec4 at = PROJECTION_MATRIX * vec4(mat3(VIEW_MATRIX) * vec3(-d.x, d.y, -d.z), 1.0);
	at.xy += (UV * 2.0 - 1.0) * vec2(size * VIEWPORT_SIZE.y / VIEWPORT_SIZE.x, size) * at.w;
	POSITION = shown > 0.0 ? vec4(at.xy, BACK * at.w, at.w) : vec4(2.0, 2.0, 2.0, 1.0);
}

void fragment() {
	ALBEDO = tint * (1.0 - smoothstep(0.35, 1.0, length(UV - 0.5) * 2.0));
#ifdef OLDER
	ALBEDO = written(laid(vec3(0.01), ALBEDO * hour_drift.w) / hour_drift.w);
#endif
}
