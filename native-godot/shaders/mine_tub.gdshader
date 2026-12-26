shader_type spatial;
// The spoil tub in one draw (web world/seam-tub.ts): wheels turn, five loads of six stones each fly in, the box rocks and is
// turned over at the tip. UV.x is the part, UV.y and UV2 the point it moves about (tools/models/tub.mjs).

uniform vec3 baked = vec3(0.2, 0.19, 0.26); // the mine's own light where it stands
uniform vec4 tub = vec4(0.0, 0.0, 60.0, 0.0); // how far the wheels have turned, loads, seconds since the last was thrown, sway
uniform vec3 tip = vec3(0.0, 0.0, 1.0); // how far over the box is, seconds since it started over, and to which side
uniform vec3 thrown_from = vec3(0.0);
uniform vec3 ores[5];
uniform vec3 spoil = vec3(0.52, 0.44, 0.41);
varying vec3 tint;

vec3 over(vec3 p) {
	float c = cos(tip.x), s = sin(tip.x);
	vec2 edge = vec2(tip.z * 0.5, 0.42), q = p.xy - edge;
	return vec3(edge + vec2(c * q.x + s * q.y, c * q.y - s * q.x), p.z);
}

vec3 about(vec3 p, float a) {
	float c = cos(a), s = sin(a);
	return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z);
}

void vertex() {
	float part = round(UV.x);
	vec3 pivot = vec3(UV.y, UV2), at = VERTEX;
	tint = vec3(1.0);
	if (part > 9.5) {
		float load = floor((part - 9.9) / 6.0), piece = part - 10.0 - load * 6.0, size = step(load + 0.5, tub.y);
		vec3 to = pivot, shape = VERTEX - pivot;
		// waste rock, with a little of the ore left in it
		tint = piece > 3.5 ? ores[int(load + 0.5)] : spoil * (0.8 + 0.09 * piece);
		if (abs(load + 1.0 - tub.y) < 0.5) {
			// the last load is thrown over piece by piece, and drops in from above
			float t = (tub.z - 0.07 * piece) / 0.8, fly = clamp(t, 0.0, 1.0);
			to = mix(thrown_from + vec3(fract(piece * 0.618) - 0.5, 0.3 * fract(piece * 0.37), fract(piece * 0.79) - 0.5), to, fly);
			to.y += 4.0 * fly * (1.0 - fly) * 1.3;
			shape = about(shape, (1.0 - fly) * (6.0 + piece));
			size *= step(0.0, t);
		}
		if (tip.y > 0.0) {
			// it slides out over the low edge, the top of it first
			float t = clamp((tip.y - 0.45 - 0.07 * (4.0 - load) - 0.03 * piece) / 0.55, 0.0, 1.0);
			vec3 heap = vec3(tip.z * (1.75 + 1.1 * fract(piece * 0.618 + load * 0.31)), 0.35, 1.5 * (fract(piece * 0.37 + load * 0.23) - 0.5));
			to = mix(over(to), heap, t);
			to.y += 1.4 * t * (1.0 - t);
			shape = about(shape, t * (3.0 + piece));
			size *= 1.0 - smoothstep(1.35, 1.75, tip.y);
		}
		at = to + shape * size;
	} else if (part > 0.5 && part < 4.5) {
		at = pivot + about(VERTEX - pivot, tub.x);
	}
	// the box rides on its wheels: it rocks as rock lands in it, and as it starts and stops
	if (part < 0.5 || (part > 9.5 && at.y < 1.6)) {
		at.xy += vec2(tub.w * 0.35 * (at.y - 0.4), -0.25 * abs(tub.w));
	}
	if (part < 0.5) {
		at = over(at);
	}
	VERTEX = at;
}

void fragment() {
	NORMAL = normalize(cross(dFdx(VERTEX), dFdy(VERTEX)));
	ALBEDO = COLOR.rgb * tint;
	ROUGHNESS = 0.85;
	EMISSION = ALBEDO * (baked + vec3(0.1));
}
