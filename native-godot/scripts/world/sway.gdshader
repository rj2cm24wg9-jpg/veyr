shader_type spatial;
// Leaves and grass that lean with the wind and are darker when wet. Each stands at its own place in the gust.
render_mode cull_back, diffuse_burley, specular_schlick_ggx;

uniform vec3 paint : source_color = vec3(0.3);
uniform float wind = 0.2;
uniform float wet = 0.0;
uniform float snow = 0.0;
uniform float bend = 0.035; // metres sideways for each metre up, in a full gale

varying float up;

void vertex() {
	vec3 root = MODEL_MATRIX[3].xyz;
	vec3 here = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	float t = TIME * (1.1 + 0.5 * fract(root.x * 0.37 + root.z * 0.71)) + root.x * 0.21 + root.z * 0.13;
	float lean = wind * (0.55 + 0.45 * sin(t) + 0.2 * sin(t * 2.7 + here.y));
	vec3 push = vec3(0.86, 0.0, 0.5) * lean * bend * max(here.y, 0.0);
	VERTEX += (inverse(MODEL_MATRIX) * vec4(push, 0.0)).xyz;
	up = normalize(mat3(MODEL_MATRIX) * NORMAL).y;
}

void fragment() {
	ALBEDO = mix(paint * (1.0 - 0.3 * wet), vec3(0.75, 0.77, 0.84), snow * smoothstep(0.25, 0.6, up));
	ROUGHNESS = 0.92 - 0.35 * wet;
	SPECULAR = 0.3;
}
