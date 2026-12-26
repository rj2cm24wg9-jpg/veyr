shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, cull_disabled, shadows_disabled;
// Drops that swell, let go and fall, and motes that drift (web world/caveAir.ts).
// INSTANCE_CUSTOM: a drop is (1, phase, every, how far it falls), a mote (0, phase, period, size).

uniform float now;
varying float shine;
varying flat float drop;

void vertex() {
	vec4 kind = INSTANCE_CUSTOM;
	vec3 at = MODEL_MATRIX[3].xyz;
	vec2 size;
	drop = kind.x;
	if (kind.x > 0.5) {
		float t = mod(now + kind.y, kind.z);
		float y = 4.9 * t * t;
		float swell = smoothstep(kind.z * 0.55, kind.z, t);
		bool falling = y < kind.w;
		at.y -= falling ? y : 0.03 * swell;
		size = falling ? vec2(0.022, 0.05 + 0.098 * t) : vec2(0.03) * swell;
		shine = 1.0;
	} else {
		float t = now / kind.z + kind.y;
		float up = fract(t);
		at += vec3(sin(t * 5.1 + kind.y) * 0.22, up * 1.3, cos(t * 4.3 + kind.y) * 0.22);
		size = vec2(kind.w);
		shine = 0.85 * sin(up * 3.1416);
	}
	vec4 seen = VIEW_MATRIX * vec4(at, 1.0);
	seen.xy += (UV * 2.0 - 1.0) * size;
	POSITION = PROJECTION_MATRIX * seen;
}

void fragment() {
	float k = 1.0 - smoothstep(0.1, 1.0, length(UV * 2.0 - 1.0));
	ALBEDO = mix(vec3(1.0, 0.4851, 0.1070), vec3(0.6939, 0.8879, 1.0), drop) * k * shine;
}
