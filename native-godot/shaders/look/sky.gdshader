shader_type sky;
// The browser game's sky: air that scatters light by day (three's Sky as engine/sky.ts tames it), the Painted Dusk dome with
// its sun, moon and star river over it (engine/sky-dusk.ts), fair weather clouds (look/clouds.ts) and the grey deck of bad
// weather. Clouds read one small picture: twice where the sky is open, seven times in a cloud. The dome adds three soft noises
// a dot (six after dark), the deck three, and neither is there on a clear day. Stars are a mesh of their own (stars.gdshader).
// The light things take from the sky is another picture, painted in the cube pass: see light_of.

#include "look.gdshaderinc"
#include "hour.gdshaderinc"
#define OF_THE_SKY
#include "older.gdshaderinc"

uniform sampler2D clouds : filter_linear_mipmap, repeat_enable;
// how the shade is lit; new values here make the engine paint the light again
uniform vec3 from_above = vec3(0.1);
uniform vec3 from_below = vec3(0.05);
uniform vec3 own_floor = vec3(0.0);
uniform vec3 own_add = vec3(0.0);
uniform vec3 own_flat = vec3(0.0);
uniform vec3 violet = vec3(1.0);
uniform float own = 0.0;
uniform float open_sky = 1.0;
uniform float shut = 0.62;

const vec3 MOON = vec3(0.20947, 0.30921, 0.92764);
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);

float fbm(vec2 p) {
	return soft(p) * 0.55 + soft(p * 2.13 + 7.1) * 0.3 + soft(p * 4.37 + 3.7) * 0.15;
}

vec3 day_sky(vec3 d) {
	float up = max(d.y, 0.0);
	float inv = 1.0 / (up + 0.15 * pow(93.885 - degrees(acos(up)), -1.253));
	vec3 through = exp(-(hour_air.rgb * 8400.0 + hour_mist.rgb * 1250.0) * inv);
	float mu = dot(d, hour_sun.xyz);
	float half_mu = mu * 0.5 + 0.5;
	float g = hour_mist.w;
	float haze = 0.07957747 * (1.0 - g * g) / pow(1.0 - 2.0 * g * mu + g * g, 1.5);
	vec3 lit = hour_air.w * (hour_air.rgb * 0.05968310 * (1.0 + half_mu * half_mu) + hour_mist.rgb * haze) / (hour_air.rgb + hour_mist.rgb);
	vec3 c = pow(lit * (1.0 - through), vec3(1.5)) * mix(vec3(1.0), sqrt(lit * through), hour_lens.z);
	c = (c + 0.1 * through) * 0.04 + vec3(0.0, 0.0003, 0.00075);
	c += 760.0 * clamp((mu - 0.99995668) * 50000.0, 0.0, 1.0) * min(hour_air.w * through, vec3(80.0));
	// the haze round the sun rolls off early and warms, or the whole view into the light is white
	float peak = max(max(c.r, c.g), c.b);
	float room = mix(1.1, 3.4, smoothstep(60.0, 600.0, peak));
	if (peak > 0.6) {
		float over = 1.0 - exp(-(peak - 0.6) / (room * 2.0));
		c *= (0.6 + room * over) / peak;
		c *= mix(vec3(1.0), vec3(1.05, 0.97, 0.8), over * 0.9);
	}
	return c * hour_lens.x;
}

// The dusk and the night, painted over the air. The colours are as they look on the screen.
vec4 dome(vec3 d) {
	float alpha = hour_dusk.x;
	float dusk = hour_dusk.y;
	float dawn = hour_dusk.z;
	float y = max(d.y, 0.0);
	float to_sun = clamp(dot(normalize(d.xz + 1e-5), normalize(hour_sun.xz + 1e-5)) * 0.5 + 0.5, 0.0, 1.0);
	vec3 night = mix(mix(vec3(0.04667, 0.06125, 0.16827), vec3(0.01298, 0.02315, 0.09531), smoothstep(0.02, 0.24, y)), vec3(0.00402, 0.00700, 0.03434), smoothstep(0.2, 0.75, y));
	// evening starts gold and deepens to rose and violet
	float gold = (1.0 - dawn) * (1.0 - smoothstep(0.6, 0.86, alpha));
	vec3 low = mix(mix(mix(vec3(0.14703, 0.10224, 0.26225), vec3(0.47932, 0.29614, 0.16827), gold), vec3(0.25415, 0.18782, 0.39157), dawn),
		mix(mix(vec3(0.87137, 0.32314, 0.09084), vec3(1.00000, 0.67244, 0.02122), gold), vec3(1.00000, 0.48515, 0.25415), dawn), pow(to_sun, 2.2));
	vec3 mid = mix(mix(vec3(0.20508, 0.09306, 0.20864), vec3(0.85499, 0.53948, 0.03190), gold), vec3(0.55201, 0.22323, 0.32314), dawn);
	vec3 top = mix(mix(vec3(0.02843, 0.02732, 0.12214), vec3(0.41254, 0.29614, 0.08022), gold), vec3(0.10224, 0.14413, 0.39157), dawn);
	vec3 warm = mix(mix(low, mid, smoothstep(0.03, 0.42, y)), top, smoothstep(0.45, 0.95, y));
	float hold = gold * smoothstep(0.08, 0.4, alpha);
	vec3 c = mix(night, warm, max(dusk, hold));
	c += dusk * vec3(0.55, 0.26, 0.07) * pow(max(dot(d, hour_sun.xyz), 0.0), 12.0);
	float wisp = 0.0;
	if (y > 0.03 && y < 0.62 && hour_dusk.w < 1.0) {
		wisp = smoothstep(0.52, 0.82, fbm(d.xz / (y + 0.16) * vec2(0.55, 1.5) + vec2(hour_drift.z * 0.006, 0.0)));
		wisp *= smoothstep(0.03, 0.12, y) * (1.0 - smoothstep(0.3, 0.62, y)) * (1.0 - hour_dusk.w);
		c = mix(c, mix(vec3(0.075, 0.09, 0.17), mix(vec3(0.24, 0.12, 0.2), vec3(0.85, 0.33, 0.13), to_sun * to_sun), dusk), wisp * 0.6);
	}
	if (hour_moon.y > 0.0) {
		float band = 1.0 - smoothstep(0.0, 0.32, abs(dot(d, vec3(0.72029, 0.38015, -0.58023))));
		if (band > 0.0) {
			c += hour_moon.y * band * smoothstep(0.05, 0.3, y) * fbm(d.xz * 7.0 + d.y * 5.0) * vec3(0.045, 0.05, 0.085);
		}
	}
	if (hour_moon.x > 0.0) {
		vec3 right = normalize(cross(MOON, vec3(0.0, 1.0, 0.0)));
		vec2 m = vec2(dot(d, right), dot(d, cross(right, MOON))) / 0.044;
		float toward = dot(d, MOON);
		float away = acos(clamp(toward, -1.0, 1.0));
		float lit = (1.0 - cos(hour_moon.z)) * 0.5;
		c += hour_moon.x * lit * (vec3(0.11, 0.14, 0.24) * exp(-away * 22.0) + vec3(0.03, 0.045, 0.1) * exp(-away * 5.0));
		float r = length(m);
		if (toward > 0.0 && r < 1.04) {
			// a ball lit from the side, with soft seas; the unlit part keeps a faint earthshine
			float day = smoothstep(-0.06, 0.12, dot(vec3(m, sqrt(max(1.0 - r * r, 0.0))), vec3(sin(hour_moon.z), 0.0, -cos(hour_moon.z))));
			float sea = smoothstep(0.42, 0.72, fbm(m * 2.1 + 4.0));
			vec3 face = mix(vec3(0.86, 0.83, 0.72), vec3(0.5, 0.52, 0.56), sea * 0.75) * (1.0 - 0.45 * smoothstep(0.55, 1.5, length(m - vec2(-0.55, 0.3))));
			face = mix(c + vec3(0.035, 0.04, 0.06), face, day);
			c = mix(c, face, (1.0 - smoothstep(0.94, 1.04, r)) * hour_moon.x * (1.0 - wisp * 0.5));
		}
	}
	// the horizon melts into the air the far trees fade to
	vec3 lin = mix(hour_haze.rgb, untone(c, 0.92), smoothstep(0.0, 0.13, d.y));
	alpha = max(alpha, hold * mix(0.5, 0.95, to_sun));
	if (hour_disc.w > 0.0) {
		float rise = d.y - max(hour_sun_at.y, 0.0);
		float belt = hour_disc.w * exp(-rise * rise * 90.0) * pow(to_sun, 10.0) * smoothstep(-0.02, 0.02, d.y);
		vec3 glow = untone(mix(vec3(1.0, 0.82, 0.42), vec3(1.0, 0.45, 0.18), hour_disc.y), 0.92);
		lin = mix(lin, glow, belt * 0.55);
		alpha = max(alpha, belt * 0.6);
		float front = step(0.0, dot(d, hour_sun_at.xyz)) * smoothstep(-0.008, 0.008, d.y) * hour_disc.z;
		if (front > 0.0) {
			vec3 across = normalize(cross(hour_sun_at.xyz, vec3(0.0, 1.0, 0.0)));
			float r = length(vec2(dot(d, across), dot(d, cross(across, hour_sun_at.xyz)) * (1.0 + 0.2 * hour_disc.y))) / hour_disc.x;
			float disc = front * (1.0 - smoothstep(0.9, 1.05, r));
			float halo = front * exp(-max(r - 1.0, 0.0) * 1.6);
			lin = mix(lin, glow, halo * 0.35);
			lin = mix(lin, untone(mix(vec3(1.0, 0.9, 0.5), vec3(1.0, 0.46, 0.16), hour_disc.y), 0.92) * 1.25, disc);
			alpha = max(alpha, max(disc, halo * 0.6));
		}
	}
	return vec4(lin, alpha);
}

float heap(vec2 p, float rise) {
	return smoothstep(hour_cloud.x + rise, hour_cloud.y + rise, texture(clouds, p).r);
}

// One sheet that bends down toward the horizon, lit as heaps are: bright crowns, a grey flat base.
vec4 fair_clouds(vec3 d) {
	vec2 way = normalize(d.xz + 1e-5) / 2300.0;
	vec2 reach = d.xz * CLOUD_REACH / (d.y + 0.26);
	vec2 sunward = hour_sun.xz / max(hour_sun.y, 0.22) / 2300.0;
	vec2 p = hour_drift.xy + reach;
	float dense = 0.0;
	float light = 0.0;
	float k = heap(p, 0.0);
	if (k > 0.0) {
		float bite = texture(clouds, p * 4.1).g;
		k = clamp(k - (1.0 - bite) * 0.7 * (1.0 - k * 0.62), 0.0, 1.0);
		float over = heap(p + sunward * 40.0, 0.02) + heap(p + sunward * 110.0, 0.05);
		float crown = heap(p - way * 70.0, 0.0) + heap(p - way * 150.0, 0.0);
		light = exp(-over * 0.4 - crown * 0.5) * (0.75 + 0.7 * bite) * 1.25;
		dense = smoothstep(0.0, 0.55, k);
	}
	float high = smoothstep(0.56, 0.95, texture(clouds, (hour_drift.xy + reach * 2.1) * 0.8 + 0.37).b) * 0.42 * (1.0 - dense);
	light = mix(clamp(light, 0.0, 1.0), 0.92, high / max(dense + high, 1e-3));
	vec3 c = mix(hour_shade.rgb, hour_lit.rgb, light);
	c += hour_lit.rgb * hour_cloud.w * pow(max(dot(d, hour_sun.xyz), 0.0), 14.0) * (1.0 - dense * 0.75);
	return vec4(mix(hour_haze.rgb, untone(c, 0.94), smoothstep(0.0, 0.3, d.y)), (dense + high) * smoothstep(0.012, 0.16, d.y) * hour_cloud.z);
}

vec3 grey_deck(vec3 d) {
	float y = max(d.y, 0.0);
	float n = fbm(d.xz / (y + 0.22) * vec2(1.1, 1.8) + vec2(hour_drift.z * 0.012, 0.0));
	float to_sun = dot(normalize(d.xz + 1e-5), normalize(hour_sun.xz + 1e-5)) * 0.5 + 0.5;
	vec3 deck = hour_deck.rgb * (0.62 + 0.76 * n) + hour_deck_glow.rgb * (1.0 - smoothstep(0.04, 0.55, y)) * (0.15 + 0.85 * to_sun * to_sun) * smoothstep(0.3, 0.75, n);
	// it melts into the far air as clear sky does, or far trees stand pale before a dark storm; the browser game's does not
	return mix(far_air(), deck, smoothstep(0.02, 0.42, y));
}

// What the browser game lights the shade with, all in one: its hemisphere light, and the sky photographed over plain ground.
// The hemisphere's slope is half as steep again as the light it stands for, because a surface gathers it from all round.
vec3 light_of(vec3 d) {
	vec3 c = own_floor;
	if (d.y > 0.0) {
		c = open_sky > 0.5 ? mix(day_sky(d), hour_deck.rgb, hour_lens.w) + own_add : own_flat;
	}
	c *= own;
	c = mix(c, vec3(dot(c, vec3(0.3, 0.5, 0.2))), 0.35) + max(mix(from_below, from_above, 0.5 + 0.75 * d.y), vec3(0.0));
	// roofs, trees and the ground itself take some of it: least from what looks up, most from what looks down
	return c * violet * (1.0 - shut * (0.27 - 0.3 * d.y));
}

void sky() {
	vec3 d = vec3(-EYEDIR.x, EYEDIR.y, -EYEDIR.z);
	if (AT_CUBEMAP_PASS) {
		COLOR = written(light_of(d));
	} else {
		vec3 c = vec3(0.0);
		if (hour_dusk.x < 0.999) {
			c = day_sky(d);
		}
		if (hour_dusk.x > 0.005) {
			vec4 over = dome(d);
			c = mix(c, over.rgb, over.a);
		}
		if (hour_cloud.z > 0.01 && d.y > 0.012) {
			vec4 over = fair_clouds(d);
			c = mix(c, over.rgb, over.a);
		}
		if (hour_lens.w > 0.0) {
			c = mix(c, grey_deck(d), hour_lens.w);
		}
		// by day the land glows where it is bright, but the sky only close round the sun, or the view into the light is white:
		// what is a little too bright is held just under where the engine's glow begins
		float bright = dot(c, LUMA);
		float held = mix(min(bright, 0.88 + 0.05 * smoothstep(0.88, 2.4, bright)) + max(0.0, bright - 2.4), bright, hour_sun.w);
		COLOR = written(c * held / max(bright, 1e-4));
	}
}
