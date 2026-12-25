shader_type sky;
// The Painted Dusk sky of the shipped game in one pass (web/src/game/engine/sky-dusk.ts): the day's two colours, the
// dusk and dawn gradient over them, thin cloud, the cloud deck, sun, moon and stars. The small copy that lights the
// land holds only the sky's and the ground's light. No TIME here: it would redraw that copy every frame.

uniform vec3 zenith; // linear
uniform vec3 horizon;
uniform vec3 haze;
uniform vec3 light_up;
uniform vec3 light_down;
uniform vec3 deck;
uniform vec3 deck_glow;
uniform float cloud = 0.0;
uniform float drift = 0.0;
uniform float exposure = 1.0;
uniform float dome = 0.0;
uniform float dusk = 0.0;
uniform float dawn = 0.0;
uniform float moon = 0.0;
uniform float stars = 0.0;
uniform float phase = 3.14159;
uniform vec4 disc; // radius, ember, seen, glow
uniform vec3 sun_dir = vec3(0.0, 0.3, 0.9);
uniform vec3 sun_at = vec3(0.0, 0.3, 0.9);

const vec3 MOON_DIR = vec3(0.20947, 0.30922, 0.92766);

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y);
}
float fbm(vec2 p) { return noise(p) * 0.55 + noise(p * 2.13 + 7.1) * 0.3 + noise(p * 4.37 + 3.7) * 0.15; }

vec3 lin(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c)); }

// so that these colours reach the screen as written, whatever the lens does
vec3 untone(vec3 d) {
	d = clamp(d, 0.0, 0.92);
	vec3 a = 1.0 - 0.983729 * d;
	vec3 b = 0.0245786 - 0.4329510 * d;
	vec3 c = -(0.000090537 + 0.238081 * d);
	return (-b + sqrt(b * b - 4.0 * a * c)) / (2.0 * a) * 0.5556 / max(exposure, 0.2);
}

void sky() {
	if (AT_CUBEMAP_PASS) {
		COLOR = mix(light_down, light_up, clamp(0.5 + 0.75 * EYEDIR.y, 0.0, 1.0));
	} else {
		vec3 dir = normalize(EYEDIR);
		float y = max(dir.y, 0.0);
		vec2 flat_dir = normalize(dir.xz + 1e-5);
		float to_sun = max(dot(flat_dir, normalize(sun_dir.xz + 1e-5)) * 0.5 + 0.5, 0.0);
		vec3 col = mix(horizon, zenith, smoothstep(0.0, 0.55, y));

		float gold = (1.0 - dawn) * (1.0 - smoothstep(0.6, 0.86, dome));
		float hold = gold * smoothstep(0.08, 0.4, dome);
		float alpha = max(dome, hold * mix(0.5, 0.95, to_sun));
		float wisp = 0.0;
		if (alpha > 0.002) {
			vec3 night = mix(mix(vec3(0.0467, 0.0612, 0.1683), vec3(0.0130, 0.0232, 0.0953), smoothstep(0.02, 0.24, y)), vec3(0.0040, 0.0070, 0.0343), smoothstep(0.2, 0.75, y));
			vec3 low = mix(mix(mix(lin(vec3(0.42, 0.353, 0.549)), lin(vec3(0.722, 0.58, 0.447)), gold), lin(vec3(0.541, 0.471, 0.659)), dawn),
				mix(mix(lin(vec3(0.941, 0.604, 0.333)), lin(vec3(1.0, 0.839, 0.157)), gold), lin(vec3(1.0, 0.725, 0.541)), dawn), pow(to_sun, 2.2));
			vec3 mid = mix(mix(lin(vec3(0.49, 0.337, 0.494)), lin(vec3(0.933, 0.761, 0.196)), gold), lin(vec3(0.769, 0.51, 0.604)), dawn);
			vec3 top = mix(mix(lin(vec3(0.184, 0.18, 0.384)), lin(vec3(0.675, 0.58, 0.314)), gold), lin(vec3(0.353, 0.416, 0.659)), dawn);
			vec3 evening = mix(mix(low, mid, smoothstep(0.03, 0.42, y)), top, smoothstep(0.45, 0.95, y));
			vec3 paint = mix(night, evening, max(dusk, hold));
			paint += dusk * vec3(0.55, 0.26, 0.07) * pow(max(dot(dir, sun_dir), 0.0), 12.0);
			vec2 plane = dir.xz / (y + 0.16);
			wisp = smoothstep(0.52, 0.82, fbm(plane * vec2(0.55, 1.5) + vec2(drift * 0.5, 0.0))) * smoothstep(0.03, 0.12, y) * (1.0 - smoothstep(0.3, 0.62, y)) * (1.0 - cloud);
			paint = mix(paint, mix(vec3(0.075, 0.09, 0.17), mix(vec3(0.24, 0.12, 0.2), vec3(0.85, 0.33, 0.13), to_sun * to_sun), dusk), wisp * 0.6);
			if (stars > 0.0) {
				float band = 1.0 - smoothstep(0.0, 0.32, abs(dot(dir, normalize(vec3(0.72, 0.38, -0.58)))));
				paint += stars * band * smoothstep(0.05, 0.3, y) * fbm(dir.xz * 7.0 + dir.y * 5.0) * vec3(0.045, 0.05, 0.085);
				vec2 grid = dir.xz / (1.0 + dir.y) * 90.0;
				vec2 cell = floor(grid);
				float h = hash(cell);
				vec2 at = vec2(hash(cell + 3.1), hash(cell + 7.7)) * 0.7 + 0.15;
				float size = 0.05 + 0.09 * fract(h * 917.0);
				paint += stars * step(0.93, h) * smoothstep(size, 0.0, length(fract(grid) - at)) * mix(vec3(0.8, 0.86, 1.0), vec3(1.0, 0.86, 0.66), fract(h * 531.0)) * smoothstep(0.04, 0.2, y);
			}
			if (moon > 0.0) {
				vec3 right = normalize(cross(MOON_DIR, vec3(0.0, 1.0, 0.0)));
				vec2 m = vec2(dot(dir, right), dot(dir, cross(right, MOON_DIR))) / 0.044;
				float r = length(m);
				float away = acos(clamp(dot(dir, MOON_DIR), -1.0, 1.0));
				float lit = (1.0 - cos(phase)) * 0.5;
				paint += moon * lit * (vec3(0.11, 0.14, 0.24) * exp(-away * 22.0) + vec3(0.03, 0.045, 0.1) * exp(-away * 5.0));
				if (r < 1.1 && away < 1.0) {
					vec3 ball = vec3(m, sqrt(max(1.0 - r * r, 0.0)));
					float day = smoothstep(-0.06, 0.12, dot(ball, vec3(sin(phase), 0.0, -cos(phase))));
					vec3 face = mix(vec3(0.86, 0.83, 0.72), vec3(0.5, 0.52, 0.56), smoothstep(0.42, 0.72, fbm(m * 2.1 + 4.0)) * 0.75) * (1.0 - 0.45 * smoothstep(0.55, 1.5, length(m - vec2(-0.55, 0.3))));
					paint = mix(paint, mix(paint + vec3(0.035, 0.04, 0.06), face, day), (1.0 - smoothstep(0.94, 1.04, r)) * moon * (1.0 - wisp * 0.5));
				}
			}
			col = mix(col, untone(paint), alpha);
		}
		// the sun, larger and deeper as it goes down, and the warm band at its height
		vec3 glow = mix(vec3(1.0, 0.82, 0.42), vec3(1.0, 0.45, 0.18), disc.y);
		float lift = dir.y - max(sun_at.y, 0.0);
		col = mix(col, untone(glow), disc.w * exp(-lift * lift * 90.0) * pow(to_sun, 10.0) * 0.45);
		vec3 across = normalize(cross(sun_at, vec3(0.0, 1.0, 0.0)));
		float sun_r = length(vec2(dot(dir, across), dot(dir, cross(across, sun_at)) * (1.0 + 0.2 * disc.y))) / max(disc.x, 0.001);
		float front = step(0.0, dot(dir, sun_at)) * smoothstep(-0.008, 0.008, dir.y) * disc.z;
		col = mix(col, untone(glow), front * exp(-max(sun_r - 1.0, 0.0) * 1.6) * 0.35);
		col = mix(col, untone(mix(vec3(1.0, 0.9, 0.5), vec3(1.0, 0.46, 0.16), disc.y)) * 1.25, front * (1.0 - smoothstep(0.9, 1.05, sun_r)));
		if (cloud > 0.01) {
			float n = fbm(dir.xz / (y + 0.22) * vec2(1.1, 1.8) + vec2(drift, 0.0));
			vec3 grey = deck * (0.62 + 0.76 * n) + deck_glow * (1.0 - smoothstep(0.04, 0.55, y)) * (0.15 + 0.85 * to_sun * to_sun) * smoothstep(0.3, 0.75, n);
			// thin at first, with sky between, then closed
			col = mix(col, grey, smoothstep(0.75 - cloud * 0.9, 1.15 - cloud, n + cloud * 0.35));
		}
		COLOR = mix(haze, col, smoothstep(-0.02, 0.13, dir.y));
	}
}
