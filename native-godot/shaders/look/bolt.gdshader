shader_type spatial;
render_mode unshaded, blend_add, cull_disabled, depth_draw_never, shadows_disabled, fog_disabled, skip_vertex_transform;

#include "older.gdshaderinc"
// Forked lightning (web/src/game/look/lightning.ts): a ribbon for each step of the bolt, turned to the eye, and the glow it
// lights in the cloud above. CUSTOM0: where the step leads; UV: across it and half its width; UV2.x: 0 the trunk to 1 the
// end of a twig, 2 the glow.

global uniform vec4 sky_bolt;

varying vec3 part;

void vertex() {
	vec3 a = (VIEW_MATRIX * vec4(VERTEX, 1.0)).xyz;
	if (UV2.x > 1.5) {
		a.xy += CUSTOM0.xy;
		part = vec3(CUSTOM0.xy / UV.y, 2.0);
	} else {
		vec3 b = (VIEW_MATRIX * vec4(CUSTOM0.xyz, 1.0)).xyz;
		vec2 along = b.xy - a.xy;
		// never thinner than can be seen
		a.xy += normalize(vec2(-along.y, along.x) + 0.00001) * UV.x * max(UV.y, -a.z * 0.0035);
		part = vec3(UV.x, 0.0, UV2.x);
	}
	VERTEX = a;
}

void fragment() {
	float lit = sky_bolt.w / 1.6;
	if (part.z > 1.5) {
		ALBEDO = vec3(0.32, 0.38, 0.66) * pow(max(0.0, 1.0 - length(part.xy * vec2(0.75, 1.5))), 2.2) * lit * 1.5;
	} else {
		float x = abs(part.x);
		ALBEDO = (vec3(1.0, 0.98, 1.05) * smoothstep(0.34, 0.08, x) * 7.0 + vec3(0.42, 0.5, 1.0) * pow(max(0.0, 1.0 - x), 2.5) * 1.4) * lit * (1.0 - 0.75 * part.z);
	}
	ALBEDO = written(ALBEDO); // the Compatibility renderer wants the colour of the screen (older.gdshaderinc)
}
