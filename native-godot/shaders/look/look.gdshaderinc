// Shared by the surfaces of the world (scripts/look/look.gd): painted colour, cheap noise, and relief without tangents.

// A colour as it was painted (sRGB, one byte a channel in the vertex) to the light it stands for.
vec3 paint_of(vec3 c) {
	return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c));
}

float dot_of(vec2 p) {
	vec3 q = fract(vec3(p.xyx) * 0.1031);
	q += dot(q, q.yzx + 33.33);
	return fract((q.x + q.y) * q.z);
}

// Soft noise from 0 to 1, one lump a unit.
float soft(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(dot_of(i), dot_of(i + vec2(1.0, 0.0)), f.x), mix(dot_of(i + vec2(0.0, 1.0)), dot_of(i + vec2(1.0, 1.0)), f.x), f.y);
}

// A normal leant by `lean` (x along u, y up the picture, which is against v), with no tangents in the mesh.
// `at` is the place seen from the camera; ux and uy are how uv changes across the screen.
vec3 leant(vec3 normal, vec3 at, vec2 ux, vec2 uy, vec2 lean) {
	vec3 px = dFdx(at);
	vec3 py = dFdy(at);
	vec3 a = cross(py, normal);
	vec3 b = cross(normal, px);
	vec3 t = a * ux.x + b * uy.x;
	vec3 s = a * ux.y + b * uy.y;
	float k = inversesqrt(max(max(dot(t, t), dot(s, s)), 1e-14)) * sign(dot(cross(px, py), normal));
	return normalize(normal + (t * lean.x - s * lean.y) * k);
}

// Which way the wind goes, and how hard it blows at a place just now (0 to 1): long gusts that cross the land.
const vec2 WIND = vec2(0.86, 0.51);
float gust(vec2 at, float time) {
	float far = dot(at, WIND) * 0.045 - time * 0.32;
	return 0.35 + 0.65 * smoothstep(0.2, 0.9, soft(vec2(far, dot(at, vec2(-WIND.y, WIND.x)) * 0.03)));
}
