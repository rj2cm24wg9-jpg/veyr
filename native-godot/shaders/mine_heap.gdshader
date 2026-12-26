shader_type spatial;
// The stage where a full tub is turned over, and the heap beside it, as high as the work done (web world/seam-line.ts).

uniform vec3 baked = vec3(0.2, 0.19, 0.26); // the mine's own light where it stands
uniform float heap = 0.0; // tubs in it, up to four
uniform vec3 ores[4];
uniform vec3 spoil = vec3(0.52, 0.44, 0.41);
varying vec3 tint;

void vertex() {
	float part = round(UV.x);
	vec3 pivot = vec3(UV.y, UV2);
	tint = vec3(1.0);
	if (part > 9.5) {
		float tub = floor((part - 9.9) / 8.0), piece = part - 10.0 - tub * 8.0;
		tint = piece > 4.5 ? ores[int(tub + 0.5)] : spoil * (1.05 + 0.1 * piece);
		VERTEX = pivot + (VERTEX - pivot) * clamp((heap - tub) * 2.0 - piece * 0.14, 0.0, 1.0);
	}
}

void fragment() {
	NORMAL = normalize(cross(dFdx(VERTEX), dFdy(VERTEX)));
	ALBEDO = COLOR.rgb * tint;
	ROUGHNESS = 0.9;
	EMISSION = ALBEDO * baked;
}
