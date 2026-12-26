shader_type spatial;
// The land round Hearthfen, after the browser game's photographed ground (web/src/game/look/ground-shader.ts) and read from
// its own maps (scripts/look/over.gd): what kind of ground lies where, in what colour, and how far it is to a road's edge.
// Six scans compete for a dot and the tallest wins, so stones stand through the earth and leaves lie on the grass. Only
// those that take part are read, so most of the picture costs a few reads.

#include "ground.gdshaderinc"
#include "hour.gdshaderinc"
#include "weathered.gdshaderinc"
#include "older.gdshaderinc"

uniform sampler2DArray over_ground : source_color, filter_linear, repeat_disable;
uniform sampler2D over_way : filter_linear, repeat_disable;
// Hearthfen's own floor, 64 m across: trodden earth, and the shade at the foot of things
uniform sampler2D plan : filter_linear_mipmap, repeat_disable;
// where fights have worn the ground bare: x, z, radius
uniform vec3 ring;

const vec2 FROM = vec2(-236.0, -212.0);
const vec2 SIZE = vec2(348.0, 284.0);
const int KIND[6] = { GRASS, MOSS, LITTER, DIRT, ROCK, MUD };

varying vec3 place;
varying vec3 up;

void vertex() {
	place = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	up = mat3(MODEL_MATRIX) * NORMAL;
}

float past_edge(vec2 at) {
	return (texture(over_way, (at - FROM + 0.25) / 348.5 * vec2(1.0, 348.5 / 284.5)).r - 0.5) * 6.0;
}

// The ring of one drop on water: a new one in each cell, fewer as the rain eases.
float drop_ring(vec2 p, float k) {
	vec2 i = floor(p);
	float h = dot_of(i + k);
	float t = fract(TIME * (1.1 + h * 0.5) + h * 7.0);
	float d = length(fract(p) - 0.5 - (vec2(dot_of(i + k + 3.1), dot_of(i + k + 9.7)) - 0.5) * 0.4);
	return (1.0 - smoothstep(0.0, 0.05, abs(d - t * 0.34))) * (1.0 - t) * clamp((sky_fall.z * 1.3 - dot_of(i + k + 5.3)) * 6.0, 0.0, 1.0);
}

void fragment() {
	FOG = air(mat3(INV_VIEW_MATRIX) * VERTEX);
	vec2 at = place.xz;
	vec3 n = normalize(up);
	float far = length(VERTEX);
	float nA = soft(at * 0.9);
	float nB = soft(at * 0.9 + 37.0);
	float nC = soft(at * 3.7 + 11.0);
	float nD = soft(at * 9.0 + 5.0);
	float ragged = nC * 0.62 + nD * 0.38 - 0.5;
	float broad = soft(at * 0.21 + 60.0);
	float wide = soft(at * 0.047 + 9.0);

	// what kind of ground this is and the painted colour of each kind, read a little to the side so that no border follows the map's squares
	vec2 near_by = at + (vec2(nA, nB) - 0.5) * 1.3 + (vec2(nC, nD) - 0.5) * 0.4;
	vec2 m = (near_by - FROM + 1.0) / (SIZE + 2.0);
	vec4 turf = read(texture(over_ground, vec3(m, 0.0)));
	vec4 soil = read(texture(over_ground, vec3(m, 1.0)));
	vec4 rock = read(texture(over_ground, vec3(m, 2.0)));
	float wet = max(0.0, 1.0 - rock.a * 2.0);
	// past the edge of the map: more of the same wood
	float out_ = smoothstep(0.0, 14.0, max(max(FROM.x - at.x, at.x - FROM.x - SIZE.x), max(FROM.y - at.y, at.y - FROM.y - SIZE.y)));
	turf = mix(turf, vec4(mix(vec3(0.047, 0.069, 0.023), vec3(0.102, 0.144, 0.045), wide), 0.55 + 0.3 * broad), out_);
	soil = mix(soil, vec4(0.078, 0.057, 0.030, 0.45 - 0.3 * broad), out_);
	wet *= 1.0 - out_;
	float grassy = turf.a;
	float rocky = max(0.0, 1.0 - turf.a - soil.a);
	float lying = n.y + ragged * 0.12;
	float steep = smoothstep(0.93, 0.74, lying);
	// a wooded hillside is moss and dark earth, and rock only where it is too steep to hold them
	float freed = rocky * smoothstep(0.58, 0.7, lying);
	rocky += (1.0 - rocky) * smoothstep(0.66, 0.5, lying) - freed;
	grassy += freed * smoothstep(0.38, 0.6, nA * 0.45 + broad * 0.55);
	turf.rgb = mix(turf.rgb, vec3(0.062, 0.078, 0.024), freed);
	soil.rgb = mix(soil.rgb, vec3(0.080, 0.060, 0.038), freed);
	rock.rgb = mix(rock.rgb * vec3(0.62, 0.57, 0.46), vec3(0.115, 0.095, 0.070), out_);
	grassy = smoothstep(0.3, 0.7, grassy + ragged * 0.7);
	rocky = smoothstep(0.3, 0.7, rocky + ragged * 0.6);
	float all = max(1.0, grassy + rocky);
	grassy /= all;
	rocky /= all;

	// bare earth where people stand and work, where fights go round, and down the sides of a pit
	vec2 in_plan = (at + (vec2(nB, nA) - 0.5) * 0.35) / 64.0 + 0.5;
	vec4 drawn = max(abs(in_plan.x - 0.5), abs(in_plan.y - 0.5)) < 0.5 ? texture(plan, in_plan) : vec4(0.0);
	bool side = n.y + ragged * 0.1 < 0.6;
	float worn = max(smoothstep(0.3, 0.62, drawn.r + ragged * 0.5), smoothstep(ring.z + 0.8, ring.z - 1.6, distance(at, ring.xy) + ragged * 2.4) * step(0.1, ring.z));
	soil.rgb = mix(soil.rgb, vec3(0.159, 0.117, 0.051), worn);
	grassy *= 1.0 - worn;
	rocky *= 1.0 - worn;

	// the road: worn earth with an edge of its own, two wheel ruts, and a crown the wheels miss
	float past = past_edge(at);
	float way = (1.0 - smoothstep(-0.3, 0.3, past + ragged * 1.5 + (nA - 0.5) * 0.9)) * (1.0 - out_);
	float rut = 0.0;
	float wheel = 0.0;
	float crown = 0.0;
	if (way > 0.0) {
		wheel = past + 1.15 + (nB - 0.5) * 0.35;
		rut = exp(-wheel * wheel * 16.0) * smoothstep(0.2, 0.55, soft(at * 0.17 + 21.0)) * way;
		crown = smoothstep(-1.45, -1.9, past + ragged * 0.8) * smoothstep(0.42, 0.7, soft(at * 0.13 + 70.0) + ragged * 0.4);
	}
	float bare = (1.0 - grassy - rocky) * (1.0 - way);
	grassy = mix(grassy, crown * 0.4, way);
	rocky *= 1.0 - way;
	float bank = smoothstep(0.12, 0.45, wet + ragged * 0.25) * (1.0 - steep * 0.7);
	float mud = max(bank * (1.0 - rocky), rut * 0.6);
	float drift = smoothstep(0.42, 0.62, broad * 0.65 + nA * 0.35 + ragged * 0.25);
	float patch_ = max(worn, smoothstep(0.46, 0.64, soft(at * 0.31 + 90.0) * 0.7 + nB * 0.3 + ragged * 0.2));
	float w[6];
	w[0] = grassy * (1.0 - drift) * (1.0 - mud);
	w[1] = grassy * drift * (1.0 - mud);
	w[2] = bare * (1.0 - patch_) * (1.0 - mud);
	w[3] = (bare * patch_ + way * (1.0 - grassy)) * (1.0 - mud);
	w[4] = rocky * (1.0 - mud);
	w[5] = mud;

	// steep faces are read from the side they face, not from above, where they would smear
	bool along_z = abs(n.x) > abs(n.z);
	vec2 from = side ? (along_z ? place.zy : place.xy) : at;
	vec3 px = dFdx(place);
	vec3 py = dFdy(place);
	vec2 dx = side ? (along_z ? px.zy : px.xy) : px.xz;
	vec2 dy = side ? (along_z ? py.zy : py.xy) : py.xz;
	// no visible repeat: patches a few metres wide each read the scan at a shift of their own
	float pick = soft(at * 0.19 + 3.0) * 7.0;
	float next = smoothstep(0.36, 0.64, fract(pick) + ragged * 0.35);
	vec2 shift_a = sin(vec2(3.1, 7.3) * floor(pick));
	vec2 shift_b = sin(vec2(3.1, 7.3) * (floor(pick) + 1.0));
	// a second, wider read takes over with distance
	float off = smoothstep(16.0, 55.0, far);
	// where the sward stands the ground is its own shade: dark and quiet between the blades that are drawn
	float under = grassy * (1.0 - way) * (1.0 - smoothstep(14.0, 40.0, far));
	float calm = (1.0 - 0.5 * smoothstep(14.0, 70.0, far)) * (1.0 - 0.5 * under);
	vec4 got[6];
	float best = 0.0;
	for (int i = 0; i < 6; i++) {
		got[i] = vec4(MID, MID, MID, 0.5);
		if (w[i] < 0.012) {
			w[i] = 0.0;
			continue;
		}
		float s = TILE[KIND[i]];
		float layer = float(KIND[i]);
		vec4 c = vec4(0.0);
		if (off < 0.99) {
			c = read(textureGrad(ground_color, vec3(from * s + shift_a, layer), dx * s, dy * s));
			if (next > 0.01) {
				c = mix(c, read(textureGrad(ground_color, vec3(from * s + shift_b, layer), dx * s, dy * s)), next);
			}
		}
		if (off > 0.01) {
			c = mix(c, read(textureGrad(ground_color, vec3(from.yx * s * 0.23 + 0.37, layer), dx.yx * s * 0.23, dy.yx * s * 0.23)), off);
		}
		c.rgb = mix(vec3(MID), c.rgb, calm * (i == 2 ? 0.7 : (i == 3 ? mix(0.7, 1.0, way) : 1.0)));
		got[i] = c;
		w[i] *= 0.12 + c.a;
		best = max(best, w[i]);
	}
	float sum = 0.0;
	for (int i = 0; i < 6; i++) {
		w[i] = max(0.0, w[i] - best * 0.42);
		w[i] *= w[i];
		sum += w[i];
	}
	vec3 c = vec3(0.0);
	vec2 lean = vec2(0.0);
	float high = 0.0;
	float rough = 0.0;
	float took = 1e-4;
	vec3 sward = mix(turf.rgb, soil.rgb * vec3(0.72, 0.86, 0.5), way * 0.4);
	for (int i = 0; i < 6; i++) {
		w[i] /= max(sum, 1e-6);
		if (w[i] <= 0.0) {
			continue;
		}
		c += (i < 2 ? sward : (i == 4 ? rock.rgb : soil.rgb)) * got[i].rgb * (w[i] / MID);
		high += got[i].a * w[i];
		if (w[i] > 0.06 && far < 110.0) {
			float s = TILE[KIND[i]];
			vec3 r = textureGrad(ground_relief, vec3(from * s + (next > 0.5 ? shift_b : shift_a), float(KIND[i])), dx * s, dy * s).xyz;
			lean += (r.xy * 2.0 - 1.0) * w[i];
			rough += r.z * w[i];
			took += w[i];
		}
	}
	lean *= 1.25 / took * (1.0 - smoothstep(60.0, 110.0, far));
	rough = far < 110.0 ? rough / took : 0.92;
	float green = w[0] + w[1];
	float earth = w[2] + w[3] + w[5];

	// the land is not one tone: broad drifts of light and shade, warm and cool
	c *= 0.84 + 0.32 * (wide * 0.55 + broad * 0.45);
	c *= mix(vec3(1.0), mix(vec3(0.93, 1.02, 1.02), vec3(1.1, 1.0, 0.8), soft(at * 0.09 + 33.0)), green * 0.75);
	// beds in the rock, tilted and broken, stand out on every steep face
	float shelf = steep * rocky;
	float up_ = 0.0;
	if (shelf > 0.0) {
		float lay = place.y * 1.5 + (place.x + place.z) * 0.09 + soft(at * 0.3) * 1.3 + ragged * 0.35;
		float bed = soft(vec2(lay, 4.5));
		c *= 1.0 + (bed * 0.6 + soft(vec2(lay * 2.9, 9.5)) * 0.4 - 0.5) * 1.1 * shelf;
		up_ = (soft(vec2(lay + 0.12, 4.5)) - bed) * 2.2 * shelf;
	}
	// wheels press the way down and dark; hollows and the foot of a bank stay damp
	c *= 1.0 - 0.3 * rut;
	float damp = clamp(max(bank * 0.8, 0.12 * (earth + green * 0.4)), 0.0, 1.0);
	float pooled = damp * smoothstep(0.52, 0.2, high + ragged * 0.25);
	c *= 1.0 - 0.34 * damp - 0.2 * pooled;
	c *= 1.0 - 0.45 * under;
	pooled *= 0.2; // a hollow is a mirror only while it is wet
	float shade = drawn.a * (1.0 - out_);
	rough = mix(clamp(rough, 0.45, 1.0), 0.16, pooled * 0.85);
	float shine = mix(0.25, 0.5, pooled);
	float level_ = smoothstep(0.93, 0.99, n.y);
	vec3 thrown = vec3(0.0);
	float open = 1.0;
	if (sky_fall.x + sky_fall.y + sky_bolt.w > 0.004) {
		open = open_sky(place, vec3(0.0));
	}
	// what the sky has done to it (engine/ground.ts, SKY_COLOR): water stands where the ground is low and bare, and only on
	// the flat; the crowns dry first and the hollows last
	float pool = 0.0;
	float ring_ = 0.0;
	if (sky_fall.x > 0.004) {
		float wetness = sky_fall.x * open;
		float dip = rut * 0.4 + (0.5 - high) * 0.22;
		float q = soft(at * 0.34) * 0.64 + soft(at * 1.05 + 19.0) * 0.36 + dip;
		float level = mix(0.9, 0.7, wetness) - earth * 0.09 + w[4] * 0.12;
		pool = smoothstep(level, level + 0.1, q) * level_ * smoothstep(0.15, 0.6, wetness);
		float from_ = clamp((0.75 - q) * 1.3, 0.0, 0.75);
		float soaked = smoothstep(from_, from_ + 0.2, wetness) * sqrt(wetness);
		c *= 1.0 - soaked * (green * 0.12 + earth * 0.34 + w[4] * 0.28);
		float muddy = clamp(earth * 1.15 + w[4] * 0.25, 0.0, 1.0) * soaked * level_;
		c *= mix(vec3(1.0), vec3(1.02, 0.84, 0.64), muddy);
		c *= 1.0 - 0.22 * soaked * smoothstep(level - 0.08, level, q) * level_;
		c = mix(c, c * vec3(0.62, 0.56, 0.48), pool);
		// a film on the mud, slick in patches, and the water itself: both give back the sky
		float slick = smoothstep(0.48, 0.72, soft(at * vec2(1.5, 0.8) + 11.0)) * muddy;
		rough = mix(rough, 0.42, max(slick * 0.8, soaked * 0.35));
		rough = mix(rough, 0.07, pool);
		shine = mix(shine, 0.5, max(pool, slick));
		lean *= 1.0 - smoothstep(0.0, 0.35, pool); // level before it is a mirror, or a bright line runs round its edge
		if (sky_fall.z > 0.02 && far < 34.0) {
			float struck_ = smoothstep(0.6, 0.95, pool) + 0.3 * smoothstep(0.5, 0.8, muddy);
			ring_ = struck_ > 0.01 ? (drop_ring(at * 1.7, 0.0) + drop_ring(at * 2.3 + 0.5, 17.0)) * struck_ * (1.0 - smoothstep(18.0, 34.0, far)) : 0.0;
		}
	}
	if (sky_fall.y > 0.004) {
		// high ground takes it first and keeps it longest; steep faces, trodden earth and wheel tracks show through
		float depth = sky_fall.y * open * (1.0 + 0.6 * smoothstep(3.0, 16.0, place.y));
		float sn = soft(at * 0.21 + 7.0) * 0.6 + soft(at * 1.3) * 0.25 + soft(at * 6.0) * 0.15;
		float cover = smoothstep(0.0, 0.22, depth * 1.12 - sn - earth * 0.45) * smoothstep(0.72, 0.92, n.y);
		cover *= 1.0 - 0.5 * smoothstep(0.35, 0.85, max(earth, way)) * (0.7 + 0.6 * soft(at * 0.9 + 3.0));
		c = mix(c, vec3(0.56, 0.6, 0.73) * (0.9 + 0.2 * soft(at * 2.6)), cover * 0.93);
		c *= 1.0 - 1.2 * sky_fall.x * cover * (1.0 - cover) * (1.0 - cover); // slush where it thaws
		lean *= 1.0 - cover * 0.6;
		pool *= 1.0 - cover;
		ring_ *= 1.0 - cover;
		rough = mix(rough, 0.78, cover);
	}
	thrown = struck(c, n, open) + (hour_haze.rgb * vec3(0.27, 0.31, 0.48) + 0.045) * ring_ * 0.6;
	if (sky_mist.x > 0.001) {
		// mist that drifts over the ground in the middle distance
		vec2 mp = -at - sky_mist.yz;
		float mist = smoothstep(0.42, 0.78, soft(mp * 0.085) * 0.68 + soft(mp * 0.23 - sky_mist.yz * 0.11 + 41.0) * 0.32) * sky_mist.x * smoothstep(5.0, 16.0, far) * 0.72;
		float all_ = 1.0 - (1.0 - mist) * (1.0 - FOG.a);
		FOG = vec4(((hour_haze.rgb * 1.28 + 0.025) * mist * (1.0 - FOG.a) + FOG.rgb * FOG.a) / max(all_, 0.0001), all_);
	}
	ALBEDO = c * (1.0 - 0.3 * shade);
	EMISSION = thrown;
	AO = (1.0 - 0.6 * shade) * mix(0.62, 1.0, max(pool, smoothstep(0.1, 0.6, high))) * (1.0 - 0.25 * rut);
	AO_LIGHT_AFFECT = 0.2;
	ROUGHNESS = rough;
	SPECULAR = shine;
	// the scan's top is north: up the picture is against z
	vec3 to = side ? vec3(along_z ? 0.0 : lean.x, lean.y, along_z ? lean.x : 0.0) : vec3(lean.x, 0.0, -lean.y);
	if (rut > 0.01) {
		vec2 out_way = vec2(past_edge(at + vec2(0.4, 0.0)), past_edge(at + vec2(0.0, 0.4))) - past;
		to.xz -= out_way * wheel * rut * 7.0 * (1.0 - smoothstep(0.0, 0.35, pool));
	}
	NORMAL = normalize((VIEW_MATRIX * vec4(n + to + vec3(0.0, up_, 0.0), 0.0)).xyz);
	FINISH(AO, mix(1.0, AO, 0.2), 0.0)
}

#define GLANCE 0.25
#include "plain_light.gdshaderinc"
