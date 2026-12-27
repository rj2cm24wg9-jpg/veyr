shader_type spatial;
render_mode cull_disabled;

// Wool vertices carry loom coordinates and pleat depth in RGB. Alpha tenths
// distinguish fixed iron (0), fittings (1), the banner (3) and its tail (4).
varying vec3 weave;
varying float kind;

void vertex() {
	weave = COLOR.rgb;
	kind = COLOR.a;
	if (kind > 0.2) {
		float fall = weave.y * weave.y;
		float wind = TIME * 1.65 + VERTEX.x * 1.4 - weave.y * 3.1;
		float loose = kind > 0.35 ? 1.4 : 1.0;
		VERTEX.z += fall * loose * (0.123 * sin(wind) + 0.038 * sin(wind * 2.3));
		VERTEX.x += fall * (0.043 + 0.038 * cos(wind));
		VERTEX.y += fall * 0.018 * (1.0 + sin(wind * 2.0));
	}
}

float stitch(vec2 p, vec2 a, vec2 b) {
	vec2 d = b - a;
	return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0));
}

void fragment() {
	vec3 colour = weave;
	float metal = step(0.05, kind);
	float thread = 0.0;
	if (kind > 0.2) {
		if (!FRONT_FACING) {
			NORMAL = -NORMAL;
		}
		vec2 uv = weave.xy;
		float x = abs(uv.x - 0.5);
		bool tail = kind > 0.35;
		float hem = min((0.5 - x) * (tail ? 0.15 : 1.0), min(uv.y, 1.0 - uv.y) * 1.5);
		float aa = clamp(fwidth(hem) * 0.65, 0.003, 0.04);
		float trim = tail ? abs(hem - 0.021) : min(abs(hem - 0.033), abs(hem - 0.067) + 0.008);
		float line = 1.0 - smoothstep(0.011, 0.015 + aa, trim);
		float bone = 0.0;
		if (!tail) {
			// Unwarp the split hem so the bough echoes the standing stones.
			vec2 p = vec2(x, uv.y * (1.40 + 0.688 * x) - 0.64);
			float diamond = abs(abs(p.y) + p.x * 1.32 - 0.211) * 0.64;
			float root = stitch(p, vec2(0.0, 0.18), vec2(0.0, 0.52));
			float branch = stitch(p, vec2(0.0, 0.42), vec2(0.296, 0.142));
			float tine = stitch(p, vec2(0.296, 0.142), vec2(0.347, -0.15));
			float fork = stitch(p, vec2(0.196, 0.239), vec2(0.196, 0.081));
			float sigil = min(diamond, min(root, min(branch, min(tine, fork))));
			float width = clamp(fwidth(p.x) + fwidth(p.y), 0.006, 0.068);
			float mark = 1.0 - smoothstep(0.014, 0.019 + 0.44 * width, sigil);
			line = max(line, mark);
			bone = 1.0 - smoothstep(0.067, 0.078 + width, abs(p.y) + p.x * 1.6);
		}
		float fold = 0.63 + 0.53 * weave.z;
		vec3 wool = mix(vec3(0.185, 0.082, 0.30), vec3(0.38, 0.195, 0.49), weave.z);
		vec3 braid = mix(vec3(0.71, 0.405, 0.16), vec3(1.0, 0.79, 0.38), weave.z);
		colour = mix(mix(wool, braid, line), vec3(1.0, 0.91, 0.72), bone) * fold;
		thread = max(line, bone);
		metal = 0.35 * line;
	}
	ALBEDO = OUTPUT_IS_SRGB ? colour : colour * colour;
	METALLIC = metal * 0.32;
	ROUGHNESS = 0.91 - 0.45 * metal;
	EMISSION = ALBEDO * (0.22 + 0.29 * thread);
}
