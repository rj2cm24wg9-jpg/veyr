shader_type spatial;
// Everything built: stone, lime plaster, thatch, shakes, boards, hewn timber, cloth, iron, window glass and embers, in one
// material, so a square of the village is one draw. What the weather has done to each is the browser game's, line by line:
// look/fabric.ts over engine/kit.ts (painted), engine/home-windows.ts for the glass. UV is in tiles of the scan and hangs from
// the top; UV2.x says what it is made of (tools/look/village.ts), UV2.y how bright, or for glass when it is lit.

#include "look.gdshaderinc"
#include "worn.gdshaderinc"
#include "hour.gdshaderinc"
#include "weathered.gdshaderinc"
#include "older.gdshaderinc"

const int MASONRY = 0;
const int THATCH = 2;
const int SHINGLE = 3;
const int BOARDS = 4;
const int TIMBER = 5;
const int PLASTER = 6;
const int FLAGS = 7;
const int BARK = 8;
const int METAL = 10;
const int CLOTH = 11;
const int GLASS = 12;
const int LANTERN = 13;
const int EMBER = 14;
// up to bark: metres a scan covers, and how rough it is before its relief says more
const float SPAN[9] = { 2.4, 2.4, 1.6, 3.4, 1.7, 1.0, 2.6, 2.4, 1.2 };
const float ROUGH[9] = { 0.95, 0.95, 1.0, 0.94, 0.88, 1.0, 0.96, 0.92, 1.0 };
const vec3 SEEN = vec3(0.3, 0.55, 0.15); // how light a colour looks

uniform sampler2DArray fabric_color : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2DArray fabric_relief : filter_linear_mipmap_anisotropic, repeat_enable;
uniform float lit[16]; // the lanterns that hang, in the order of the round: whether each burns (scripts/look/lamplight.gd)

varying flat float layer;
varying flat float tone;
varying vec3 paint;
varying vec3 place;

void vertex() {
	layer = UV2.x;
	tone = UV2.y;
	paint = paint_of(COLOR.rgb);
	// a hung lantern that is out after dark shows the smoked glass inside: its bright pane is folded away
	if (tone > 1.5 && lamp_level() >= 0.09 && lit[int(tone - 1.5)] < 0.5) {
		VERTEX = vec3(0.0, -60.0, 0.0);
	}
	place = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	FOG = air(mat3(INV_VIEW_MATRIX) * VERTEX);
	int kind = int(layer + 0.5);
	vec3 at = to_web(place);
	vec3 face = face_of(at, to_web(CAMERA_POSITION_WORLD));
	SPECULAR = 0.5;
	if (kind == EMBER) {
		ALBEDO = vec3(0.0);
		SPECULAR = 0.0;
		ROUGHNESS = 1.0;
		EMISSION = vec3(1.0, 0.1946178, 0.0231534); // ff7a2a, whatever light falls on it
	} else if (kind >= GLASS) {
		float lamps = lamp_level();
		float lampy = float(kind == LANTERN);
		float leaded = float(kind == GLASS);
		vec2 pane = vec2(UV.x, -UV.y);
		vec2 rim = abs(pane - 0.5) * 2.0;
		vec2 melt = fwidth(pane) * 2.0 + 0.02;
		// a lantern: iron at the corners, a rail across, and the glass between
		float iron = lampy * clamp(max(max(smoothstep(0.8 - melt.x, 0.8, rim.x), smoothstep(0.86 - melt.y, 0.86, rim.y)), 1.0 - smoothstep(0.035, 0.035 + melt.y, abs(pane.y - 0.7))), 0.0, 1.0);
		// a leaded window: small quarrels of old glass, no two alike or quite flat
		vec2 quarrel = vec2(pane.x * 3.2 + pane.y * 3.0, pane.x * 3.2 - pane.y * 3.0);
		vec2 edge = abs(fract(quarrel) - 0.5);
		float blur = max(fwidth(quarrel.x), fwidth(quarrel.y));
		float came = leaded * smoothstep(0.42 - blur, 0.46, max(edge.x, edge.y)) * clamp(1.4 - blur * 2.0, 0.0, 1.0);
		float glassy = fract(sin(dot(floor(quarrel), vec2(12.9898, 78.233))) * 43758.5453);
		ALBEDO = mix(vec3(0.0231534, 0.0144438, 0.0091341) * (1.0 + leaded * (glassy - 0.25) * 1.6), vec3(0.028), max(came, iron));
		ROUGHNESS = mix(0.28 + leaded * glassy * 0.2, 0.75, max(came, iron));
		NORMAL = normalize(NORMAL + leaded * (1.0 - came) * 0.14 * vec3(glassy - 0.5, fract(glassy * 7.31) - 0.5, 0.0));
		vec3 glow = vec3(1.0, 0.4341536, 0.0802198) * (0.15 + lamps * 1.6);
		bool home = tone > -0.5 && tone < 1.5;
		if (home) {
			// a flame low in the room: gold by the sill, deepening to orange under the eaves and at the sides
			float side = abs(pane.x - 0.5) * 2.0;
			float near = clamp(1.0 - length(vec2(side * 0.75, pane.y - 0.3)), 0.0, 1.0);
			vec3 lamp = mix(vec3(0.5, 0.11, 0.02), vec3(2.0, 0.82, 0.16), near);
			float bar = 1.0 - 0.75 * (1.0 - step(0.045, abs(pane.y - 0.56)));
			bar *= 1.0 - 0.6 * (1.0 - step(0.05, abs(side - 0.5)));
			glow = mix(glow * (0.15 / max(glow.r, 0.15)), lamp * mix(bar, 1.0 - 0.85 * came, leaded), home_lit(tone, lamps));
		}
		if (kind == LANTERN) {
			// a small bright flame behind smoked glass that is amber near it and brown at the corners
			vec2 wick = vec2((pane.x - 0.5) * 4.6, (pane.y - 0.36) * (pane.y > 0.36 ? 2.7 : 6.5));
			vec2 off = pane - vec2(0.5, 0.4);
			float burn = glow.r / 1.75;
			glow = (home ? min(burn, 1.0) : burn) * (mix(vec3(0.2, 0.045, 0.008), vec3(0.62, 0.21, 0.04), exp(-dot(off, off) * 5.0)) + vec3(1.5, 0.95, 0.38) * exp(-dot(wick, wick) * 1.6)) * (1.0 - iron);
		}
		EMISSION = glow;
	} else {
		bool scanned = kind <= BARK;
		vec3 uv = vec3(UV, layer);
		vec3 scan = vec3(1.0);
		vec2 lean = vec2(0.0);
		float rough = 0.84; // timber's own, on the average, for what has no relief
		float metal = 0.0;
		if (scanned) {
			scan = read(texture(fabric_color, uv)).rgb * (kind == TIMBER ? vec3(2.2) : vec3(tone));
			vec3 relief = texture(fabric_relief, uv).xyz;
			lean = lean_of(relief.xy);
			rough = ROUGH[kind] * relief.z;
		}
		vec3 c = scan * paint;
		rough = mottled(c, at, face, kind == METAL ? 0.4 : 1.0, kind == METAL ? 0.24 * 0.839 : rough);
		vec3 side = abs(face);
		float dent = 0.0;
		float more = 0.0;
		if (kind == METAL) {
			// black iron rusts, copper and brass go green in the hollows; both keep a rubbed, brighter skin elsewhere
			vec2 w = side.y > 0.6 ? at.xz : (side.x > side.z ? at.zy : at.xy);
			float hi = max(c.r, max(c.g, c.b));
			float sat = hi > 0.0 ? (hi - min(c.r, min(c.g, c.b))) / hi : 0.0;
			float bite = p_noise(w * 13.0) * 0.55 + p_noise(w * 41.0 + 9.0) * 0.45;
			float iron = 1.0 - smoothstep(0.3, 0.5, sat);
			float eaten = smoothstep(0.52, 0.74, bite);
			c *= mix(vec3(1.0), vec3(0.6, 0.54, 0.47), iron);
			c = mix(c, mix(vec3(0.13, 0.24, 0.17), vec3(0.16, 0.065, 0.025), iron), eaten * mix(0.45, 0.6, iron));
			more = mix(mix(0.2, 0.5, iron), mix(0.42, 0.8, iron), eaten);
			metal = 0.85 * (1.0 - 0.8 * eaten) * mix(1.0, 0.55, iron);
			dent = -0.004 * eaten;
		} else if (kind != BARK) {
			float wall = 1.0 - smoothstep(0.3, 0.65, side.y);
			vec2 on = vec2(UV.x, -UV.y) * (scanned ? SPAN[kind] : 1.0); // metres on the piece itself: across, and up from its foot
			vec2 w = side.y > 0.65 ? at.xz : (side.x > side.z ? at.zy : at.xy);
			// turned off the axes, or its cells show as squares along every edge it draws
			vec2 t = vec2(0.8 * w.x - 0.6 * w.y, 0.6 * w.x + 0.8 * w.y);
			float big = p_noise(w * 0.37 + 7.0);
			float mid = p_noise(t * 1.7 + 31.0);
			float fine = p_noise(t * 8.3 + 3.0) * 0.6 + p_noise(w * 23.0 + t * 9.0) * 0.4;
			float run = wall > 0.0 ? wall * smoothstep(0.26, 0.62, p_noise(vec2(w.x * 5.5, w.y * 0.45)) * (0.45 + 0.9 * p_noise(vec2(w.x * 1.3 + 40.0, w.y * 0.2)))) : 0.0;
			float lum = dot(c, SEEN);
			if (kind == PLASTER) {
				float foot = wall * smoothstep(1.15, 0.0, on.y + (mid - 0.5) * 1.1 + (big - 0.5) * 0.7);
				c *= mix(vec3(1.0), vec3(1.0, 0.9, 0.74), smoothstep(0.45, 0.85, big) * 0.7);
				c *= mix(vec3(1.0), vec3(0.6, 0.54, 0.43), foot * 0.8);
				c *= mix(vec3(1.0), vec3(0.72, 0.68, 0.6), run * 0.75);
				// where the coat has come away: rubble shows, the lip throws a line of shade
				float k = big * 0.42 + mid * 0.38 + fine * 0.2 + foot * 0.13;
				float hole = wall * smoothstep(0.665, 0.685, k);
				c *= 1.0 + 0.12 * smoothstep(0.6, 0.665, k) * (1.0 - hole);
				if (hole > 0.0) {
					vec3 under = vec3(on.x, -on.y, 0.0) * 0.4167;
					c = mix(c, read(texture(fabric_color, under)).rgb * vec3(0.6, 0.52, 0.42) * (1.0 - 0.6 * smoothstep(0.75, 0.68, k)), hole);
					lean = mix(lean, lean_of(texture(fabric_relief, under).xy), hole);
				}
				dent = -0.035 * hole;
				more = 0.04 * foot;
			} else if (kind == MASONRY || kind == 1 || kind == FLAGS) {
				float age = kind == FLAGS ? 0.6 : 1.0;
				float foot = wall * smoothstep(1.7, 0.1, on.y + (mid - 0.5) * 1.3 + (big - 0.5) * 1.2) * age;
				c *= mix(vec3(1.08, 1.0, 0.88), vec3(0.8, 0.86, 0.94), smoothstep(0.2, 0.8, big));
				c *= mix(vec3(1.0), vec3(0.52, 0.5, 0.45), foot * 0.75);
				c *= mix(vec3(1.0), vec3(0.5, 0.48, 0.47), run * 0.6 * (0.35 + 0.65 * age));
				// moss starts in the joints, keeps off floors that are walked on, and is no brighter than its stone allows
				float round_ = dot(read(texture(fabric_color, uv, 5.0)).rgb, SEEN);
				float joint = clamp(1.0 - dot(scan / tone, SEEN) / max(round_, 0.004), -0.5, 0.7);
				float moss = smoothstep(0.64, 0.84, mid * 0.48 + fine * 0.27 + big * 0.2 + foot * 0.26 + smoothstep(0.55, 0.9, face.y) * 0.16 + joint * 0.24 - (1.0 - age) * 0.3) * age;
				c = mix(c, vec3(0.075, 0.09, 0.033) * (0.45 + fine) * mix(0.22, 1.0, smoothstep(0.01, 0.16, round_)) + c * 0.12, moss * 0.8);
				c = mix(c, lum * vec3(1.35, 1.32, 1.15), smoothstep(0.8, 0.9, p_noise(w * 3.3 + 90.0)) * 0.45 * age * (1.0 - moss));
				more = 0.08 * moss;
			} else if (kind == THATCH || kind == SHINGLE) {
				// old straw and old oak both go silver, unevenly, and rot first where the water runs
				c = mix(c, lum * vec3(1.06, 1.0, 0.92), 0.25 + 0.5 * mid);
				c *= 0.66 + 0.68 * big;
				c *= mix(vec3(1.0), vec3(0.55, 0.52, 0.5), smoothstep(0.55, 0.9, p_noise(vec2(on.x * 2.4 + 5.0, on.y * 0.35))) * 0.7);
				float moss = smoothstep(0.56, 0.74, big * 0.45 + mid * 0.35 + fine * 0.2);
				c = mix(c, vec3(0.1, 0.125, 0.03) * (0.5 + fine), moss * 0.72);
				dent = 0.02 * moss;
			} else if (kind == BOARDS) {
				c = mix(c, lum * vec3(1.12, 1.0, 0.86), 0.15 + 0.5 * big);
				c *= mix(vec3(1.0), vec3(0.55, 0.5, 0.44), wall * smoothstep(0.45, 0.0, on.y + (mid - 0.5) * 0.5) * 0.7);
				c *= mix(1.0, 0.72, run * 0.6);
			} else if (kind == TIMBER) {
				c = mix(c, lum * vec3(1.25, 1.12, 0.96), 0.55 * big);
				c *= mix(vec3(1.0), vec3(0.6, 0.57, 0.5), run * 0.5);
			} else if (kind == CLOTH) {
				// the weave up close, sun-fading and stains further off
				vec2 th = UV * 420.0;
				vec2 wide = fwidth(th);
				c *= 1.0 + 0.22 * (1.0 - smoothstep(0.6, 2.2, max(wide.x, wide.y))) * sin(th.x) * sin(-th.y);
				c *= 0.8 + 0.4 * mid;
				c = mix(c, dot(c, vec3(0.33)) * vec3(1.1, 1.0, 0.85), 0.3 * big);
			} else {
				// bone, chalk and whitewash take the dirt worst; everything plain is a little uneven to the touch
				float pale = smoothstep(0.2, 0.55, lum);
				c *= (0.86 + 0.28 * fine) * (1.0 - 0.3 * pale);
				c *= mix(vec3(1.0), vec3(0.42, 0.33, 0.22), pale * (0.7 * smoothstep(0.3, 0.72, mid * 0.6 + fine * 0.4) + 0.3 * run));
				c *= 1.0 - 0.5 * pale * (1.0 - smoothstep(0.015, 0.06, abs(p_noise(t * vec2(5.0, 1.7) + 11.0) - 0.5))); // and it cracks
				dent = 0.012 * fine * mix(0.4, 1.0, pale);
			}
		}
		vec3 plain = NORMAL;
		NORMAL = dented(leant(NORMAL, VERTEX, dFdx(UV), dFdy(UV), lean), VERTEX, dent);
		rough = clamp(rough + more, 0.06, 1.0);
		vec3 thrown = vec3(0.0);
		if (sky_fall.x + sky_fall.y + sky_bolt.w > 0.004) {
			vec3 n = to_web(face);
			float open = open_sky(place, n);
			float filled = weathered(c, rough, metal, place, n, open, kind == CLOTH ? 0.62 : mix(0.36, 0.2, smoothstep(0.3, 0.9, n.y)), 1.0);
			NORMAL = normalize(mix(NORMAL, plain, filled));
			thrown = struck(c, n, open);
		}
		ALBEDO = c;
		ROUGHNESS = rough;
		METALLIC = metal;
		RADIANCE = vec4(0.0, 0.0, 0.0, 1.0 - mix(1.0, mix(0.24, 1.0, metal), smoothstep(0.3, 0.75, ROUGHNESS)));
		EMISSION = unlit(c, face) + thrown;
	}
	FINISH(1.0, 1.0, METALLIC)
}

#define GLANCE 0.5
#include "plain_light.gdshaderinc"
