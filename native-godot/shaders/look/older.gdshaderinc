// What the Compatibility renderer needs to show the same picture. It draws where a console has no shader model 6 (Xbox One).
// Three things are different there (Godot 4.8, drivers/gles3/shaders/scene.glsl):
// it reads pictures as they lie in the file and wants ALBEDO and EMISSION the same way, as colours of the screen, not as light;
// it turns the shade into a colour of the screen first and adds the sun to that, so whatever stands in the sun burns out;
// and so the sun has to be given less by just as much as makes the sum right, which needs the shade it is added to.
// Everywhere else these are empty words, and the picture is as it was.

#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
#define OLDER

global uniform vec4 shade_up; // the light of the shade on what looks up, to the side and down (PaintedDusk._shade)
global uniform vec4 shade_side;
global uniform vec4 shade_down;

#ifndef OF_THE_SKY
varying vec4 beneath; // what a dot gives before the sun is added, through air and lens; and how much of the sun gets through
#endif

// A colour of a picture to the light it stands for, and back.
vec4 read(vec4 t) {
	return vec4(t.rgb * (t.rgb * (t.rgb * 0.305306011 + 0.682171111) + 0.012522878), t.a);
}

vec3 written(vec3 c) {
	return max(1.055 * pow(max(c, vec3(0.0)), vec3(0.416666667)) - 0.055, vec3(0.0));
}

// The light that has to be added to `under` there to come out as under + more.
vec3 laid(vec3 under, vec3 more) {
	return pow((written(under + more) - written(under) + 0.055) / 1.055, vec3(2.4)) * step(vec3(1e-6), more);
}

vec3 shade_on(float up) {
	return max(shade_side.rgb + up * 0.5 * (shade_up.rgb - shade_down.rgb) + up * up * (0.5 * (shade_up.rgb + shade_down.rgb) - shade_side.rgb), vec3(0.0));
}

// Last of all in fragment(): how open the dot is to the shade and to the sun, and how much of it is metal.
#define FINISH(open, open_to_sun, metal) \
	IRRADIANCE = vec4(shade_on((INV_VIEW_MATRIX * vec4(NORMAL, 0.0)).y), 1.0); \
	beneath = vec4((mix(ALBEDO * (1.0 - (metal)) * IRRADIANCE.rgb * (open) + EMISSION, FOG.rgb, FOG.a)) * hour_drift.w, (1.0 - FOG.a) * hour_drift.w * (open_to_sun)); \
	ALBEDO = written(ALBEDO); \
	EMISSION = written(EMISSION);

// In light(): `diffuse` and `glance` are what the sun gives. It goes out whole as a glance, which nothing colours again.
// The engine keeps the air as a short number, so where next to nothing gets through the sun is left out: it would burn.
#define SUN(diffuse, glance) \
	SPECULAR_LIGHT += laid(beneath.rgb, ((diffuse) * ALBEDO * (1.0 - METALLIC) + (glance)) * beneath.a) / max(beneath.a, 1e-4) * smoothstep(0.005, 0.03, beneath.a);

// The light of the sun as it is: the lamp of the engine is turned down for whatever wears the engine's own materials.
#define SUNLIGHT (LIGHT_COLOR * hour_sun_at.w)

#else

vec4 read(vec4 t) {
	return t;
}

vec3 written(vec3 c) {
	return c;
}

#define FINISH(open, open_to_sun, metal)
#define SUNLIGHT LIGHT_COLOR

#endif
