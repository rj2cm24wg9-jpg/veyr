// What the sky does to all that stands under it (web/src/game/look/weathered.ts, look/roofs.ts): stone, thatch, wood and
// leaves darken and shine in the rain, whiten from the top in snow, and catch lightning from the side it struck on.
// scripts/world/weather.gd sets the numbers. Wants look.gdshaderinc before it. Places are on our own map.

global uniform vec4 sky_fall; // wet, snow lying, rain falling, how hard the wind blows: 0 to 1 each
global uniform vec4 sky_bolt; // toward the last stroke of lightning, and how bright it is now
global uniform vec4 sky_mist; // mist on the ground, and how far the wind has carried it, x and z
global uniform sampler2D sky_roofs : filter_linear, repeat_disable; // the village's roofs from above (tools/look/roofs.gd)

const float ROOFS = 72.0; // metres that picture is across, round the village's middle, and how high its white is
const float ROOF_TOP = 16.0;
const vec3 BOLT = vec3(0.62, 0.73, 1.0);

// How high the highest roof stands over a place; 0 where there is none.
float roof_at(vec2 p) {
	vec2 at = p / ROOFS + 0.5;
	return any(lessThan(at, vec2(0.0))) || any(greaterThan(at, vec2(1.0))) ? 0.0 : textureLod(sky_roofs, at, 0.0).r * ROOF_TOP;
}

// 1 under the open sky, 0 under a roof. A wall asks a little way out from its face, or it would shelter itself.
float open_sky(vec3 at, vec3 n) {
	return 1.0 - smoothstep(0.3, 0.75, roof_at(at.xz + n.xz * 0.45) - at.y);
}

// Wets and whitens a surface. `n` is its normal on the map; `smooth_` how smooth it gets when soaked. The result says how
// much of its grain is under water or snow.
float weathered(inout vec3 c, inout float rough, float metal, vec3 at, vec3 n, float open, float smooth_, float most_snow) {
	float filled = 0.0;
	if (sky_fall.x > 0.004) {
		// tops are soaked, sides run in streaks, the underside stays nearly dry
		float run = soft(vec2((at.x + at.z) * 2.6, at.y * 0.35 + TIME * 0.45));
		float face = mix(mix(0.12, 0.55 + 0.4 * run, smoothstep(-0.6, 0.0, n.y)), 1.0, smoothstep(0.15, 0.7, n.y));
		float wet = sky_fall.x * open * face;
		// what drinks the water darkens; what is already smooth only shines; so does anything green
		float dry = smoothstep(0.3, 0.8, rough) * (1.0 - metal);
		smooth_ = mix(smooth_, 0.72, smoothstep(0.04, 0.25, 1.0 - max(c.r, c.b) / max(c.g, 0.001)));
		rough = min(rough, mix(rough, smooth_, wet * 0.88));
		c = max(mix(vec3(dot(c, vec3(0.3, 0.6, 0.1))), c, 1.0 + 0.18 * wet * dry), 0.0) * (1.0 - 0.42 * wet * dry);
		filled = wet * 0.45;
	}
	if (sky_fall.y > 0.004) {
		// a dusting on what faces straight up first, then deeper and further down the slopes
		float grain = soft(at.xz * 1.7) * 0.6 + soft(at.xz * 7.0 + at.y * 3.0) * 0.4;
		float cover = most_snow * smoothstep(0.0, 0.3, sky_fall.y * open * 1.45 - grain * 0.42 - (1.0 - smoothstep(0.12, 0.85, n.y)) * 1.15);
		// not on what stands upright, where the browser game leaves slanted grey streaks
		cover *= smoothstep(0.05, 0.3, n.y);
		c = mix(c, vec3(0.6, 0.64, 0.75) * (0.88 + 0.2 * grain), cover * 0.95);
		rough = mix(rough, 0.78, cover);
		filled = max(filled, cover * 0.7);
	}
	return filled;
}

// The light a stroke of lightning throws on it.
vec3 struck(vec3 c, vec3 n, float open) {
	return c * BOLT * (sky_bolt.w * open * (0.12 + 0.88 * max(dot(n, sky_bolt.xyz), 0.0)));
}
