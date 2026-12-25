// The ground: up to six scans compete for a dot and the tallest wins, so stones stand through the earth and leaves lie on
// the grass. A scan carries only light, dark and relief (its average is MID); the colour is painted, by kind of ground.
// Only the kinds that take part are read, so most of the picture costs two reads.

#include "look.gdshaderinc"

uniform sampler2DArray ground_color : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2DArray ground_relief : filter_linear_mipmap_anisotropic, repeat_enable;

const float MID = 0.36;
const int GRASS = 0;
const int LITTER = 1;
const int DIRT = 2;
const int MUD = 3;
const int COBBLE = 4;
const int ROCK = 5;
const int MOSS = 6;
const int CLIFF = 7;
// tiles a metre
const float TILE[8] = { 0.37, 0.69, 0.345, 0.526, 0.588, 0.303, 0.435, 0.16 };

struct Ground {
	vec3 color;
	vec2 lean; // of the surface, along world x and z
	float rough;
	float high;
};

// `kind` and `w`: which scans, and how much of each is wanted here. `paint`: the colour of each.
// `from`: where on the scan, in metres, and how that changes across the screen.
Ground lay(int kind[6], float w[6], vec3 paint[6], vec2 from, vec2 dx, vec2 dy, float far) {
	Ground g;
	g.color = vec3(0.0);
	g.lean = vec2(0.0);
	g.rough = 0.0;
	g.high = 0.0;
	// no visible repeat: patches a few metres wide each read the scan at a shift of their own
	float pick = soft(from * 0.19 + 3.0) * 7.0;
	float whole = floor(pick);
	vec2 shift = sin(vec2(3.1, 7.3) * whole);
	// a second, wider read takes over with distance
	float wide = smoothstep(14.0, 50.0, far);
	vec4 got[6];
	float best = 0.0;
	for (int i = 0; i < 6; i++) {
		got[i] = vec4(MID, MID, MID, 0.5);
		if (w[i] < 0.015) {
			w[i] = 0.0;
			continue;
		}
		float s = TILE[kind[i]];
		float layer = float(kind[i]);
		vec2 off = kind[i] == COBBLE ? vec2(0.0) : shift;
		vec4 c = vec4(0.0);
		if (wide < 0.99) {
			c = textureGrad(ground_color, vec3(from * s + off, layer), dx * s, dy * s);
		}
		if (wide > 0.01) {
			c = mix(c, textureGrad(ground_color, vec3(from.yx * s * 0.23 + 0.37, layer), dx.yx * s * 0.23, dy.yx * s * 0.23), wide);
		}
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
	float read = 1e-4;
	for (int i = 0; i < 6; i++) {
		float k = w[i] / max(sum, 1e-6);
		if (k <= 0.0) {
			continue;
		}
		g.color += paint[i] * got[i].rgb * (k / MID);
		g.high += got[i].a * k;
		if (k > 0.12 && far < 70.0) {
			float s = TILE[kind[i]];
			vec3 r = textureGrad(ground_relief, vec3(from * s + (kind[i] == COBBLE ? vec2(0.0) : shift), float(kind[i])), dx * s, dy * s).xyz;
			// the picture's top is north: up the picture is against z
			g.lean += (r.xy * 2.0 - 1.0) * vec2(1.0, -1.0) * k;
			g.rough += r.z * k;
			read += k;
		}
	}
	g.lean *= 1.3 / read * (1.0 - smoothstep(35.0, 70.0, far));
	g.rough = far < 70.0 ? g.rough / read : 0.92;
	return g;
}
