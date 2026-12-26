shader_type spatial;
render_mode cull_disabled, world_vertex_coords;
// Whatever grows or lies in the woods: trees, bushes, logs, stumps, boulders. One draw holds bark, rock and leaves.
// UV2.x says which skin a corner has: 0 leaf, 1 oak, 2 pine, 3 birch, 4 rock, 5 plain wood, 6 a small painted thing, 7 fern.
// UV2.y above 0 is how readily moss takes there; below 0 the wood gives in a gust.
// INSTANCE_CUSTOM is the thing's own colour: rgb for its leaves, a for its wood and stone. Whatever wears this has to bring one.

#include "look.gdshaderinc"
#include "hour.gdshaderinc"
#include "weathered.gdshaderinc"
#include "wind.gdshaderinc"
#include "older.gdshaderinc"

uniform sampler2D leaves : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
uniform sampler2D fern : source_color, filter_linear_mipmap, repeat_disable;
uniform sampler2DArray wood_color : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2DArray wood_relief : filter_linear_mipmap, repeat_enable;
// how near the eye leaves give way, so that a crown never hides the hero
uniform float clear_near = 1.6;

varying flat float skin;
varying vec3 paint;
varying vec3 place;
varying float mossy;

void vertex() {
	vec3 root = MODEL_MATRIX[3].xyz;
	skin = UV2.x;
	mossy = max(UV2.y, 0.0);
	paint = paint_of(COLOR.rgb);
	if (skin > 6.5) {
		// fronds are painted brighter than white, which a byte cannot hold; blue never is, and tells the young from the old
		paint = paint.b * (paint.r > paint.b * 1.18 ? vec3(1.83, 1.63, 1.0) : vec3(1.14, 1.22, 1.0));
	}
	paint *= skin < 0.5 ? INSTANCE_CUSTOM.rgb : vec3(INSTANCE_CUSTOM.a);
	float high = max(VERTEX.y - root.y, 0.0);
	// the browser game's own gusts (engine/kit.ts, windyBaked): a front leans the whole tree, its boughs of leaves toss, each
	// card shivers, and leaves turned over show their pale undersides, a band of light that crosses the wood
	vec3 at = VERTEX;
	float wind = 0.75 + 1.5 * sky_fall.w;
	float some = min(wind, 1.6);
	float front = v_front(at.xz, TIME);
	float sway = max(0.0, high - 4.0) / 12.0;
	if (UV2.x < 0.5) {
		sway = max(sway, clamp((high - 0.2) / 5.0, 0.0, 0.2)); // a bush gives from near the ground
	}
	float leafy = UV2.x < 0.5 ? min(1.0, sway * 5.0) : 0.0;
	float limb = UV2.x < 6.5 ? max(0.0, -UV2.y) : 0.0;
	if (UV2.x < 3.5 || UV2.x > 6.5) {
		float push = 0.35 * sway * v_lean(at.xz, TIME, front, wind);
		push += limb * some * front * (0.42 + 0.14 * sin(TIME * 1.7 - dot(root.xz, vec2(0.7, 1.1))));
		if (leafy > 0.0) {
			float bough = dot(floor(at / 2.5), vec3(1.7, 2.9, 2.3));
			float toss = leafy * some * front;
			push += toss * (0.42 + 0.2 * sin(TIME * 3.1 + bough));
			VERTEX.y += toss * 0.24 * sin(TIME * 2.6 + bough * 1.3);
			VERTEX += leafy * wind * (0.3 + 1.6 * front) * 0.055 * vec3(sin(TIME * 5.3 + dot(at, vec3(2.7, 1.9, 3.3))), sin(TIME * 6.1 + dot(at, vec3(1.7, 3.1, 2.3))), sin(TIME * 4.7 + dot(at, vec3(3.1, 2.3, 1.3))));
			paint *= mix(vec3(1.0), 0.94 + vec3(0.95, 0.9, 0.72) * front * min(wind, 1.2), leafy);
			VERTEX += v_brush(at, at.y - brush_hero.z, TIME);
		}
		VERTEX.xz += V_WIND * push;
	}
	place = VERTEX;
}

void fragment() {
	FOG = air(mat3(INV_VIEW_MATRIX) * VERTEX);
	float far = length(VERTEX);
	SPECULAR = 0.25;
	if (skin > 6.5) {
		vec4 frond = read(texture(fern, UV));
		ALPHA = frond.a;
		ALPHA_SCISSOR_THRESHOLD = 0.42;
		ALBEDO = frond.rgb * paint;
		if (!FRONT_FACING) {
			NORMAL = -NORMAL;
		}
		ROUGHNESS = 0.9;
	} else if (skin < 0.5) {
		vec4 leaf = read(texture(leaves, UV));
		// a card seen along its edge is a line, not a leaf
		float face = abs(dot(normalize(cross(dFdx(VERTEX), dFdy(VERTEX))), VERTEX / far));
		float a = leaf.a * mix(smoothstep(0.04, 0.3, face), 1.0, smoothstep(45.0, 90.0, far));
		float off = far / clear_near;
		if (off < 1.4) {
			a *= smoothstep(0.92, 1.08, off + (soft(place.xz * 8.0 + place.y * vec2(5.3, 7.1)) - 0.5) * 0.6);
		}
		ALPHA = a;
		ALPHA_SCISSOR_THRESHOLD = 0.42;
		ALBEDO = leaf.rgb * paint;
		// a crown is lit as one mass, whichever way a card faces
		if (!FRONT_FACING) {
			NORMAL = -NORMAL;
		}
		ROUGHNESS = 0.94;
	} else {
		ALPHA = 1.0;
		ALPHA_SCISSOR_THRESHOLD = 0.42;
		vec3 up = (INV_VIEW_MATRIX * vec4(NORMAL, 0.0)).xyz;
		float n1 = soft(place.xz * 1.7 + place.y * 1.1);
		float n2 = soft(place.zx * 6.3 + place.y * 5.1 + 9.0);
		vec4 bark = vec4(vec3(0.36), 0.5);
		vec3 relief = vec3(0.5, 0.5, 0.9);
		float moss = mossy;
		if (skin > 4.5) {
			bark.rgb *= 0.8 + 0.4 * n2;
		} else if (skin > 3.5) {
			vec3 w = pow(abs(up), vec3(5.0));
			w /= w.x + w.y + w.z;
			vec3 p = place * 0.42;
			bark = read(texture(wood_color, vec3(p.zy, 3.0))) * w.x + read(texture(wood_color, vec3(p.xz, 3.0))) * w.y + read(texture(wood_color, vec3(p.xy, 3.0))) * w.z;
			vec3 rx = texture(wood_relief, vec3(p.zy, 3.0)).xyz;
			vec3 ry = texture(wood_relief, vec3(p.xz, 3.0)).xyz;
			vec3 rz = texture(wood_relief, vec3(p.xy, 3.0)).xyz;
			vec2 tx = rx.xy * 2.0 - 1.0;
			vec2 ty = ry.xy * 2.0 - 1.0;
			vec2 tz = rz.xy * 2.0 - 1.0;
			vec3 lean = vec3(0.0, -tx.y, tx.x) * w.x + vec3(ty.x, 0.0, -ty.y) * w.y + vec3(tz.x, -tz.y, 0.0) * w.z;
			NORMAL = normalize(NORMAL + (VIEW_MATRIX * vec4(lean * 1.2, 0.0)).xyz);
			relief.z = dot(vec3(rx.z, ry.z, rz.z), w);
			moss *= smoothstep(0.25, 0.8, up.y + (n1 - 0.5) * 0.7);
		} else {
			vec3 at = vec3(UV, skin - 1.0);
			bark = read(texture(wood_color, at));
			relief = texture(wood_relief, at).xyz;
			NORMAL = leant(NORMAL, VERTEX, dFdx(UV), dFdy(UV), (relief.xy * 2.0 - 1.0) * mix(1.25, 0.4, smoothstep(12.0, 50.0, far)));
			// moss: the side turned from the sun, low down, and on whatever lies flat
			moss *= smoothstep(0.1, 0.75, 0.42 - up.z * 0.3 + up.y * 0.7 + (n1 - 0.5) * 0.9);
			if (skin > 2.5) {
				// birch: dark dashes across the stem, black rough plates at its foot
				float dash = smoothstep(0.66, 0.78, soft(vec2(UV.x * 2.6 + 3.0, place.y * 9.0))) * smoothstep(0.3, 0.6, soft(vec2(UV.x * 1.3, place.y * 1.1) + 31.0));
				float foot = smoothstep(0.45, 0.8, mossy * 1.9 + n1 * 0.5 - 0.32);
				bark.rgb *= mix(1.0, 0.2, max(dash, foot * smoothstep(0.62, 0.35, bark.a + n2 * 0.3)));
			}
		}
		vec3 c = paint * bark.rgb / 0.36 * (0.86 + 0.28 * n1);
		// lichen in pale scabs, then moss from the hollows out
		if (skin < 1.5 || (skin > 3.5 && skin < 4.5)) {
			c = mix(c, vec3(0.32, 0.34, 0.27) * bark.g / 0.36, 0.4 * smoothstep(0.72, 0.86, n2) * smoothstep(0.4, 0.7, n1));
		}
		float soaked = 0.85 * smoothstep(0.34, 0.72, moss + (n2 - 0.5) * 0.5 + (0.5 - bark.a) * 0.28);
		if (skin > 5.5) {
			soaked = 0.0;
			c = paint;
		}
		ALBEDO = mix(c, mix(vec3(0.045, 0.065, 0.018), vec3(0.125, 0.16, 0.04), n2 * 0.6 + 0.2), soaked);
		ROUGHNESS = mix(relief.z, 0.97, soaked);
	}
	if (sky_fall.x + sky_fall.y + sky_bolt.w > 0.004) {
		// nothing here stands under a roof
		vec3 n = (INV_VIEW_MATRIX * vec4(NORMAL, 0.0)).xyz;
		bool leafy = skin < 0.5 || skin > 6.5;
		vec3 c = ALBEDO;
		float rough = ROUGHNESS;
		weathered(c, rough, 0.0, place, n, 1.0, leafy ? 0.62 : mix(0.36, 0.2, smoothstep(0.3, 0.9, n.y)), leafy ? 0.75 : 1.0);
		ALBEDO = c;
		ROUGHNESS = rough;
		EMISSION = struck(c, n, 1.0);
	}
	FINISH(1.0, 1.0, 0.0)
}

// As the browser game lights its wood (look/wood-shader.ts): evenly by the sun, and through a leaf from behind it, most of
// all looking toward the sun. BACKLIGHT will not do: the engine multiplies it by the leaf's own colour once more.
void light() {
	vec3 sun = LIGHT_COLOR * ATTENUATION / PI;
#ifdef OLDER
	if (LIGHT_IS_DIRECTIONAL) {
		sun = SUNLIGHT * ATTENUATION / PI;
	}
#endif
	float facing = dot(NORMAL, LIGHT);
	vec3 matt = sun * max(facing, 0.0);
	if (skin < 0.5) {
		float against = max(-dot(VIEW, LIGHT), 0.0);
		float through = 0.34 * (1.0 - smoothstep(-0.7, 0.35, facing)) + 0.75 * pow(against, 5.0) * (1.0 - smoothstep(-0.3, 0.7, facing));
		matt += sun * vec3(1.12, 1.18, 0.42) * through;
	}
	// a dull sheen, the same on all of it
	vec3 h = normalize(VIEW + LIGHT);
	float a2 = ROUGHNESS * ROUGHNESS * ROUGHNESS * ROUGHNESS;
	float to_sun = max(facing, 0.0);
	float to_eye = max(dot(NORMAL, VIEW), 0.0);
	float spread = pow(max(dot(NORMAL, h), 0.0), 2.0) * (a2 - 1.0) + 1.0;
	float hidden = to_sun * sqrt(a2 + (1.0 - a2) * to_eye * to_eye) + to_eye * sqrt(a2 + (1.0 - a2) * to_sun * to_sun);
	float sheen = 0.04 + 0.96 * pow(1.0 - max(dot(VIEW, h), 0.0), 5.0);
	vec3 glance = sun * to_sun * sheen * a2 / (spread * spread) * 0.5 / max(hidden, 0.000001) * SPECULAR_AMOUNT * (skin < 0.5 ? 1.0 - 0.8 * sky_fall.x : 1.0); // or wet leaves against the sun are white
#ifdef OLDER
	if (LIGHT_IS_DIRECTIONAL) {
		SUN(matt, glance)
		matt = vec3(0.0);
		glance = vec3(0.0);
	}
#endif
	DIFFUSE_LIGHT += matt;
	SPECULAR_LIGHT += glance;
}
