shader_type spatial;

uniform sampler2D coat : source_color, filter_linear_mipmap_anisotropic;
uniform vec3 shrine;

varying vec3 rock;
varying float upright;
varying float high;

void vertex() {
	// Only the tall stones carry the oath. Leave the altar and rubble unmarked.
	vec3 axis = MODEL_MATRIX[3].xyz - shrine;
	upright = step(8.9, length(axis.xz)) * step(1.4, MODEL_MATRIX[1].y);
	vec2 across = vec2(axis.z, -axis.x) / max(0.01, length(axis.xz));
	vec3 offset = mat3(MODEL_MATRIX) * VERTEX;
	rock = vec3(dot(offset.xz, across), VERTEX.y, (axis + offset).y);
	high = length(MODEL_MATRIX[1].xyz);
}

void fragment() {
	vec3 stone = texture(coat, UV).rgb;
	ALBEDO = stone;
	ROUGHNESS = 0.92;
	if (upright > 0.5) {
		float grit = texture(coat, UV * 3.0).g;
		float tone = OUTPUT_IS_SRGB ? grit : sqrt(grit);
		float growth = 1.0 - smoothstep(0.08, 0.45, rock.y - tone * 0.36);
		vec3 moss = mix(vec3(0.12, 0.19, 0.095), vec3(0.51, 0.56, 0.24), tone);
		// A forked bough rises from the twin ferrules into a hollow lozenge.
		float x = abs(rock.x);
		float y = (rock.y - 0.59) * high;
		float pin = abs(y) + x * 1.3;
		float twig = max(abs(y + 0.38 - x), x - 0.255);
		float trunk = max(x, max(y + 0.17, -y - 0.52));
		float band = abs(abs(y + 0.52) - 0.043);
		float rune = min(min(twig, trunk), min(abs(pin - 0.196), band));
		float aa = clamp(fwidth(y), 0.004, 0.038);
		float groove = 1.0 - smoothstep(0.036, 0.041 + aa, rune);
		float wire = 1.0 - smoothstep(0.013, 0.018 + aa, rune);
		float stud = 1.0 - smoothstep(0.05, 0.06 + aa, pin);
		vec3 copper = mix(vec3(0.63, 0.29, 0.12), vec3(1.0, 0.71, 0.33), tone);
		vec3 metal = mix(copper, vec3(1.0, 0.83, 0.54), stud);
		float inset = max(wire, stud);
		vec3 base = mix(stone, OUTPUT_IS_SRGB ? moss : moss * moss, growth);
		ALBEDO = mix(base * (1.0 - groove * 0.76), OUTPUT_IS_SRGB ? metal : metal * metal, inset);
		ROUGHNESS -= 0.42 * inset;
		EMISSION = ALBEDO * (0.45 * inset + 0.18 * growth);
	}
}
