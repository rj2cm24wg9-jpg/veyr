shader_type spatial;
// Ground that can be dug: the colour of a place says what it is made of (DigField.paint), its alpha how near it lies to the
// hill's first skin. A scan of rock or earth gives it a surface from whichever side it is looked at, so a tunnel's walls and
// roof read as rock. The skin itself is the grass and earth of the land round it, and it alone has weather.

#include "ground.gdshaderinc"
#include "hour.gdshaderinc"
#include "older.gdshaderinc"
#include "weathered.gdshaderinc"

varying vec3 place;
varying vec3 up;

void vertex() {
	place = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	up = mat3(MODEL_MATRIX) * NORMAL;
}

void fragment() {
	FOG = air(mat3(INV_VIEW_MATRIX) * VERTEX);
	vec3 n = normalize(up);
	vec3 c = paint_of(COLOR.rgb);
	vec3 w = pow(abs(n), vec3(6.0));
	w /= w.x + w.y + w.z;
	float patchy = soft(place.xz * 0.9) * 0.4 + soft(place.xz * 3.7 + place.y * 2.0) * 0.38 + soft(place.xz * 9.0 + place.y * 5.0) * 0.22;
	float broad = soft(place.xz * 0.6 + place.y * 0.4);
	// green is soil, brown is ore or earth, grey is stone
	float soil = smoothstep(-0.16, 0.0, (c.g - c.r) / max(c.g, 0.001));
	float skin = COLOR.a * soil;
	// grass holds where it can stand; bare earth shows on the steep of it and wherever the pick has been
	float turf = step(0.5, skin * smoothstep(0.42, 0.74, n.y + (patchy - 0.5) * 0.75));
	vec3 grass = mix(vec3(0.047, 0.069, 0.023), vec3(0.102, 0.144, 0.045), soft(place.xz * 0.21 + 60.0) * 0.6 + patchy * 0.4);
	float tone = dot(c, vec3(0.3, 0.6, 0.1)) / 0.128; // the soot of the depths stays in it
	c = mix(c, mix(vec3(0.117, 0.083, 0.048) * tone, grass, turf), soil);
	float earth = max(soil, smoothstep(0.12, 0.45, (c.r - c.b) / max(c.r, 0.001)));
	float layer = float(turf > 0.5 ? GRASS : (earth > 0.5 ? DIRT : ROCK));
	float s = 0.34;
	vec4 got = vec4(0.0);
	vec3 lean = vec3(0.0);
	float rough = 0.0;
	if (w.x > 0.05) {
		vec3 q = vec3(place.zy * s, layer);
		got += read(texture(ground_color, q)) * w.x;
		vec3 r = texture(ground_relief, q).xyz;
		lean += vec3(0.0, 1.0 - r.y * 2.0, r.x * 2.0 - 1.0) * w.x;
		rough += r.z * w.x;
	}
	if (w.y > 0.05) {
		vec3 q = vec3(place.xz * s, layer);
		got += read(texture(ground_color, q)) * w.y;
		vec3 r = texture(ground_relief, q).xyz;
		lean += vec3(r.x * 2.0 - 1.0, 0.0, 1.0 - r.y * 2.0) * w.y;
		rough += r.z * w.y;
	}
	if (w.z > 0.05) {
		vec3 q = vec3(place.xy * s, layer);
		got += read(texture(ground_color, q)) * w.z;
		vec3 r = texture(ground_relief, q).xyz;
		lean += vec3(r.x * 2.0 - 1.0, 1.0 - r.y * 2.0, 0.0) * w.z;
		rough += r.z * w.z;
	}
	c *= got.rgb / MID * (0.8 + 0.4 * broad);
	rough = clamp(rough, 0.4, 1.0);
	float open = COLOR.a;
	lean *= 1.0 - weathered(c, rough, 0.0, place, n, open, 0.4, 1.0);
	ALBEDO = c;
	AO = mix(0.55, 1.0, smoothstep(0.1, 0.6, got.a));
	AO_LIGHT_AFFECT = 0.25;
	ROUGHNESS = rough;
	SPECULAR = 0.25;
	EMISSION = struck(c, n, open);
	NORMAL = normalize((VIEW_MATRIX * vec4(n + lean * 1.3, 0.0)).xyz);
	FINISH(AO, mix(1.0, AO, 0.25), 0.0)
}

#define GLANCE 0.25
#include "plain_light.gdshaderinc"
