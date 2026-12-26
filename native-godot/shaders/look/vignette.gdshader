shader_type canvas_item;
render_mode unshaded;
// The corners of the picture darken twice in the browser game: a little in its film (engine/post.ts), more at night, and once
// more under a brown layer of the page itself (.vm-vignette in styles.css). Both in one piece here, drawn over the land and
// under everything written.

uniform float depth = 0.18;

void fragment() {
	vec2 d = UV - 0.5;
	float film = depth * smoothstep(0.2, 0.85, length(d * vec2(1.15, 1.0)));
	float page = 0.45 * clamp((length(d) * 1.4142136 - 0.55) / 0.45, 0.0, 1.0);
	float both = 1.0 - (1.0 - film) * (1.0 - page);
	COLOR = vec4(vec3(0.03922, 0.02353, 0.01569) * page / max(both, 1e-4), both);
}
