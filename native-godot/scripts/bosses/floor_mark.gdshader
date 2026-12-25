shader_type spatial;
// Every warning on the floor: one flat square, one shader. `form` says which shape is cut out of it.
render_mode unshaded, blend_mix, cull_disabled, shadows_disabled, depth_draw_never, fog_disabled;

instance uniform vec4 tint = vec4(0.85, 0.27, 0.16, 1.0);
// kind (0 circle, 1 fan, 2 lane, 3 ring), reach in metres, half angle or half width, how full (0 to 1)
instance uniform vec4 form = vec4(0.0, 1.0, 1.0, 0.0);
varying vec2 at;

void vertex() {
	at = VERTEX.xz;
}

void fragment() {
	float edge; // metres in from the rim
	float full;
	if (form.x < 1.5 || form.x > 2.5) {
		float r = length(at);
		edge = (1.0 - r) * form.y;
		full = step(r, form.w);
		if (form.x > 0.5 && form.x < 1.5) {
			float side = (form.z - abs(atan(at.x, at.y))) * r * form.y;
			edge = min(edge, side);
		}
		if (form.x > 2.5) {
			full = step(edge, 0.55);
		}
	} else {
		edge = min((1.0 - abs(at.x)) * form.z, (1.0 - abs(at.y)) * form.y * 0.5);
		full = step(at.y * 0.5 + 0.5, form.w);
	}
	if (edge < 0.0) discard;
	float rim = 1.0 - smoothstep(0.07, 0.16, edge);
	ALBEDO = tint.rgb * (1.0 + rim * 0.9);
	ALPHA = tint.a * max(rim, form.x > 2.5 ? full * 0.6 : 0.2 + 0.32 * full);
}
