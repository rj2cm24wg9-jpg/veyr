// The light on a matt surface without a light() of its own, for the Compatibility renderer (older.gdshaderinc). By the
// engine's rules (Burley, GGX), so it is what the other renderers do by themselves.

#ifdef OLDER
void light() {
	vec3 h = normalize(VIEW + LIGHT);
	float nl = max(dot(NORMAL, LIGHT), 0.0);
	float nv = max(dot(NORMAL, VIEW), 1e-4);
	float lh = max(dot(LIGHT, h), 0.0);
	float nh = max(dot(NORMAL, h), 0.0);
	float grazing = 2.0 * lh * lh * ROUGHNESS - 0.5;
	float matt = (1.0 + grazing * pow(1.0 - nv, 5.0)) * (1.0 + grazing * pow(1.0 - nl, 5.0)) * nl / PI;
	float a = max(ROUGHNESS * ROUGHNESS, 0.002);
	float a2 = a * a;
	float d = nh * nh * (a2 - 1.0) + 1.0;
	vec3 mirror = mix(vec3(0.16 * GLANCE * GLANCE), ALBEDO, METALLIC);
	vec3 glance = nl * a2 / (PI * d * d) * 0.5 / max(mix(2.0 * nl * nv, nl + nv, a), 1e-5) * (mirror + (1.0 - mirror) * pow(1.0 - lh, 5.0) * clamp(50.0 * mirror.g, METALLIC, 1.0)) * SPECULAR_AMOUNT;
	if (LIGHT_IS_DIRECTIONAL) {
		vec3 falls = SUNLIGHT * ATTENUATION;
		SUN(falls * matt, falls * glance)
	} else {
		DIFFUSE_LIGHT += LIGHT_COLOR * ATTENUATION * matt;
		SPECULAR_LIGHT += LIGHT_COLOR * ATTENUATION * glance;
	}
}
#endif
