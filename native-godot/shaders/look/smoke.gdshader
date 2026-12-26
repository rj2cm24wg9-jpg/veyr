shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_never, shadows_disabled, fog_disabled, skip_vertex_transform;
// Chimney smoke, puff by puff as the browser game gives it off (scripts/look/hearth_smoke.gd): a thin grey thread by day, a
// thicker curl warm grey at dusk and dim blue-grey against the night, a fuller and paler plume when its home gets up.
// No light falls on it, so its colours are what each hour would leave of it.

#include "worn.gdshaderinc"
#include "hour.gdshaderinc"
#include "older.gdshaderinc"

uniform vec4 hearths[8]; // where each chimney ends, and when its home is lit: below 0 for the forge
uniform float rising[8]; // 1 as a home gets up, falling to 0 as its fire settles

const int PUFFS = 32;
const float EVERY = 0.18;
const vec3 COLD = vec3(0.3231432, 0.2874408, 0.2541521);
const vec3 DUSK = vec3(0.3324515, 0.2462013, 0.2307400);
const vec3 NIGHT = vec3(0.0612461, 0.0648033, 0.0975873);
const vec3 MORNING = vec3(0.3813260, 0.3277781, 0.3324515);

global uniform vec4 sky_bolt;

varying flat vec4 puff;
varying vec2 at_;

void vertex() {
	int k = INSTANCE_ID / PUFFS;
	float place = float(INSTANCE_ID % PUFFS);
	vec4 from = hearths[k];
	// which puff of all that ever left this chimney has this place now, and how old it is
	float nth = floor((TIME / EVERY - place) / float(PUFFS)) * float(PUFFS) + place;
	float born = nth * EVERY;
	float age = TIME - born;
	vec2 own = vec2(nth, floor(from.x * 7.0));
	float night = lamp_level();
	float life = 4.5;
	float size = 0.9;
	float grow = 3.2;
	vec2 blown = vec2(0.3 + 0.2 * p_hash(own + 3.0), 0.15);
	puff = vec4(mix(COLD, NIGHT, smoothstep(0.35, 1.0, night)), 0.16);
	if (from.w >= 0.0) {
		float due = 0.02 + lit_turn(from.w) * 0.9;
		float lit = smoothstep(max(0.0, due - 0.12), due + 0.1, night);
		float dark = lit * smoothstep(0.5, 1.0, night);
		float up = rising[k];
		float sway = born * 1.4 + from.w * TAU;
		puff = mix(vec4(mix(mix(COLD, DUSK, lit), NIGHT, dark), 0.1 + 0.115 * lit - 0.01 * dark), vec4(MORNING, 0.23), up);
		life = 3.24 + 2.52 * fract(abs(sin(born * 78.233 + from.w * 12.9898) * 43758.5453));
		size = 0.8 + 0.3 * lit + 0.5 * up;
		grow = 3.0 + 0.6 * lit + up;
		blown = vec2(0.3 + 0.45 * lit * sin(sway), 0.15 + 0.3 * lit * cos(sway));
	}
	// under a dark sky it is no paler than the air round it, and a stroke of lightning lights it too
	puff.rgb = mix(puff.rgb, far_air(), min(1.0, hour_deck.w * 1.5)) + vec3(0.62, 0.7, 1.0) * sky_bolt.w * 0.2;
	float gone = clamp(age / life, 0.0, 1.0);
	puff.a *= min(1.0, (1.0 - gone) * 3.0) * min(1.0, gone * 8.0 + 0.2);
	// slowed by the air and lifted by its own warmth
	float way = (1.0 - exp(-0.2 * age)) / 0.2;
	vec3 at = to_web(from.xyz) + vec3((p_hash(own) - 0.5) * 0.3 + blown.x * way, (0.75 + 0.4 * p_hash(own + 1.0)) * way + 0.25 * age, (p_hash(own + 2.0) - 0.5) * 0.3 + blown.y * way);
	at_ = UV * 2.0 - 1.0;
	vec3 eye = (VIEW_MATRIX * vec4(to_web(at), 1.0)).xyz;
	eye.xy += at_ * 0.5 * (size + grow * gone);
	VERTEX = eye;
	POSITION = gone >= 1.0 ? vec4(2.0, 2.0, 2.0, 1.0) : PROJECTION_MATRIX * vec4(eye, 1.0);
}

void fragment() {
	ALBEDO = written(puff.rgb);
	ALPHA = puff.a * smoothstep(1.0, 0.15, dot(at_, at_));
}
