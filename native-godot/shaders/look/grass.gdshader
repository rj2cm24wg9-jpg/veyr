shader_type spatial;
render_mode skip_vertex_transform, cull_disabled;
// The browser game's sward (web/src/game/look/grass-field.ts), in its order and with its numbers: separate thin blades,
// each planted, bent, blown and coloured here from dice thrown for the metre it stands on. scripts/look/grass.gd only lays
// out how many blades there are to a patch of ground round the eye.
//
// Blades thin out with distance in one fixed order, each shrinking away before its turn, and those that stay grow as much
// wider, so nothing pops; well before they are too thin to draw cleanly they take the colour and light of the ground
// itself, so the far edge of the field cannot be seen.
//
// Everything is worked out on the browser game's map, which is this one turned half round, and turned back at the end.

#include "wind.gdshaderinc"
#include "hour.gdshaderinc"
#include "older.gdshaderinc"

global uniform vec4 sky_fall; // scripts/world/weather.gd: wet, snow lying, rain falling, how hard the wind blows
global uniform vec4 sky_bolt; // toward the last stroke of lightning, and how bright it is

const float SWARD = 430.0; // blades to a square metre before thinning, at density 1, and where thinning starts
const float NEAR = 6.0;
const float THIN = 1.45;
const float FLOWERS = 7.0; // to a square metre at most, and how far off they are drawn
const float FLOWERS_TO = 16.0;
const float FRONDS = 7.0;
const float PLANTS_TO = 46.0;
const vec2 FROM = vec2(-236.0, -212.0); // the land in the pictures: scripts/look/over.gd
const vec2 SIZE = vec2(348.0, 284.0);

uniform sampler2D growth : filter_linear, repeat_disable; // cover, height in metres, broad leaves, flowers
uniform sampler2DArray over_ground : source_color, filter_linear, repeat_disable; // the last one: the ground as it is painted
uniform sampler2D lie : filter_linear, repeat_disable; // how high the ground is round the eye, and how it slopes
uniform vec4 lie_at = vec4(0.0, 0.0, 1.0, 0.0); // where that picture begins, how wide it is, and the height it counts from
uniform float sward = 258.0;
uniform float reach = 40.0;
uniform vec4 low[32]; // what the grass must not hide: x, z, radius, how high it may stand there
uniform int lows = 0;
uniform vec4 hole; // where there is no ground: x and z, from and to

varying vec3 tint;
varying vec3 leaf; // how much light passes through here, how matt it is, how much light finds its way in

vec3 turned(vec3 v) {
	return vec3(-v.x, v.y, -v.z);
}

uvec3 gf_hash(uvec3 v) {
	v = v * 1664525u + 1013904223u;
	v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
	v ^= v >> 16u;
	v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
	return v;
}
vec3 gf_rand(ivec2 c, int n) { return vec3(gf_hash(uvec3(uint(c.x + 32768), uint(c.y + 32768), uint(n)))) * (1.0 / 4294967295.0); }

struct Soil {
	float y;
	vec3 n;
	vec3 col;
};

// The ground at p.
Soil gf_soil(vec2 p) {
	vec4 g = textureLod(lie, (-p - lie_at.xy + 0.5) / lie_at.z, 0.0);
	vec3 col = read(textureLod(over_ground, vec3((-p - FROM + 1.0) / (SIZE + 2.0), 3.0), 0.0)).rgb;
	return Soil(lie_at.w + g.r, normalize(vec3(g.g, 1.0, g.b)), col);
}

// What grows at p; nothing at all on a square that is bare, however green its neighbours are.
vec4 gf_cover(vec2 p) {
	vec2 at = -p;
	vec2 s = (at - FROM) * 2.0;
	bool off = any(lessThan(s, vec2(0.0))) || any(greaterThanEqual(s, SIZE * 2.0));
	if (off || (all(greaterThan(at, hole.xy)) && all(lessThan(at, hole.zw))) || texelFetch(growth, ivec2(s), 0).r <= 0.0) {
		return vec4(0.0);
	}
	vec4 grown = textureLod(growth, s / (SIZE * 2.0), 0.0);
	for (int i = 0; i < lows; i++) {
		if (distance(at, low[i].xy) < low[i].z) {
			grown.g = min(grown.g, low[i].w);
		}
	}
	return grown;
}

// Everything about a blade is settled here; the light only falls on the colour it is given.
// VERTEX: across, up, and a petal's rim or how much stouter a blade without a knee is. UV: the number of the blade in its patch (of a plant: of the frond), and what it is.
void vertex() {
	float wind = 0.75 + 1.5 * sky_fall.w;
	float wet = sky_fall.x;
	float snow = sky_fall.y;
	int own = int(UV.x + 0.5);
	int sort = int(UV.y + 0.5); // 0 a blade, 1 the flower on a blade's tip, 2 the frond of a leafy plant
	vec3 eye = turned(CAMERA_POSITION_WORLD);
	ivec2 metre = ivec2(floor(-MODEL_MATRIX[3].xz));
	if (sort < 2) {
		// the set holds what is seen when looking between x and the diagonal; for any other way to look it is mirrored
		vec2 look = INV_VIEW_MATRIX[2].xz;
		float size = INSTANCE_CUSTOM.w;
		vec2 mid = INSTANCE_CUSTOM.xy + 0.5 * size - 0.5;
		mid = (abs(look.y) > abs(look.x) ? mid.yx : mid) * vec2(look.x < 0.0 ? -1.0 : 1.0, look.y < 0.0 ? -1.0 : 1.0);
		// its blades are spread over its square metres in turn, so that every one of them has as many
		int wide = int(size + 0.5);
		int m = own % (wide * wide);
		own = int(INSTANCE_CUSTOM.z + 0.5) + own / (wide * wide);
		metre = ivec2(floor(eye.xz)) + ivec2(floor(mid - 0.5 * size + 1.0)) + ivec2(m % wide, m / wide);
	}
	vec3 ra = gf_rand(metre, own);
	vec3 rb = gf_rand(metre, own + 4096);
	vec2 root = vec2(metre) + ra.xy;
	// tussocks: a blade belongs to the nearest of a few jittered centres, stands in toward it and leans out from it
	vec2 tg = root / 0.62 - 0.5;
	ivec2 ti = ivec2(floor(tg));
	vec2 heart = root;
	float best = 9.0;
	vec3 clump = vec3(0.5);
	for (int k = 0; k < 4; k++) {
		ivec2 c = ti + ivec2(k & 1, k >> 1);
		vec3 r = gf_rand(c, 9001);
		vec2 h = (vec2(c) + 0.5 + (r.xy - 0.5) * 0.7) * 0.62;
		float d = distance(h, root);
		if (d < best) {
			best = d;
			heart = h;
			clump = vec3(r.z, fract(r.z * 17.0), fract(r.z * 71.0));
		}
	}
	root = mix(root, heart, 0.24 * ra.z);
	if (sort == 2) {
		root = -MODEL_MATRIX[3].xz;
		heart = root;
	}
	vec4 grown = sort == 2 ? vec4(1.0, 0.0, 0.0, 0.0) : gf_cover(root);
	Soil soil = gf_soil(root);
	vec3 foot = vec3(root.x, sort == 2 ? MODEL_MATRIX[3].y : soil.y, root.y);
	float away = distance(foot, eye);
	// thinning: every blade has its own place in the order, and shrinks into the ground before its turn
	float share = min(1.0, pow(NEAR / max(away, 0.01), THIN));
	float order = (float(own) + rb.x) / sward;
	float up = clamp((share - order) / (0.22 * share), 0.0, 1.0) * step(rb.y * 0.999, grown.r) * (1.0 - smoothstep(reach * 0.72, reach * 0.98, away));
	float melt = smoothstep(reach * 0.22, reach * 0.8, away);
	// kinds: broad leaves, dry stalks, seed heads, flowers in drifts of one colour
	float broad = step(rb.z, grown.b * 0.85) * step(0.35, clump.y);
	float wild = grown.a;
	vec3 drift = gf_rand(ivec2(floor((root + 3.0 * sin(root.yx * 0.31)) / 9.0)), 77);
	float blooms = step(fract(rb.z * 7.0 + 0.13), (wild - 0.25) * 1.5) * step(0.38, drift.x) * step(float(own), FLOWERS - 0.5) * (1.0 - smoothstep(FLOWERS_TO - 5.0, FLOWERS_TO - 0.5, away));
	if (sort == 1) {
		up *= blooms;
	}
	if (sort == 2) {
		up = 1.0 - smoothstep(30.0, PLANTS_TO, away);
	}
	vec3 pos = foot; // nothing left of it: every corner in one place draws nothing
	vec3 normal = soil.n;
	if (up > 0.0) {
		float seedy = (1.0 - blooms) * step(fract(rb.z * 13.0 + 0.4), wild * 0.16);
		float dry = max(step(fract(rb.x * 31.0), 0.045 + 0.07 * wild), seedy);
		broad *= (1.0 - seedy) * (1.0 - blooms);
		float tall = grown.g * (0.55 + 0.75 * ra.z) * mix(0.72, 1.3, clump.x) * mix(1.0, 0.62, broad) * (1.0 + 0.45 * seedy + 0.35 * dry * (1.0 - seedy));
		tall = mix(tall, max(tall, 0.2) * 1.15, blooms);
		// of a plant: which (0 dock, 1 fern, 2 reed), its size and its turn
		float reed = step(1.5, INSTANCE_CUSTOM.x);
		float fern = step(0.5, INSTANCE_CUSTOM.x) * (1.0 - reed);
		float grand = INSTANCE_CUSTOM.y;
		if (sort == 2) {
			tall = mix(mix(0.36, 0.62, fern), 1.25, reed) * (0.7 + 0.45 * grand) * (0.75 + 0.4 * ra.y);
		}
		tall *= up;
		// where it leans: out of its tussock, each tussock with a mind of its own, then the wind and whoever wades through
		float turn = ra.x * 41.0;
		float spin = clump.y * 6.2832;
		vec2 face = vec2(cos(turn), sin(turn));
		vec2 lean = normalize((root - heart) / 0.3 + vec2(cos(spin), sin(spin)) * 0.7 + face * 0.8 + 1e-3) * mix(0.12, 0.75, rb.y * rb.y * 0.6 + 0.4 * clump.z) * mix(1.0, 1.9, broad);
		if (sort == 2) {
			float a = (float(own) + 0.55 * ra.x) * TAU / FRONDS + INSTANCE_CUSTOM.z - PI;
			face = vec2(cos(a), sin(a));
			lean = face * mix(mix(0.95, 1.5, fern) * (0.6 + 0.8 * ra.z), 0.1 + 0.3 * ra.z, reed);
		}
		float front = v_front(-foot.xz, TIME);
		float give = mix(1.0, 0.35, broad);
		lean -= V_WIND * give * (0.24 * v_lean(-foot.xz, TIME, front, wind) + (0.03 + 0.1 * front) * min(wind, 2.0) * sin(TIME * 6.3 + rb.x * 6.2832 + foot.x * 0.9));
		lean -= v_brush(turned(foot) + vec3(0.0, 0.1, 0.0), 0.6, TIME).xz * 3.2;
		// a bow that keeps its length however far it is pushed
		vec3 tip = tall * vec3(lean.x, 1.0, lean.y) / sqrt(1.0 + dot(lean, lean));
		vec3 knee = tall * vec3(lean.x * 0.22, 0.62, lean.y * 0.22);
		float t = sort == 1 ? 1.0 : VERTEX.y;
		vec3 along = 2.0 * (1.0 - t) * knee + 2.0 * t * (tip - knee) + vec3(0.0, 1e-4, 0.0);
		vec3 to_eye = normalize(eye - foot);
		vec2 across = normalize(vec2(to_eye.z, -to_eye.x) + 1e-4);
		// a blade seen edge on would be thinner than a pixel, so each turns a little toward the eye
		face = normalize(face + across * sign(dot(face, across) + 1e-4) * 0.75);
		float side = VERTEX.x * (1.0 + VERTEX.z) * float(sort == 0);
		float px = away * 2.0 / (abs(PROJECTION_MATRIX[1][1]) * VIEWPORT_SIZE.y); // metres a pixel covers there
		float broadness = max((0.0052 + 0.0042 * rb.z) * mix(1.0, 3.4, broad) * mix(1.0, 0.6, max(seedy, blooms)) * pow(SWARD / sward, 0.6) * pow(share, -0.72), px * 0.56);
		float taper = broad > 0.5 ? sqrt(max(0.0, 1.0 - t)) * (0.45 + 1.7 * t) : 1.0 - pow(t, 1.8);
		if (seedy > 0.5 && t > 0.6 && t < 0.9) {
			taper = 2.4;
		}
		pos += vec3(0.0, -0.015, 0.0) + 2.0 * (1.0 - t) * t * knee + t * t * tip + vec3(face.x, 0.0, face.y) * side * broadness * taper * smoothstep(0.0, 0.25, up);
		// light: the blade's own rounded face up close, the ground's further off, so that a far field is calm
		vec3 n = normalize(cross(vec3(face.x, 0.0, face.y), along));
		n *= sign(dot(n, to_eye) + 1e-5);
		n = normalize(n + vec3(face.x, 0.0, face.y) * side * 0.55);
		normal = normalize(mix(n, soil.n, mix(0.5, 1.0, melt)));
		// colour: out of the painted ground, dark in the thick of it at the foot, clear green or straw at the tip
		vec3 earth = soil.col * vec3(1.03, 1.0, 0.92);
		float light = dot(earth, vec3(0.3, 0.6, 0.1));
		float sweep = 0.5 + 0.3 * sin(foot.x * 0.19 + foot.z * 0.11) + 0.2 * sin(foot.z * 0.31 - foot.x * 0.07);
		vec3 green = mix(vec3(0.62, 1.32, 0.34), vec3(1.25, 1.3, 0.36), clamp(sweep * 0.6 + clump.x * 0.55 - 0.1, 0.0, 1.0));
		green = mix(green, vec3(0.5, 1.28, 0.42), broad);
		vec3 blade = mix(earth, max(light, 0.045) * green, 0.72) * (0.82 + 0.36 * clump.z) * (0.9 + 0.2 * ra.z);
		blade = mix(blade, max(light, 0.06) * vec3(2.3, 1.75, 0.82), dry * 0.8);
		float deep = mix(0.3, 0.62, max(1.0 - grown.r, 0.4 * smoothstep(12.0, 26.0, away)));
		vec3 col = blade * mix(deep, 1.42, t * (0.55 + 0.45 * t));
		// the wind turns the blades over and shows their paler backs: a gust is a band of light running through the meadow
		col *= mix(vec3(1.0), 0.95 + vec3(0.62, 0.58, 0.44) * front * min(wind, 1.2), t * 0.9);
		col = mix(col, earth * mix(0.84, 1.12, t), melt);
		float thin = mix(0.95, 0.35, melt) * t;
		if (sort == 1) {
			vec3 petal = drift.y < 0.34 ? vec3(0.62, 0.56, 0.45) : (drift.y < 0.62 ? vec3(0.62, 0.36, 0.035) : (drift.y < 0.84 ? vec3(0.24, 0.17, 0.42) : vec3(0.46, 0.09, 0.035)));
			col = VERTEX.z > 0.5 ? petal * (0.8 + 0.4 * ra.y) : mix(vec3(0.42, 0.24, 0.03), petal * 0.4, step(0.62, drift.y));
			vec3 axis = normalize(vec3(lean.x, 1.5, lean.y) + 0.8 * to_eye);
			vec3 e1 = normalize(cross(axis, vec3(0.3, 0.1, 1.0)));
			vec3 e2 = cross(axis, e1);
			float r = max(0.014 + 0.011 * ra.y, px * 0.9) * smoothstep(0.0, 0.4, up);
			pos += (e1 * VERTEX.x + e2 * VERTEX.y) * r + axis * VERTEX.z * r * 0.35;
			normal = normalize(axis + 0.4 * (e1 * VERTEX.x + e2 * VERTEX.y));
			thin = 0.5;
		}
		if (sort == 2) {
			// a rib with toothed leaflets either side, drawn out into a fern, a dock or a reed
			vec2 aside = vec2(-lean.y, lean.x) / max(length(lean), 1e-3);
			float shape = mix(mix(sqrt(t) * (1.0 - t * t) * 1.5, sin(3.1416 * pow(t, 0.62)), fern), 1.0 - 0.9 * t * t, reed);
			float out_ = VERTEX.x * tall * (1.0 - 0.4 * fern * step(0.84, grand)) * mix(mix(0.26, 0.23, fern), 0.012, reed) * shape;
			pos += vec3(aside.x, 0.0, aside.y) * out_ - vec3(0.0, 0.35 * abs(out_), 0.0);
			n = normalize(cross(vec3(aside.x, 0.0, aside.y), -along) + 1e-4);
			n *= sign(n.y + 1e-4);
			normal = normalize(mix(n + vec3(aside.x, 0.0, aside.y) * VERTEX.x * 0.4, soil.n, 0.25 + 0.5 * melt));
			vec3 frond = mix(mix(vec3(0.62, 1.22, 0.5), vec3(0.95, 1.35, 0.34), fern), vec3(0.9, 1.2, 0.42), reed);
			frond = mix(frond, vec3(1.25, 0.86, 0.36), fern * step(0.84, grand) * (0.1 + 0.45 * ra.x)); // the odd fern turned, frond by frond
			col = max(light, 0.05) * frond * (0.75 + 0.5 * grand) * mix(0.38, 1.35, t) * (0.86 + 0.28 * abs(VERTEX.x));
			col = mix(col, earth, melt * 0.6);
			thin = 0.6 * t;
		}
		col *= 1.0 - 0.26 * wet * (1.0 - 0.6 * t);
		col = mix(col, vec3(0.56, 0.6, 0.73) * (0.75 + 0.3 * t), smoothstep(0.0, 0.7, snow) * (0.35 + 0.45 * t) * (0.7 + 0.3 * ra.y));
		// The original darkens every corner of the finished picture (GTAO), and a sward is nothing but corners: at the foot
		// little light is left. Far off the blades are to look like the ground, which has no such shade.
		float open = sort == 1 ? 1.0 : mix(1.0, mix(0.4, 0.8, t), (0.5 + 0.5 * grown.r) * (1.0 - melt));
		tint = col;
		leaf = vec3(thin, melt, open);
	}
	VERTEX = (VIEW_MATRIX * vec4(turned(pos), 1.0)).xyz;
	NORMAL = mat3(VIEW_MATRIX) * turned(normal);
}

// A sward shades itself: a lone flat blade would throw the whole sky back and look frosted.
float shine() {
	return mix(0.2, 0.8, sky_fall.x);
}

void fragment() {
	FOG = air(mat3(INV_VIEW_MATRIX) * VERTEX);
	ALBEDO = tint;
	ROUGHNESS = mix(0.78 - 0.3 * sky_fall.x, 0.96, leaf.y);
	SPECULAR = 0.5 * sqrt(shine() * 0.33); // only for the sky's reflection: the original gives back about a third of it
	EMISSION = tint * vec3(0.62, 0.73, 1.0) * sky_bolt.w * 0.5;
	AO = leaf.z;
	AO_LIGHT_AFFECT = 1.0;
	// both faces of a blade are lit alike
	if (!FRONT_FACING) {
		NORMAL = -NORMAL;
	}
	FINISH(AO, AO, 0.0)
}

void light() {
	vec3 falls = LIGHT_COLOR * ATTENUATION;
#ifdef OLDER
	if (LIGHT_IS_DIRECTIONAL) {
		falls = SUNLIGHT * ATTENUATION;
	}
#endif
	float on = clamp(dot(NORMAL, LIGHT), 0.0, 1.0);
	// light through a thin blade: full in the face of a low sun, a little from behind at any hour
	float into = clamp(dot(-VIEW, LIGHT), 0.0, 1.0);
	float behind = clamp(0.35 - 0.65 * dot(NORMAL, LIGHT), 0.0, 1.0);
	into *= into;
	into *= into;
	vec3 matt = falls * (on / PI + vec3(0.42, 0.36, 0.13) * leaf.x * (1.9 * into + 0.55 * behind));
	// what glances off it, by the same rule as three.js
	vec3 h = normalize(VIEW + LIGHT);
	float a2 = ROUGHNESS * ROUGHNESS * ROUGHNESS * ROUGHNESS;
	float nh = clamp(dot(NORMAL, h), 0.0, 1.0);
	float nv = clamp(dot(NORMAL, VIEW), 0.0, 1.0);
	float vh = clamp(dot(VIEW, h), 0.0, 1.0);
	float spread = nh * nh * (a2 - 1.0) + 1.0;
	float hidden = max(on * sqrt(a2 + (1.0 - a2) * nv * nv) + nv * sqrt(a2 + (1.0 - a2) * on * on), 1e-6);
	float glance = exp2((-5.55473 * vh - 6.98316) * vh);
	vec3 glance_ = falls * on * shine() * (0.04 * (1.0 - glance) + glance) * 0.5 / hidden * a2 / (PI * spread * spread) * SPECULAR_AMOUNT;
#ifdef OLDER
	if (LIGHT_IS_DIRECTIONAL) {
		SUN(matt, glance_)
		matt = vec3(0.0);
		glance_ = vec3(0.0);
	}
#endif
	DIFFUSE_LIGHT += matt;
	SPECULAR_LIGHT += glance_;
}
