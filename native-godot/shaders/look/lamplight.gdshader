shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled, skip_vertex_transform;
// What glows round Hearthfen's lamps, windows and forge (web/src/game/world/hearthfen-lanterns.ts), each a triangle round a
// circle: halos, flames, the light at a lamp's foot, and moths. The colour's fourth number is how many metres across;
// INSTANCE_CUSTOM is the kind, the hour it is lit (below 0: none), how far it is lit, and whether a lamp's glass is behind it.

#include "worn.gdshaderinc"
#include "hour.gdshaderinc"
#include "older.gdshaderinc"

const int HALO = 0;
const int FLAME = 1;
const int POOL = 2;
const int MOTH = 3;

varying flat vec3 glow;
varying flat int kind;
varying vec2 at_;

void vertex() {
	at_ = VERTEX.xy;
	kind = int(INSTANCE_CUSTOM.x + 0.5);
	float turn = INSTANCE_CUSTOM.y;
	float level = INSTANCE_CUSTOM.z;
	float all = hour_moon.w;
	float night = lamp_level();
	float size = COLOR.a;
	vec3 at = to_web(MODEL_MATRIX[3].xyz);
	float seed = at.x * 3.1 + at.z * 1.7;
	float flick = 0.88 + 0.12 * sin(TIME * 9.0 + seed);
	float gust = 0.9 + 0.06 * sin(TIME * 13.0 + seed) + 0.04 * sin(TIME * 23.0 + seed * 2.0);
	float power = all * flick * level;
	float near = 0.0; // how far it is lifted clear of what it hangs on
	float on = turn < 0.0 ? 1.0 : home_lit(turn, night);
	glow = COLOR.rgb;
	if (kind == HALO) {
		if (INSTANCE_CUSTOM.w > 0.5) {
			near = 0.15;
			power = max(all, 0.6) * flick * level;
		}
		// from the road the village has to read as lamps, not specks: far off, a halo grows and holds its light
		float far = smoothstep(18.0, 50.0, distance(at, to_web(CAMERA_POSITION_WORLD))) * smoothstep(0.02, 0.1, night);
		size *= 1.0 + 0.35 * far;
		power = max(power, 0.75 * far * flick * level) * on;
		// flame halos spread as the dark deepens
		size *= 1.0 + 0.28 * step(glow.b * 2.0, glow.r) * smoothstep(0.3, 0.95, night);
	} else if (kind == FLAME) {
		power = 1.05 * gust * level;
		near = 0.16;
		size *= 0.7 + 0.3 * level + 0.8 * level * (1.0 - level);
		glow *= mix(vec3(1.0, 0.35, 0.2), vec3(1.0), level); // it reddens as it dies
	} else if (kind == POOL) {
		// a lit lamp pools on the ground from the moment it is lit, and deepens with the dark
		power = max(0.55, 0.8 * night) * gust * level * on;
		near = 0.3;
	} else {
		float a = TIME * (1.3 + fract(seed) * 1.1) + seed * 5.0;
		at += vec3(cos(a) * 0.3, 0.12 * sin(a * 2.3) + 0.05 * sin(a * 7.0), sin(a * 1.17) * 0.3);
		power = 0.9 * night * step(0.6, level) * (0.45 + 0.55 * abs(sin(TIME * 19.0 + seed)));
	}
	glow *= power;
	if (kind == POOL) {
		at += vec3(at_.x, 0.0, -at_.y) * size * 0.5;
	}
	vec3 eye = (VIEW_MATRIX * vec4(to_web(at), 1.0)).xyz;
	if (kind != POOL) {
		// never more than 300 of the 720 lines of the picture, however near
		eye.xy += at_ * 0.5 * min(size, max(0.1, -eye.z) * 0.8333333 / abs(PROJECTION_MATRIX[1][1]));
	}
	eye *= 1.0 - min(0.5, near / length(eye));
	VERTEX = eye;
	POSITION = power <= 0.001 ? vec4(2.0, 2.0, 2.0, 1.0) : PROJECTION_MATRIX * vec4(eye, 1.0);
}

void fragment() {
	float r = dot(at_, at_);
	if (r > 1.0) {
		discard;
	}
	float left = 1.0 - r;
	float a = kind == POOL ? left * left * left * 0.62 : (kind == HALO ? (exp(-r * 13.0) * 0.5 + exp(-r * 4.5) * 0.12) * left : exp(-r * 4.0) * 0.9);
	ALBEDO = glow * a;
	ALPHA = a;
#ifdef OLDER
	ALBEDO = written(laid(shade_side.rgb * 0.15 * hour_drift.w, glow * a * a * hour_drift.w) / hour_drift.w);
	ALPHA = 1.0;
#endif
}
