shader_type spatial;

// The two stands share one surface. Alpha tenths distinguish iron, chased
// metal, wax/embers and fire. Only the last moves in the wind.
varying vec3 pigment;
varying vec3 warmth;

void vertex() {
	pigment = OUTPUT_IS_SRGB ? COLOR.rgb : pow(COLOR.rgb, vec3(2.2));
	float side = sign(VERTEX.x);
	float offset = abs(VERTEX.x) - 1.46;
	float gust = sin(4.7 * TIME + 1.6 * side);
	float pulse = sin(8.0 * TIME + 9.0 * VERTEX.x + 3.0 * VERTEX.z);
	vec3 lamp = vec3(offset, VERTEX.y - 1.47, VERTEX.z);
	warmth = vec3(1.0, 0.43, 0.095) * (0.018 + 0.003 * gust) / (0.052 + dot(lamp, lamp));
	if (COLOR.a > 0.25) {
		bool taper = abs(offset) > 0.24;
		float foot = taper ? (offset > 0.0 ? 1.383 : 1.324) : 1.325;
		float h = max(0.0, VERTEX.y - foot);
		VERTEX.x += h * (0.17 + 0.13 * gust + 0.06 * pulse);
		VERTEX.y += h * (0.11 * pulse + 0.04 * gust);
		float tip = smoothstep(0.0, taper ? 0.18 : 0.54, h);
		warmth = mix(vec3(2.8, 1.52, 0.41), vec3(1.04, 0.18, 0.025), tip);
	} else if (COLOR.a > 0.15) {
		warmth += pigment * 0.23;
	}
}

void fragment() {
	float copper = step(0.05, COLOR.a) * (1.0 - step(0.15, COLOR.a));
	ALBEDO = pigment;
	ROUGHNESS = 0.84 - 0.45 * copper;
	METALLIC = 0.28 * copper;
	EMISSION = pigment * 0.16 + warmth;
}
