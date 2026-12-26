shader_type sky;
uniform sampler2D valley : source_color, filter_linear, repeat_enable;

void sky() {
	float azimuth = atan(EYEDIR.x, -EYEDIR.z) * 0.159154943 + 0.5;
	float height = clamp(0.5 - EYEDIR.y * 0.645, 0.002, 0.998);
	COLOR = texture(valley, vec2(azimuth, height)).rgb;
}
