shader_type spatial;
// Ground that can be dug: the colour of a place says what it is made of (DigField.paint); a scan of rock or earth gives it
// a surface from whichever side it is looked at, so a tunnel's walls and roof read as rock.

#include "ground.gdshaderinc"
#include "hour.gdshaderinc"
#include "older.gdshaderinc"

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
	float far = length(VERTEX);
	vec3 w = pow(abs(n), vec3(6.0));
	w /= w.x + w.y + w.z;
	// brown is earth, grey is stone
	float earth = smoothstep(0.12, 0.45, (c.r - c.b) / max(c.r, 0.001));
	float layer = earth > 0.5 ? float(DIRT) : float(ROCK);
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
	float broad = soft(place.xz * 0.6 + place.y * 0.4);
	ALBEDO = c * got.rgb / MID * (0.8 + 0.4 * broad);
	AO = mix(0.55, 1.0, smoothstep(0.1, 0.6, got.a));
	AO_LIGHT_AFFECT = 0.25;
	ROUGHNESS = clamp(rough, 0.4, 1.0);
	SPECULAR = 0.25;
	NORMAL = normalize((VIEW_MATRIX * vec4(n + lean * 1.3, 0.0)).xyz);
	FINISH(AO, mix(1.0, AO, 0.25), 0.0)
}

#define GLANCE 0.25
#include "plain_light.gdshaderinc"
