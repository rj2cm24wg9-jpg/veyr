shader_type spatial;
// The post of a stop on the rails and the lantern under its arm, which burns up when the tub makes for it and swings toward
// the way to go when it calls (web world/seam-halts.ts). UV.x is 1 for the lantern's glass.

uniform vec3 baked = vec3(0.2, 0.19, 0.26); // the mine's own light where it stands
uniform float lit = 0.0;
uniform float called = 0.0;
uniform float swing = 0.0; // 0 to 1, how far out it is just now
uniform vec3 way = vec3(0.0); // which way to go, in the board's own space
const vec3 HOOK = vec3(0.285, 2.96, 0.0); // what the lantern hangs from
varying float glass;

void vertex() {
	glass = step(0.5, UV.x);
	if (called > 0.0 && dot(way, way) > 0.5 && abs(VERTEX.x - HOOK.x) < 0.125 && VERTEX.y < HOOK.y + 0.02 && VERTEX.y > 2.0) {
		vec3 r = VERTEX - HOOK;
		float a = -0.12 * called + 0.95 * swing * called, along = dot(r, way);
		VERTEX += way * (along * cos(a) - r.y * sin(a) - along);
		VERTEX.y = HOOK.y + r.y * cos(a) + along * sin(a);
	}
}

void fragment() {
	NORMAL = normalize(cross(dFdx(VERTEX), dFdy(VERTEX)));
	ALBEDO = COLOR.rgb;
	ROUGHNESS = 0.85;
	float up = max(lit, called * (0.35 + 0.65 * swing));
	EMISSION = glass > 0.5 ? mix(vec3(0.03, 0.02, 0.01), vec3(3.2, 1.75, 0.6), up) : COLOR.rgb * (baked + vec3(0.55, 0.32, 0.12) * up);
}
