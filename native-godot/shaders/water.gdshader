shader_type spatial;
// Hearthfen's creek and river, after the live game's own water (web/src/game/engine/river.ts): the bed shows in the
// shallows, the deep is bottle green, ripples ride the stream, the woods and the dusk lie on it, and it breaks white where
// the bed falls away. The mesh (tools/models/over_land.mjs) brings, in its colour, how deep it is here (4 m is 1), how
// white, how fast (2 m/s is 1) and how much of it is left; in UV how far across and along; in UV2 which way it runs.
render_mode depth_draw_never, specular_disabled;

uniform sampler2D ripples : hint_normal, filter_linear_mipmap, repeat_enable;
uniform vec3 overhead : source_color = vec3(0.18, 0.18, 0.38);
uniform vec3 horizon : source_color = vec3(0.94, 0.6, 0.33);
uniform vec3 sunlight : source_color = vec3(1.0, 0.69, 0.4);
uniform vec3 to_sun = vec3(0.4, 0.34, 0.3);

varying vec3 at;

void vertex() {
	at = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

vec2 bump(vec2 p) {
	return texture(ripples, p).xy * 2.0 - 1.0;
}

void fragment() {
	float bed = COLOR.r * 4.0;
	float white = COLOR.g;
	float t = TIME * COLOR.b * 2.0;
	vec3 view = CAMERA_POSITION_WORLD - at;
	float away = length(view);
	view /= away;
	float calm = 1.0 / (1.0 + away * 0.045);
	// stones and roots push the shallows about, so the bank is no ruled line
	vec2 nook = bump(at.xz * 0.115);
	bed += nook.x * 0.22 * smoothstep(0.8, 0.1, bed);
	// long ripples slowly, short ones faster, and a cross-chop
	vec2 a = bump(vec2(UV.x * 0.13, UV.y * 0.085 - t * 0.075));
	vec2 b = bump(vec2(UV.x * 0.31 + 0.37, UV.y * 0.21 - t * 0.26));
	vec2 c = bump(vec2(UV.x * 0.83 + UV.y * 0.21, UV.y * 0.67 - t * 0.95 + 0.11));
	vec2 rip = a * 0.3 + b * 0.34 + c * (0.3 + 0.5 * white) * calm;
	vec2 along = normalize(UV2);
	vec2 tilt = (vec2(-along.y, along.x) * rip.x + along * rip.y) * mix(0.2, 0.42, white) * (0.45 + 0.55 * calm);
	vec3 face = normalize(vec3(tilt.x, 1.0, tilt.y));

	float deep = 1.0 - exp(-max(bed, 0.0));
	vec3 own = mix(vec3(0.07, 0.07, 0.036), vec3(0.014, 0.043, 0.036), smoothstep(0.05, 0.7, deep));
	vec3 left = exp(-vec3(1.25, 0.72, 1.05) * max(bed, 0.0) * 2.2);
	vec3 body = vec3(0.2, 0.165, 0.09) * left + own * (1.0 - left);

	// what lies on it: the sky, and low down the dark of the woods, uneven along the top
	float mirror = 0.028 + 0.9 * pow(1.0 - clamp(dot(face, view), 0.0, 1.0), 4.2);
	vec3 r = reflect(-view, face);
	r.y = abs(r.y);
	vec3 sun = normalize(to_sun);
	float toward = max(dot(normalize(r.xz + 0.0001), normalize(sun.xz)), 0.0);
	vec3 band = mix(horizon * 0.55, sunlight * 0.85, toward * 0.5);
	vec3 seen = mix(band, overhead * 1.12, smoothstep(0.04, 0.55, r.y));
	float az = atan(r.x, r.z);
	float trees = 0.2 + 0.1 * sin(az * 9.0 + at.z * 0.05) + 0.055 * sin(az * 23.0 + at.x * 0.21) + 0.03 * sin(az * 61.0);
	seen = mix(horizon * vec3(0.1, 0.09, 0.13) + vec3(0.02, 0.012, 0.034), seen, smoothstep(trees - 0.07, trees + 0.09, r.y));
	float near_sun = max(dot(r, sun), 0.0);
	vec3 glint = sunlight * (pow(near_sun, 480.0) * 2.6 + pow(near_sun, 48.0) * 0.16);
	glint += vec3(1.0, 0.58, 0.24) * smoothstep(0.35, 0.8, abs(b.x * 0.7 + c.x * 0.6)) * (0.25 + 0.75 * toward) * mirror * 0.4;
	float margin = smoothstep(0.3, 0.04, bed); // the last hand's breadth is dark and wet

	float grain = 0.5 + 0.5 * (b.x * 0.75 + c.y * 0.65 + a.x * 0.35);
	float lace = smoothstep(0.2 + 0.16 * nook.y, 0.03, bed + a.y * 0.04) * (0.22 + 0.78 * smoothstep(0.08, 0.5, white));
	float foam = clamp(lace * smoothstep(0.5, 0.72, grain) * 0.62 + white * smoothstep(0.4, 0.72, grain) * 0.85, 0.0, 0.92);

	mirror *= 1.0 - 0.8 * margin;
	ALBEDO = mix(body * (1.0 - 0.45 * margin) * (1.0 - mirror), vec3(0.75, 0.68, 0.66), foam);
	EMISSION = (seen * mirror + glint * (1.0 - margin)) * (1.0 - foam);
	ROUGHNESS = 1.0;
	float solid = mix(mix(0.3, 0.9, deep), 1.0, clamp(mirror * 1.2 + dot(glint, vec3(0.3)), 0.0, 1.0));
	ALPHA = max(solid, foam) * smoothstep(0.0, 0.2, bed) * smoothstep(0.0, 0.6, COLOR.a);
}
