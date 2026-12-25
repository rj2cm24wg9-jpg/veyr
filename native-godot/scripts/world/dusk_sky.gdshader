shader_type sky;
// The Painted Dusk sky: a painted gradient, a sun that swells as it sets, a moon with its phase, stars and brushed cloud.
// scripts/world/daylight.gd moves every uniform; nothing here reads TIME, so the reflections are not redrawn each frame.

uniform vec3 zenith : source_color = vec3(0.3);
uniform vec3 horizon : source_color = vec3(0.8);
uniform vec3 ground : source_color = vec3(0.15);
uniform vec3 sun_color : source_color = vec3(1.0);
uniform vec3 cloud_lit : source_color = vec3(1.0);
uniform vec3 cloud_dark : source_color = vec3(0.4);
uniform vec3 sun_dir = vec3(0.0, 1.0, 0.0);
uniform vec3 moon_dir = vec3(0.0, 1.0, 0.0);
uniform float dusk = 0.0;
uniform float moon = 0.0;
uniform float moon_angle = 3.1416; // 0 new, pi full
uniform float stars = 0.0;
uniform float cover = 0.0;
uniform float drift = 0.0;
uniform float flash = 0.0;

float hash(vec2 p) {
	p = fract(p * vec2(123.34, 456.21));
	p += dot(p, p + 45.32);
	return fract(p.x * p.y);
}

float noise(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

float brush(vec2 p) {
	return noise(p) * 0.55 + noise(p * 2.1 + 7.0) * 0.28 + noise(p * 4.7 + 3.0) * 0.17;
}

void sky() {
	vec3 d = EYEDIR;
	float up = max(d.y, 0.0);
	vec3 c = mix(horizon, zenith, pow(up, 0.42));
	float to_sun = dot(d, sun_dir);
	// dusk gathers on the sun's side of the horizon, and leaves violet on the other
	c = mix(c, sun_color, dusk * 0.55 * pow(max(to_sun, 0.0), 3.0) * exp(-up * 5.0));
	if (!AT_CUBEMAP_PASS) {
		vec2 cell = d.xz / (abs(d.y) + 0.35) * 70.0;
		float star = hash(floor(cell));
		float dot_ = smoothstep(0.32, 0.0, length(fract(cell) - 0.5));
		c += vec3(0.85, 0.88, 1.0) * step(0.965, star) * dot_ * stars * smoothstep(0.02, 0.25, d.y) * (0.4 + 0.6 * hash(floor(cell) + 9.0));
		vec3 east = normalize(cross(vec3(0.0, 1.0, 0.0), moon_dir));
		vec3 north = cross(moon_dir, east);
		vec2 m = vec2(dot(d, east), dot(d, north)) / 0.045;
		float r = length(m);
		if (dot(d, moon_dir) > 0.0 && r < 5.0) {
			float face = smoothstep(1.0, 0.94, r);
			vec3 n = vec3(m, sqrt(max(0.0, 1.0 - min(r * r, 1.0))));
			float lit = smoothstep(-0.05, 0.12, dot(n, vec3(sin(moon_angle), 0.0, -cos(moon_angle))));
			float grey = 0.82 + 0.18 * noise(m * 3.0 + 4.0);
			c = mix(c, vec3(0.95, 0.9, 0.78) * grey * (0.05 + lit), face * moon);
			c += vec3(0.4, 0.45, 0.62) * exp(-r * 0.9) * moon * 0.25 * (1.0 - face);
		}
	}
	float size = mix(0.026, 0.06, dusk);
	float disc = smoothstep(cos(size), cos(size * 0.8), to_sun);
	c += sun_color * (disc * 2.2 + pow(max(to_sun, 0.0), 60.0) * 0.35) * (1.0 - cover) * smoothstep(-0.1, 0.02, sun_dir.y);
	if (d.y > 0.015) {
		vec2 at = d.xz / (d.y + 0.16) * 1.15 + vec2(drift, drift * 0.35);
		float b = AT_CUBEMAP_PASS ? 0.5 : brush(at);
		float thick = smoothstep(0.62 - cover * 0.62, 0.86 - cover * 0.42, b);
		vec3 paint = mix(cloud_dark, cloud_lit, clamp(0.35 + (b - 0.5) * 1.6 + 0.3 * to_sun, 0.0, 1.0));
		c = mix(c, paint, thick * mix(0.72, 0.96, cover) * smoothstep(0.015, 0.14, d.y));
	}
	c = mix(c, ground, smoothstep(0.0, -0.12, d.y));
	COLOR = c + vec3(0.75, 0.8, 1.0) * flash;
}
