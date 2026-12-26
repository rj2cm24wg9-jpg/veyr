// The wind the plants stand in, and how they make way for whoever wades through them: the browser game's own
// (web/src/game/engine/wind.ts, GUST_GLSL in kit.ts, brush.ts), for grass, ferns and trees alike. Its map is this one turned
// half round, so a few places are taken with a minus: the same gust crosses the same meadow at the same moment.

// Set by scripts/look/grass.gd. x and z, the height of the feet; the first also says how much they are stirring.
global uniform vec4 brush_hero;
global uniform vec4 brush_wake; // two points that trail after
global uniform vec4 brush_tail;

const vec2 V_WIND = vec2(0.952, 0.305); // downwind
const float V_BRUSH_REACH = 1.5; // metres from the hero at which a plant feels it

// 0 to 1: broad gusts about 57 m apart rolling downwind at 10 m/s, with a smaller ripple on top.
float v_gust(vec2 p, float t) {
	float d = dot(p, V_WIND);
	float c = dot(p, vec2(V_WIND.y, -V_WIND.x));
	return 0.5 + 0.32 * sin(d * 0.11 - t * 1.15 + sin(c * 0.07) * 1.3) + 0.18 * sin(d * 0.27 - t * 2.1 + c * 0.13);
}

// 0 in the calm, up to 1 as a gust crosses.
float v_front(vec2 p, float t) {
	return smoothstep(0.42, 0.76, v_gust(p, t)) * (0.74 + 0.26 * sin(dot(p, V_WIND) * 0.023 - t * 0.23));
}

// How far a plant leans downwind; it gives less the further it is already over, so a storm bends and never flattens.
float v_lean(vec2 p, float t, float front, float wind) {
	float x = wind * (0.3 + 2.3 * front + (0.16 + 0.2 * front) * sin(t * 1.9 - p.x * 0.31 - p.y * 0.23));
	return x / (1.0 + 0.16 * abs(x));
}

// The push on a leaf at w that stands h metres above its root.
vec3 v_brush(vec3 w, float h, float t) {
	vec3 o = vec3(0.0);
	float up = w.y - brush_hero.z;
	if (h > 0.0 && up >= -1.0 && up <= 2.8) {
		vec2 at[3] = { brush_hero.xy, brush_wake.xy, brush_tail.xy };
		float near = 0.0;
		for (int i = 0; i < 3; i++) {
			vec2 d = w.xz - at[i];
			float r = length(d);
			float f = 1.0 - smoothstep(0.15, V_BRUSH_REACH, r);
			o.xz += d / max(r, 0.2) * f;
			near += f;
		}
		// overhead leaves are left alone; the rest give more the taller they stand
		float give = min(h * 1.9, 1.0) * (1.0 - smoothstep(1.9, 2.8, up)) / 3.0;
		vec2 shiver = vec2(sin(t * 17.0 - w.x * 5.0 + w.y * 4.0), sin(t * 14.0 - w.z * 5.0 + w.y * 3.0));
		o.xz = o.xz * 0.8 * give - near * give * brush_hero.w * 0.09 * shiver;
		o.y = -near * give * min(0.3, h * 0.45);
	}
	return o;
}
