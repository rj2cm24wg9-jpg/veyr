shader_type spatial;
render_mode depth_draw_never, cull_disabled;
// Still water in a cave, and water falling into it (web world/caveKit.ts caveWater, world/zones/caves.ts waterfall).

uniform vec3 tint = vec3(0.08, 0.26, 0.34); // linear
uniform float own = 0.1; // light of its own
uniform bool falls = false;
varying vec3 place;

void vertex() {
	place = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	if (falls) {
		float s = sin(UV.x * 41.0 + sin(UV.x * 13.0) * 2.0) * 0.5 + 0.5;
		float run = fract((1.0 - UV.y) * 3.0 + TIME * 1.7 + s * 0.6);
		float streak = smoothstep(0.55, 1.0, s) * (0.55 + 0.45 * run);
		float edge = smoothstep(0.0, 0.18, UV.x) * smoothstep(1.0, 0.82, UV.x);
		ALBEDO = tint * 0.4;
		EMISSION = tint * (0.7 + streak * 0.9) * own;
		ROUGHNESS = 0.4;
		ALPHA = (0.22 + 0.6 * streak) * edge * smoothstep(0.0, 0.08, 1.0 - UV.y);
	} else {
		float a = sin(place.x * 3.1 + TIME * 0.55) * sin(place.z * 2.7 - TIME * 0.43);
		float b = sin((place.x + place.z) * 5.3 - TIME * 0.8);
		ALBEDO = tint;
		EMISSION = tint * own * (0.72 + 0.34 * a + 0.16 * b * a);
		vec3 up = normalize(vec3(0.05 * cos(place.x * 3.1 + TIME * 0.55) + 0.03 * b, 1.0, 0.05 * cos(place.z * 2.7 - TIME * 0.43) + 0.03 * a));
		NORMAL = normalize((VIEW_MATRIX * vec4(up, 0.0)).xyz);
		ROUGHNESS = 0.12;
		SPECULAR = 0.6;
		ALPHA = 0.84 * smoothstep(1.0, 0.93, length(UV * 2.0 - 1.0)); // its rim lies in the stone, but for a way that leads down
	}
}
