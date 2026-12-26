shader_type spatial;
varying vec2 court;

void vertex() {
	court = VERTEX.xz;
}

float grain(vec2 p) {
	vec2 i = floor(p);
	vec2 f = smoothstep(vec2(0.), vec2(1.), fract(p));
	vec4 v = fract(sin(dot(i, vec2(17., 71.)) + vec4(0.,17.,71.,88.)) * 2134.);
	return mix(mix(v.x,v.y,f.x),mix(v.z,v.w,f.x),f.y);
}

void fragment() {
	vec2 p = court;
	float r = length(p);
	float seam = max(fwidth(r), 0.012);
	float patches = grain(p * 1.4) + 0.28 * grain(p * 6.);
	vec2 tiles = vec2(p.x * 0.64 + 0.5 * floor(p.y), p.y);
	vec2 joints = abs(fract(tiles) - 0.5);
	float grout = smoothstep(0.48 - seam, 0.50, max(joints.x,joints.y));
	vec3 slate = mix(vec3(0.18,0.16,0.24),vec3(0.39,0.31,0.34),patches*0.6 + grain(floor(tiles))*0.36);
	slate *= 1.0 - grout * 0.48;
	// Two water channels edged in narrow hammered copper, with twelve hour marks.
	float channel = min(abs(r - 4.1), abs(r - 9.5));
	float water = max(1.0 - smoothstep(0.17,0.17+seam,channel), smoothstep(0.80,0.96,patches));
	float trim = abs(channel-0.227);
	float angle = atan(p.y,p.x+0.00001);
	float hour = abs(fract(angle * 1.909859 + 0.5)-0.5);
	float stud = abs(r-9.) + hour * 5.;
	float inlay = 1.0 - smoothstep(0.022,0.022+seam,min(trim, abs(stud-0.21)));
	// Shallow pools catch the violet sky with a drifting band of sunset.
	float wave = sin(p.y*36.0 + TIME*2.8 + 12.0*patches);
	float sky = smoothstep(0.58,0.96,1.0-abs(dot(VIEW,NORMAL))+wave*0.04);
	vec3 pool = mix(vec3(0.13,0.19,0.27),vec3(0.63,0.43,0.50),sky);
	vec2 drop = p * 0.84;
	float phase = fract(TIME*0.72 + grain(floor(drop)));
	float ripple = abs(length(fract(drop)-0.5) - phase*0.46);
	pool += (1.0-smoothstep(0.003,0.003+seam,ripple))*(1.0-phase)*0.36;
	// Intersect the reflected view ray with the four lamp heads. Folding the
	// square along its diagonals gives the closest basket in one lookup.
	vec3 eye = mat3(INV_VIEW_MATRIX) * VIEW;
	vec2 ray = p - eye.xz * (2.72 + wave * 0.17) / max(0.06, eye.y);
	vec2 axes = mat2(vec2(0.965926, -0.258819), vec2(0.258819, 0.965926)) * ray;
	vec2 miss = abs(axes) - vec2(7.63675);
	float glint = 1.0 / (1.0 + 2.8 * dot(miss, miss));
	vec3 pigment = mix(mix(slate,pool,water), vec3(0.82,0.53,0.26), inlay);
	ALBEDO = OUTPUT_IS_SRGB ? pigment : pigment*pigment;
	ROUGHNESS = mix(0.88,0.29,water);
	EMISSION = ALBEDO * (water*0.23 + inlay*0.31);
	EMISSION += vec3(1.0, 0.42, 0.09) * glint * water * (1.6 + 0.55 * wave);
}
