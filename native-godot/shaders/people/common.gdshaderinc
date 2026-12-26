// What the shaders for bodies, hair and armour have in common. No texture is read twice, nothing is read from the screen,
// and nothing here needs more than a plain graphics card gives: the first target is an Xbox Series S.

// four bytes a point, PersonFit.mark: shade of the hair on the skin, how much hair shows there, how much nearer than it
// lies it is drawn (steps of 0.2 mm), which of the wearer's colours it has
#define MARK CUSTOM1

// 1 for the moment after a blow went home
instance uniform float struck : hint_range(0.0, 1.0) = 0.0;

/** What someone who was just struck gives off, over their own colour. */
vec3 smart(vec3 colour) {
	return struck * (0.5 * colour + vec3(0.16, 0.05, 0.03));
}

// The depth of what is endlessly far: 0 as a rule, -1 in the Compatibility renderer, which a console without shader model 6 needs.
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
#define FARTHEST (-1.0)
#else
#define FARTHEST 0.0
#endif

/** Colours are mixed and dyed as light. The Compatibility renderer hands pictures over, and takes ALBEDO and EMISSION back, as
 *  the screen shows them instead: `as_light` what is read there, `as_shown` what is given back. Elsewhere both do nothing. */
vec3 as_light(vec3 c) {
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	return pow(max(c, vec3(0.0)), vec3(2.2));
#else
	return c;
#endif
}

vec3 as_shown(vec3 c) {
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	return pow(max(c, vec3(0.0)), vec3(1.0 / 2.2));
#else
	return c;
#endif
}

/** What lies over something else is drawn as if it were that much nearer, so the small slips between two layers that bend do
 *  not show: no thread of shirt in a joint of plate, no plate through a skirt. This is what the depth row of the projection
 *  is multiplied by; POSITION is left alone, for a shader that writes it anywhere casts no shadow. */
float nearer(float far, float steps) {
	return 1.0 + 0.0002 * steps / max(far, 0.3);
}

/** The normal of a picture laid over the surface, without stored tangents: they are read off how place and picture change. */
vec3 bumped(vec3 normal, vec3 place, vec2 uv, vec2 picture) {
	vec2 m = picture * 2.0 - 1.0;
	vec3 q0 = dFdx(place), q1 = dFdy(place);
	vec2 s0 = dFdx(uv), s1 = dFdy(uv);
	vec3 a = cross(q1, normal), b = cross(normal, q0);
	float way = sign(dot(cross(q0, q1), normal));
	vec3 t = a * s0.x + b * s1.x, u = a * s0.y + b * s1.y;
	float most = max(dot(t, t), dot(u, u));
	float k = most == 0.0 ? 0.0 : inversesqrt(most) * way;
	return normalize(t * (m.x * k) - u * (m.y * k) + normal * sqrt(max(1.0 - dot(m, m), 0.0)));
}

/** The bright spot a light makes on something smooth or rough (GGX), before the light's own strength. */
vec3 shine(vec3 normal, vec3 light, vec3 view, float rough, vec3 facing) {
	vec3 h = normalize(light + view);
	float nl = max(dot(normal, light), 0.0), nv = max(dot(normal, view), 1e-4), nh = max(dot(normal, h), 0.0), lh = max(dot(light, h), 0.0);
	float a = max(rough * rough, 0.002), a2 = a * a, d = nh * nh * (a2 - 1.0) + 1.0;
	float spread = a2 / (PI * d * d), hidden = 0.5 / max(mix(2.0 * nl * nv, nl + nv, a), 1e-5), edge = 1.0 - lh;
	float edge2 = edge * edge;
	return nl * spread * hidden * (facing + (1.0 - facing) * edge2 * edge2 * edge);
}
