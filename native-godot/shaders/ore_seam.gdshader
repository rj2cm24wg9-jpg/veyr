shader_type spatial;
// A rock of ore: grey scanned stone, and eight lumps in the ore's own colour that go one by one (web world/seam-rock.ts).

uniform sampler2D stone : source_color, repeat_enable, filter_linear_mipmap;
uniform vec3 ore : source_color = vec3(0.5);
uniform float lumps = 8.0;
uniform float high = 1.0;
uniform float worn = 0.0;
varying float lump;
varying vec3 rest;
varying vec3 way;

// `stone` is a boulder's coat laid flat, smeared between its faces: only the clean middle of one face is used, there and back.
const vec2 FROM = vec2(0.375, 0.15);
const vec2 TO = vec2(0.56, 0.355);

vec3 face(sampler2D coat, vec2 p) {
	return texture(coat, mix(FROM, TO, abs(fract(p * 0.5) * 2.0 - 1.0))).rgb;
}

void vertex() {
	lump = UV.x;
	rest = VERTEX;
	way = NORMAL;
	if (lump > lumps + 0.5) {
		VERTEX = vec3(0.0); // gone
	}
	VERTEX.y *= high;
	VERTEX.xz *= 1.0 - 0.12 * worn;
}

void fragment() {
	vec3 w = pow(abs(normalize(way)), vec3(4.0));
	w /= w.x + w.y + w.z;
	vec3 p = rest * 1.1;
	vec3 skin = face(stone, p.zy) * w.x + face(stone, p.xz + 0.37) * w.y + face(stone, p.xy + 0.71) * w.z;
	float is_ore = step(0.5, lump);
	vec3 shade = mix(vec3(1.0), COLOR.rgb * 2.2, 0.5);
	ALBEDO = mix(skin * shade, ore * (0.55 + 0.45 * shade), is_ore);
	METALLIC = 0.35 * is_ore;
	ROUGHNESS = mix(0.92, 0.42, is_ore);
	EMISSION = ore * 0.10 * is_ore;
}
