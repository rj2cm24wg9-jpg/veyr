shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_never, shadows_disabled, fog_disabled, skip_vertex_transform;
// What falls round the eye: rain in three depths, the splashes where it lands and the drips from the eaves, and snow
// (web/src/game/look/falling.ts, by its numbers). Every drop is put in its place here from its own number, so however hard
// it rains the game only says how far all of it has fallen and blown. Places are on our own map.

#include "look.gdshaderinc"
#include "hour.gdshaderinc"
#include "wind.gdshaderinc"
#include "weathered.gdshaderinc"
#include "older.gdshaderinc"

const int RAIN = 0;
const int HITS = 1;
const int SNOW = 2;

uniform int kind = 0;
uniform vec4 run; // metres the rain has fallen and blown, and the snow
uniform vec2 focus; // the middle of the splashes, a little ahead of the eye
uniform sampler2D lie : filter_linear, repeat_disable; // how high the ground is round the eye (scripts/look/grass.gd)
uniform vec4 lie_at = vec4(0.0, 0.0, 1.0, 0.0);

varying vec4 card; // across and up it, how strong, how old

vec4 dice(int n) {
	uvec4 v = uvec4(uint(n), uint(n) * 7u + 3u, uint(n) * 13u + 5u, uint(kind) + 11u) * 1664525u + 1013904223u;
	v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z;
	v ^= v >> 16u;
	v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z;
	return vec4(v) / 4294967295.0;
}

float top_at(vec2 p) {
	return max(lie_at.w + textureLod(lie, (p - lie_at.xy + 0.5) / lie_at.z, 0.0).r, roof_at(p));
}

void vertex() {
	vec3 eye = CAMERA_POSITION_WORLD;
	vec4 seed = dice(INSTANCE_ID);
	float blow = sky_fall.w;
	float hard = sky_fall.z;
	float px_per = VIEWPORT_SIZE.y * 0.5 * abs(PROJECTION_MATRIX[1][1]);
	vec2 q = UV; // x -1 to 1 across, y 0 to 1 up
	vec3 w = eye;
	float a = 0.0;
	card = vec4(q, 0.0, 0.0);
	if (kind == RAIN) {
		// three depths: fine drops at arm's length, streaks across the yard, a grey comb against the far trees
		float s = seed.w;
		int far = s < 0.3 ? 0 : (s < 0.68 ? 1 : 2);
		vec3 box = far == 0 ? vec3(9.0, 8.0, 9.0) : (far == 1 ? vec3(26.0, 16.0, 26.0) : vec3(68.0, 26.0, 68.0));
		float pace = 0.8 + 0.5 * fract(s * 57.3);
		vec3 p = seed.xyz * box;
		p.y -= run.x * pace;
		p.xz += V_WIND * run.y * pace;
		vec3 c = eye + vec3(0.0, box.y * 0.1, 0.0);
		vec3 o = mod(p - c, box) - box * 0.5;
		w = c + o;
		vec3 go = normalize(vec3(V_WIND.x * blow * 9.0, -17.0 - blow * 7.0, V_WIND.y * blow * 9.0));
		float d = distance(w, eye);
		float len = (far == 0 ? 0.2 : (far == 1 ? 0.5 : 1.3)) * (0.6 + 0.6 * fract(s * 91.7));
		len = min(len, 0.075 * d * (0.7 + 0.5 * fract(s * 33.1))); // never longer than a tenth of the picture
		float thin = far == 0 ? 0.0022 : (far == 1 ? 0.005 : 0.012);
		float px = d / px_per;
		float wide = clamp(thin, 0.75 * px, px);
		vec3 side = normalize(cross(go, w - eye));
		vec3 e = abs(o) / (box * 0.5);
		a = (1.0 - smoothstep(0.72, 1.0, max(e.x, e.z))) * (1.0 - smoothstep(0.85, 1.0, e.y)) * smoothstep(0.5, 1.6, d) * mix(1.0, min(1.0, thin / wide), 0.3);
		// each depth keeps to its own distance, so nothing meant for the trees is drawn across the lens
		a *= far == 0 ? 1.0 : (far == 1 ? smoothstep(2.5, 5.0, d) * 1.25 : smoothstep(9.0, 15.0, d));
		// it comes in sheets, on the same gusts that bend the trees
		a *= mix(1.0, 0.25 + 1.5 * smoothstep(0.25, 0.8, v_gust(w.xz, TIME)), 0.35 + 0.6 * blow);
		a = w.y < roof_at(w.xz) ? 0.0 : min(0.9, a * (0.7 + 0.3 * hard));
		w += side * q.x * wide - go * q.y * len;
	} else if (kind == SNOW) {
		// near flakes are few and turn over as they fall; the far ones are a drift of specks
		float s = seed.w;
		bool near = s <= 0.28;
		vec3 box = near ? vec3(11.0, 9.0, 11.0) : vec3(34.0, 17.0, 34.0);
		vec3 p = seed.xyz * box;
		float pace = 0.65 + 0.7 * fract(s * 57.0);
		float ph = s * 60.0;
		p.y -= run.z * pace;
		p.xz += V_WIND * run.w * pace;
		p.xz += vec2(sin(TIME * (0.7 + pace * 0.5) + ph), cos(TIME * (0.5 + pace * 0.4) + ph * 1.7)) * (0.35 + 0.3 * pace);
		vec3 c = eye + vec3(0.0, box.y * 0.1, 0.0);
		vec3 o = mod(p - c, box) - box * 0.5;
		w = c + o;
		vec3 e = abs(o) / (box * 0.5);
		float d = distance(w, eye);
		float size = 0.13 / abs(PROJECTION_MATRIX[1][1]) * (0.55 + 0.75 * fract(s * 23.0)) * (0.62 + 0.38 * abs(sin(TIME * (1.6 + pace * 2.0) + ph))) * (near ? 0.6 : 1.25);
		size *= (1.0 - smoothstep(0.75, 1.0, max(e.x, e.z))) * smoothstep(0.4, 1.4, d);
		// never so near that it is a ball across the lens; never so far that it flickers between the dots of the picture
		size = min(size, d * 0.03 / abs(PROJECTION_MATRIX[1][1]));
		float least = 1.6 * d / px_per;
		a = size > 0.0 && w.y > roof_at(w.xz) ? 0.9 * min(1.0, size / least) : 0.0;
		w += (INV_VIEW_MATRIX[0].xyz * q.x + INV_VIEW_MATRIX[1].xyz * (q.y * 2.0 - 1.0)) * max(size, least) * 0.5;
	} else {
		vec3 at = vec3(0.0);
		float wide = 0.0;
		float tall = 0.0;
		float life = 0.0;
		float wet = sky_fall.x;
		if (seed.w > 0.84) {
			// the haze of broken drops that hangs over the ground under heavy rain
			vec2 p = mod(seed.xy * 26.0 + V_WIND * run.y * 0.12 - focus, 26.0) - 13.0 + focus;
			life = 2.0;
			at = vec3(p.x, top_at(p) - 0.04, p.y);
			wide = 1.1 + 1.3 * fract(seed.w * 77.0);
			tall = 0.22 + 0.2 * fract(seed.w * 191.0);
			a = 0.13 * hard * smoothstep(0.2, 0.9, v_gust(p, TIME)) * smoothstep(2.5, 5.0, distance(at, eye)) * smoothstep(13.0, 10.0, distance(p, focus));
		} else if (seed.w < 0.56) {
			// a splash: a new spot in the yard each time
			float turn = TIME * 3.1 + seed.z * 13.0;
			float n = floor(turn);
			life = fract(turn);
			vec2 p = vec2(dot_of(vec2(seed.x * 311.0, n)), dot_of(vec2(n, seed.y * 173.0))) * 22.0;
			p = mod(p - focus, 22.0) - 11.0 + focus;
			at = vec3(p.x, top_at(p) + 0.01, p.y);
			float big = 0.6 + 0.8 * fract(seed.w * 77.0);
			wide = 0.065 * big * (0.45 + 0.75 * life);
			tall = 0.075 * big * (1.0 - (life - 0.4) * (life - 0.4) * 1.6);
			a = dot_of(vec2(n, seed.x * 97.0)) > hard * mix(0.45, 1.25, v_gust(p, TIME)) ? 0.0 : 0.6 * (1.0 - life);
		} else {
			// an eave: walk out from a spot until the height drops away, and let go there
			vec2 p = mod(seed.xy * 30.0 - focus, 30.0) - 15.0 + focus;
			float turn = seed.z * TAU;
			float h = roof_at(p);
			float low = h;
			vec2 stp = vec2(cos(turn), sin(turn)) * 0.4;
			bool found = false;
			for (int i = 0; i < 12; i++) {
				p += stp;
				low = roof_at(p);
				if (h - low > 1.3 && h - low < 14.0) {
					p += stp * 0.25;
					low = top_at(p);
					found = true;
					break;
				}
				h = low;
			}
			if (found) {
				float drop = max(0.05, h - low - 0.1);
				float falls = sqrt(drop / 4.9);
				float every = falls + 0.35 + (1.0 - wet) * 2.5 + fract(seed.w * 41.0) * 0.8;
				float t = mod(TIME + seed.w * 97.0, every);
				if (t < falls) {
					life = -1.0;
					at = vec3(p.x, h - 0.1 - 4.9 * t * t, p.y);
					wide = 0.011;
					tall = 0.05 + t * 0.32;
					a = 0.75;
				} else if (t <= falls + 0.18) {
					life = (t - falls) / 0.18;
					at = vec3(p.x, low + 0.01, p.y);
					wide = 0.13 * (0.4 + life);
					tall = 0.12 * (1.0 - life * 0.6);
					a = 0.8 * (1.0 - life);
				}
				a *= smoothstep(0.12, 0.4, wet);
			}
		}
		float d = distance(at, eye);
		a *= smoothstep(0.6, 1.4, d) * (1.0 - smoothstep(16.0, 24.0, d));
		wide = max(wide, 0.7 * d / px_per);
		vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), at - eye) + vec3(0.00001, 0.0, 0.0));
		card.w = life;
		w = at + side * q.x * wide + vec3(0.0, q.y * tall, 0.0);
	}
	card.z = a;
	VERTEX = (VIEW_MATRIX * vec4(w, 1.0)).xyz;
	POSITION = a < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : PROJECTION_MATRIX * vec4(VERTEX, 1.0);
}

void fragment() {
	float x = abs(card.x);
	float y = card.y;
	float a;
	// drops are small lenses: they carry the air's own light, warm at dusk and dim at night
	vec3 light = hour_haze.rgb * 1.45 + vec3(0.055, 0.062, 0.078);
	vec3 flash = BOLT * sky_bolt.w * 0.5;
	if (kind == RAIN) {
		a = smoothstep(1.0, 0.35, x) * smoothstep(0.0, 0.12, y) * smoothstep(1.0, 0.5, y);
		ALBEDO = light * vec3(1.02, 1.05, 1.1) + flash;
	} else if (kind == SNOW) {
		float k = clamp((1.0 - length(vec2(card.x, y * 2.0 - 1.0))) / 0.55, 0.0, 1.0);
		a = k * k * (3.0 - 2.0 * k);
		ALBEDO = hour_haze.rgb * 1.8 + 0.14 + flash;
	} else {
		if (card.w < 0.0) {
			a = (1.0 - x) * smoothstep(1.0, 0.3, y);
		} else if (card.w > 1.5) {
			a = (1.0 - x) * (1.0 - x) * (1.0 + 2.0 * x) * (1.0 - y) * (1.0 - y) * smoothstep(0.0, 0.12, y);
		} else {
			// a crown: thin walls flaring out, beads thrown off its rim, a bright foot
			float wall = 0.3 + 0.45 * y;
			float crown = smoothstep(0.4, 0.0, abs(x - wall)) * smoothstep(0.8, 0.1, y) * 0.6;
			float beads = smoothstep(0.13, 0.05, length(vec2(x - 0.25 - 0.6 * card.w, y - 0.75 + 0.35 * card.w))) + smoothstep(0.12, 0.05, length(vec2(card.x + 0.12, y - 0.9 + 0.5 * card.w)));
			a = max(crown, beads * 0.8) + smoothstep(0.22, 0.0, y) * (1.0 - x) * 0.8;
		}
		ALBEDO = light * 1.25 + flash;
	}
	ALPHA = min(a * card.z, 0.9);
	ALBEDO = written(ALBEDO); // the Compatibility renderer wants the colour of the screen (older.gdshaderinc)
}
