shader_type spatial;
render_mode unshaded, cull_disabled, shadows_disabled, blend_mix, depth_draw_never, skip_vertex_transform, fog_disabled;
// One mesh of drops wrapped round the eye: they fall, slant with the wind and never have to be moved by a script.

uniform float amount = 0.0;
uniform float snow = 0.0;
uniform float slant = 0.2;
uniform vec3 tint : source_color = vec3(0.75, 0.8, 0.88);
const vec3 BOX = vec3(28.0, 16.0, 28.0);
varying float seen;

void vertex() {
	// VERTEX.xy is the corner of the drop, CUSTOM-free: UV2 and COLOR carry its place in the box
	vec3 home = COLOR.rgb * BOX;
	float mine = COLOR.a;
	float fall = mix(15.0 + 6.0 * mine, 1.6 + 0.7 * mine, snow);
	vec3 way = vec3(slant * mix(6.0, 1.2, snow), -fall, slant * mix(2.0, 0.5, snow));
	vec3 at = home + way * TIME;
	at.xz += snow * vec2(sin(TIME * 1.3 + mine * 40.0), cos(TIME * 1.1 + mine * 31.0)) * 0.4;
	vec3 eye = CAMERA_POSITION_WORLD;
	at = eye - BOX * 0.5 + mod(at - eye + BOX * 0.5, BOX);
	vec3 along = normalize(way);
	vec3 side = normalize(cross(along, at - eye));
	vec2 size = mix(vec2(0.007, 0.42), vec2(0.022, 0.044), snow);
	vec3 w = at + side * VERTEX.x * size.x + mix(along, normalize(cross(side, normalize(at - eye))), snow) * VERTEX.y * size.y;
	seen = step(mine, amount) * smoothstep(0.6, 2.0, distance(at, eye)) * smoothstep(14.0, 9.0, distance(at, eye));
	VERTEX = (VIEW_MATRIX * vec4(w, 1.0)).xyz;
	if (seen <= 0.0) VERTEX = vec3(0.0, 0.0, 1e6);
}

void fragment() {
	ALBEDO = tint;
	float round_ = 1.0 - smoothstep(0.4, 1.0, length(UV * 2.0 - 1.0));
	ALPHA = seen * mix(0.24, 0.8 * round_, snow);
}
