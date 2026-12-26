shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_never, shadows_disabled, fog_disabled;
// Marks lying on the ground: 0 a circle, 1 a wedge ahead (+Z), 2 a lane ahead, 3 a ring that spreads, 4 a still ring.
// They stand off the ground by reading its depth, so a slope never cuts them: what is hidden by less than half a metre still shows.

uniform int shape = 0;
uniform vec4 color : source_color = vec4(0.85, 0.16, 0.1, 0.75);
uniform float fill = 0.0;
uniform float half_width = 0.6;
uniform float fade = 0.0;
uniform sampler2D depth_texture : hint_depth_texture, filter_nearest;

varying vec2 at;

void vertex() {
	at = VERTEX.xz;
}

void fragment() {
	float r = length(at);
	float inside = 0.0;
	float edge = 0.0;
	float front = 0.0; // how far along the mark this is, 0..1
	float line = fwidth(r) * 1.5 + 0.02;
	if (shape == 0) {
		inside = step(r, 1.0);
		edge = smoothstep(1.0 - line * 2.0, 1.0 - line, r);
		front = r;
	} else if (shape == 1) {
		float a = abs(atan(at.x, at.y));
		inside = step(r, 1.0) * step(a, half_width);
		edge = max(smoothstep(1.0 - line * 2.0, 1.0 - line, r), smoothstep(half_width - 0.05, half_width - 0.02, a));
		front = r;
	} else if (shape == 2) {
		inside = step(abs(at.x), half_width) * step(0.0, at.y) * step(at.y, 1.0);
		edge = max(smoothstep(half_width - line * 2.0, half_width - line, abs(at.x)), smoothstep(1.0 - line * 2.0, 1.0 - line, at.y));
		front = at.y;
	} else if (shape == 4) {
		inside = smoothstep(0.80, 0.86, r) * smoothstep(1.0, 0.94, r);
		edge = 1.0;
	} else {
		float w = 0.12 * (1.0 - fill) + 0.02;
		inside = smoothstep(w, 0.0, abs(r - fill)) * (1.0 - fill);
		edge = 0.0;
		front = 0.0;
	}
	float body = shape == 3 ? 1.0 : mix(0.28, 0.75, step(front, fill));
	float depth = textureLod(depth_texture, SCREEN_UV, 0.0).r;
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	vec4 ground = INV_PROJECTION_MATRIX * vec4(vec3(SCREEN_UV, depth) * 2.0 - 1.0, 1.0);
#else
	vec4 ground = INV_PROJECTION_MATRIX * vec4(SCREEN_UV * 2.0 - 1.0, depth, 1.0);
#endif
	float below = ground.z / ground.w - VERTEX.z;
	ALBEDO = color.rgb;
	ALPHA = inside * max(body, edge) * color.a * (1.0 - fade * 0.2) * smoothstep(0.9, 0.5, below);
	DEPTH = clamp(FRAGCOORD.z + 0.0, 0.0, 1.0);
	// drawn a little nearer than it lies, as the ground under it is not flat
	vec4 nearer = PROJECTION_MATRIX * vec4(VERTEX + normalize(-VERTEX) * 0.6, 1.0);
	DEPTH = nearer.z / nearer.w;
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	DEPTH = DEPTH * 0.5 + 0.5; // OpenGL counts depth from -1
#endif
}
