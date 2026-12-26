// What the browser game does to every painted surface of its world (engine/kit.ts, painted): brush-wide mottling, so that no
// wall or field is one flat tone, cool light from the sky and warm from the ground, and heights drawn as relief. Its patches
// lie by its own noise on its own map, which is this one turned half round, so here they fall on the same spots.

vec3 to_web(vec3 at) {
	return vec3(-at.x, at.y, -at.z);
}

float p_hash(vec2 p) {
	p = mod(p, 289.0);
	return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

float p_noise(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(p_hash(i), p_hash(i + vec2(1.0, 0.0)), f.x), mix(p_hash(i + vec2(0.0, 1.0)), p_hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

// The flat of the triangle, turned to the eye.
vec3 face_of(vec3 at, vec3 eye) {
	vec3 n = normalize(cross(dFdx(at), dFdy(at)));
	return dot(n, eye - at) < 0.0 ? -n : n;
}

// Mottles a colour by `k` and gives back how rough it is with that.
float mottled(inout vec3 c, vec3 at, vec3 face, float k, float rough) {
	vec3 side = abs(face);
	vec2 p = side.y > 0.6 ? at.xz : (side.x > side.z ? at.zy : at.xy);
	float n = p_noise(p * 0.55);
	float m = n * 0.55 + p_noise(p * vec2(2.3, 0.9) + 17.0) * 0.3 + p_noise(p * 7.0 + 51.0) * 0.15;
	c *= 1.0 + (m - 0.5) * 0.3 * k;
	c += (n - 0.5) * vec3(0.018, 0.004, -0.022) * k;
	return clamp(rough + (m - 0.5) * 0.22, 0.04, 1.0);
}

// What such a surface gives back whatever the sun does.
vec3 unlit(vec3 c, vec3 face) {
	return max(c, vec3(0.0)) * mix(vec3(0.035, 0.024, 0.014), vec3(0.014, 0.024, 0.04), face.y * 0.5 + 0.5);
}

// How far a scan's relief leans across and up, from its red and green.
vec2 lean_of(vec2 relief) {
	vec2 l = relief * 2.0 - 1.0;
	return l / sqrt(max(1.0 - dot(l, l), 0.04));
}

// A normal bent by a height in metres, from the picture itself.
vec3 dented(vec3 normal, vec3 at, float height) {
	vec3 px = dFdx(at);
	vec3 py = dFdy(at);
	vec3 a = cross(py, normal);
	vec3 b = cross(normal, px);
	float det = dot(px, a);
	vec3 grad = sign(det) * (dFdx(height) * a + dFdy(height) * b);
	float steep = length(grad);
	return normalize(max(abs(det), 1e-9) * normal - clamp(steep > 0.0 ? abs(det) / steep : 1.0, 0.0, 1.0) * grad);
}
