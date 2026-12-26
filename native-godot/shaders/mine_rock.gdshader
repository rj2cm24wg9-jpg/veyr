shader_type spatial;
// The rock and timber of the Lanternvein: the light of lamps and crystals is baked into it, as in the web game (world/cave.ts),
// so the whole mine is lit without a lamp having to be drawn. `shell` takes that light from the corners, else each copy brings
// its own. The colour is broken up by dry-brush strokes, along the beds of the rock or the length of a beam. No textures.

uniform bool shell = true;
uniform bool timber = false;
varying vec3 baked;
varying vec3 place;

float grain(vec3 p) {
	vec3 i = floor(p);
	vec3 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	vec4 n = vec4(0.0, 57.0, 113.0, 170.0) + dot(i, vec3(1.0, 57.0, 113.0));
	vec4 a = fract(sin(mod(n, 6283.0)) * 4375.85);
	vec4 b = fract(sin(mod(n + 1.0, 6283.0)) * 4375.85);
	vec4 x = mix(a, b, f.x);
	vec2 y = mix(x.xz, x.yw, f.y);
	return mix(y.x, y.y, f.z);
}

void vertex() {
	baked = shell ? CUSTOM0.rgb : INSTANCE_CUSTOM.rgb;
	place = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	if (timber) {
		vec3 long = vec3(length(MODEL_MATRIX[0].xyz), length(MODEL_MATRIX[1].xyz), length(MODEL_MATRIX[2].xyz));
		vec3 most = step(vec3(max(long.x, max(long.y, long.z)) - 0.001), long);
		place = VERTEX * long * mix(vec3(26.0), vec3(1.1), most) + dot(MODEL_MATRIX[3].xyz, vec3(3.1, 0.0, 1.7));
	}
}

void fragment() {
	float stroke = timber ? grain(place) * 0.7 + grain(place * 2.3) * 0.3
		: grain(place * vec3(1.3, 5.0, 1.3)) * 0.45 + grain(place * vec3(4.0, 9.0, 4.0)) * 0.35 + grain(place * vec3(15.0, 21.0, 15.0)) * 0.2;
	// shade leans violet, light leans warm
	vec3 bare = mix(COLOR.rgb, vec3(dot(COLOR.rgb, vec3(0.3, 0.5, 0.2))) * vec3(1.12, 1.0, 0.86), timber ? 0.45 : 0.1);
	vec3 paint = bare * mix(vec3(0.85, 0.8, 1.0), vec3(2.0, 1.84, 1.66), stroke);
	ALBEDO = paint;
	ROUGHNESS = 0.93;
	SPECULAR = 0.25;
	// a dozen lamps and crystals may meet on one stone: past a point more light no longer makes it brighter
	EMISSION = paint * baked * 1.5 / (1.0 + 0.22 * max(baked.r, max(baked.g, baked.b)));
}
