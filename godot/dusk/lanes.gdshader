shader_type spatial;
render_mode unshaded;
uniform sampler2D paving : source_color, filter_linear_mipmap, repeat_disable;
varying float top;

void vertex() {
	UV = VERTEX.xz / 16.0;
	top = max(NORMAL.y, 0.0);
}

void fragment() {
	vec3 lane = texture(paving, UV).rgb;
	ALBEDO = mix(lane * vec3(0.41,0.38,0.52), lane, top);
}
