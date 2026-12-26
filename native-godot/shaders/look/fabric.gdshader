shader_type spatial;
// Everything built: stone, lime plaster, thatch, shakes, boards, hewn timber, cloth, iron, window glass and embers, in one
// material, so a square of the village is one draw. UV is in tiles of the scan; UV2.x is the layer (tools/look/village.ts),
// UV2.y its brightness, or for glass how late its lamp is lit. Layer 15 is painted boards and papers: their words are on one sheet.

#include "look.gdshaderinc"

uniform sampler2DArray fabric_color : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2DArray fabric_relief : filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D signs : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
uniform float lamps : hint_range(0.0, 1.0) = 1.0;

varying flat float layer;
varying flat float tone;
varying vec3 paint;
varying vec3 place;
varying vec3 way;

void vertex() {
	layer = UV2.x;
	tone = UV2.y;
	paint = paint_of(COLOR.rgb);
	place = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	way = mat3(MODEL_MATRIX) * NORMAL;
}

void fragment() {
	int kind = int(layer + 0.5);
	vec3 side = abs(way);
	float wall = 1.0 - smoothstep(0.3, 0.65, side.y);
	vec2 at = side.y > 0.65 ? place.xz : (side.x > side.z ? place.zy : place.xy);
	vec2 turned = mat2(vec2(0.8, 0.6), vec2(-0.6, 0.8)) * at;
	float big = soft(at * 0.37 + 7.0);
	float mid = soft(turned * 1.7 + 31.0);
	float fine = soft(turned * 8.3 + 3.0) * 0.6 + soft(at * 23.0 + turned * 9.0) * 0.4;
	SPECULAR = 0.3;
	if (kind == 15) {
		ALBEDO = texture(signs, UV).rgb * paint * (0.86 + 0.28 * mid);
		ROUGHNESS = 0.92;
	} else if (kind >= 12) {
		if (kind == 12) {
			// leaded panes with a candle somewhere behind them
			vec2 p = UV;
			vec2 d = abs(fract(vec2(p.x + p.y, p.x - p.y) * 2.6) - 0.5);
			vec2 w = fwidth(vec2(p.x + p.y, p.x - p.y) * 2.6);
			float lead = max(smoothstep(0.44 - w.x, 0.46 + w.x, d.x), smoothstep(0.44 - w.y, 0.46 + w.y, d.y));
			float own = dot_of(vec2(tone * 37.0, 3.0));
			float flame = 0.86 + 0.14 * sin(TIME * (5.0 + own * 3.0) + own * 20.0) * sin(TIME * 2.3 + own * 9.0);
			float near = 1.0 - smoothstep(0.1, 0.85, distance(p, vec2(0.35 + 0.3 * own, 0.75)));
			vec3 glow = mix(vec3(0.85, 0.26, 0.05), vec3(1.0, 0.62, 0.24), near) * (0.55 + 1.6 * near) * flame;
			ALBEDO = mix(vec3(0.05, 0.05, 0.07), vec3(0.03), lead);
			EMISSION = glow * (1.0 - lead * 0.94) * lamps * 1.7;
			ROUGHNESS = mix(0.18, 0.7, lead);
			SPECULAR = 0.5;
		} else if (kind == 13) {
			// a lantern: horn panes in an iron frame
			vec2 p = abs(UV - 0.5);
			float bar = smoothstep(0.38, 0.42, max(p.x, p.y));
			float flame = 0.9 + 0.1 * sin(TIME * 7.1 + place.x * 3.0) * sin(TIME * 3.7 + place.z);
			float near = 1.0 - smoothstep(0.0, 0.62, distance(UV, vec2(0.5, 0.56)));
			ALBEDO = vec3(0.03);
			EMISSION = mix(vec3(1.0, 0.42, 0.1), vec3(1.0, 0.74, 0.36), near) * (0.8 + 3.2 * near) * flame * (1.0 - bar * 0.97) * lamps;
			ROUGHNESS = 0.6;
		} else {
			// embers
			float heat = soft(place.xz * 7.0 + vec2(0.0, TIME * 0.12)) * 0.6 + soft(place.xz * 19.0 - TIME * 0.2) * 0.4;
			ALBEDO = vec3(0.03, 0.025, 0.025);
			EMISSION = mix(vec3(0.35, 0.03, 0.0), vec3(1.0, 0.42, 0.08), smoothstep(0.35, 0.75, heat)) * (0.4 + 4.5 * smoothstep(0.3, 0.8, heat));
			ROUGHNESS = 1.0;
		}
	} else {
		vec3 uv = vec3(UV, layer);
		vec4 scan = texture(fabric_color, uv);
		vec3 relief = texture(fabric_relief, uv).xyz;
		vec2 lean = relief.xy * 2.0 - 1.0;
		vec3 c = scan.rgb * paint;
		float rough = relief.z;
		float metal = 0.0;
		// rain runs down in streaks, damp climbs from the ground
		float run = wall * smoothstep(0.26, 0.62, soft(vec2(at.x * 5.5, at.y * 0.45)) * (0.45 + 0.9 * soft(vec2(at.x * 1.3 + 40.0, at.y * 0.2))));
		float foot = wall * smoothstep(1.5, 0.05, place.y + (mid - 0.5) * 1.2 + (big - 0.5) * 0.9);
		float lum = dot(c, vec3(0.3, 0.55, 0.15));
		if (kind == 6) {
			// lime plaster: stained, and fallen away from the rubble here and there
			c *= mix(vec3(1.0), vec3(1.0, 0.9, 0.74), smoothstep(0.45, 0.85, big) * 0.7);
			c *= mix(vec3(1.0), vec3(0.6, 0.54, 0.43), foot * 0.8);
			c *= mix(vec3(1.0), vec3(0.72, 0.68, 0.6), run * 0.75);
			float k = big * 0.42 + mid * 0.38 + fine * 0.2 + foot * 0.13;
			float hole = wall * smoothstep(0.665, 0.685, k);
			if (hole > 0.0) {
				vec3 under = vec3(UV * 1.0833, 0.0);
				vec3 behind = texture(fabric_color, under).rgb * vec3(0.6, 0.52, 0.42);
				c = mix(c, behind * (1.0 - 0.6 * smoothstep(0.75, 0.68, k)), hole);
				lean = mix(lean, texture(fabric_relief, under).xy * 2.0 - 1.0, hole);
			}
			c *= 1.0 + 0.12 * smoothstep(0.6, 0.665, k) * (1.0 - hole);
		} else if (kind == 0 || kind == 1 || kind == 7) {
			c *= tone;
			c *= mix(vec3(1.08, 1.0, 0.88), vec3(0.8, 0.86, 0.94), smoothstep(0.2, 0.8, big));
			c *= mix(vec3(1.0), vec3(0.52, 0.5, 0.45), foot * 0.75);
			c *= mix(vec3(1.0), vec3(0.5, 0.48, 0.47), run * 0.5);
			float moss = smoothstep(0.62, 0.84, mid * 0.46 + fine * 0.26 + big * 0.2 + foot * 0.26 + (1.0 - wall) * 0.1 + (0.5 - scan.a) * 0.3);
			c = mix(c, vec3(0.075, 0.09, 0.033) * (0.45 + fine), moss * 0.8);
			rough = mix(rough, 0.97, moss);
		} else if (kind == 2 || kind == 3) {
			// old straw and old oak both go silver, unevenly, and moss takes what stays wet
			c = mix(c, vec3(lum) * vec3(1.06, 1.0, 0.92), 0.2 + 0.4 * mid);
			c *= 0.7 + 0.62 * big;
			float moss = smoothstep(0.56, 0.76, big * 0.45 + mid * 0.35 + fine * 0.2);
			c = mix(c, vec3(0.1, 0.125, 0.03) * (0.5 + fine), moss * 0.7);
			lean *= 1.25;
		} else if (kind == 4 || kind == 5 || kind == 11) {
			c *= tone;
			c = mix(c, vec3(lum * tone) * vec3(1.12, 1.0, 0.86), 0.15 + 0.4 * big);
			c *= mix(vec3(1.0), vec3(0.55, 0.5, 0.44), wall * smoothstep(0.5, 0.0, place.y + (mid - 0.5) * 0.5) * 0.7);
			c *= mix(1.0, 0.74, run * 0.6);
		} else if (kind == 9) {
			// black iron rusts, copper and brass go green in the hollows
			float hi = max(c.r, max(c.g, c.b));
			float iron = 1.0 - smoothstep(0.3, 0.5, (hi - min(c.r, min(c.g, c.b))) / max(hi, 1e-4));
			float bite = smoothstep(0.52, 0.74, soft(at * 13.0) * 0.55 + soft(at * 41.0 + 9.0) * 0.45);
			c = mix(c, mix(vec3(0.13, 0.24, 0.17), vec3(0.16, 0.065, 0.025), iron), bite * mix(0.45, 0.6, iron));
			rough = mix(mix(0.36, 0.6, iron), mix(0.7, 0.92, iron), bite);
			metal = (1.0 - 0.8 * bite) * mix(0.85, 0.45, iron);
			SPECULAR = 0.5;
		} else {
			// cloth, bone, painted wood: a little uneven to the touch, worse for dirt
			c *= 0.8 + 0.36 * mid;
			c = mix(c, vec3(lum) * vec3(1.1, 1.0, 0.85), 0.25 * big);
		}
		float far = length(VERTEX);
		NORMAL = leant(NORMAL, VERTEX, dFdx(UV), dFdy(UV), lean * mix(1.0, 0.35, smoothstep(14.0, 60.0, far)));
		// the joints of a wall are in their own shade
		AO = mix(1.0, 0.45 + 0.55 * smoothstep(0.05, 0.55, scan.a), 0.75);
		AO_LIGHT_AFFECT = 0.35;
		ALBEDO = c;
		ROUGHNESS = rough;
		METALLIC = metal;
	}
}
