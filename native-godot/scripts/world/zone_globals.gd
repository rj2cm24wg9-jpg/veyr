class_name ZoneGlobals
## The numbers every world shader reads: weather, lamps, sun, the hero's feet. Whoever runs the sky sets them here.
##
## They should be declared in project.godot under [shader_globals]. Until they are, ensure() makes them at run time, before
## the first world shader is read.

const KEYS: Dictionary[StringName, Array] = {
	&"world_wind": [RenderingServer.GLOBAL_VAR_TYPE_FLOAT, 1.0],
	&"world_wet": [RenderingServer.GLOBAL_VAR_TYPE_FLOAT, 0.0],
	&"world_snow": [RenderingServer.GLOBAL_VAR_TYPE_FLOAT, 0.0],
	&"world_rain": [RenderingServer.GLOBAL_VAR_TYPE_FLOAT, 0.0],
	&"world_lamps": [RenderingServer.GLOBAL_VAR_TYPE_FLOAT, 0.0],
	&"world_hero": [RenderingServer.GLOBAL_VAR_TYPE_VEC4, Vector4(0, -1000, 0, 0)],
	&"world_sun": [RenderingServer.GLOBAL_VAR_TYPE_VEC4, Vector4(0.427, 0.508, -0.748, 0)],
	&"world_sun_color": [RenderingServer.GLOBAL_VAR_TYPE_VEC4, Vector4(1.0, 0.778, 0.555, 1)],
	&"world_sky_low": [RenderingServer.GLOBAL_VAR_TYPE_VEC4, Vector4(0.528, 0.499, 0.414, 0.006)],
	&"world_sky_high": [RenderingServer.GLOBAL_VAR_TYPE_VEC4, Vector4(0.149, 0.305, 0.577, 1)],
	&"world_roof_at": [RenderingServer.GLOBAL_VAR_TYPE_VEC4, Vector4.ZERO],
	&"world_ring": [RenderingServer.GLOBAL_VAR_TYPE_VEC4, Vector4.ZERO],
}

static var _ready: bool = false


static func ensure() -> void:
	if _ready:
		return
	_ready = true
	for key: StringName in KEYS:
		if not ProjectSettings.has_setting("shader_globals/" + key):
			RenderingServer.global_shader_parameter_add(key, KEYS[key][0], KEYS[key][1])
	if not ProjectSettings.has_setting("shader_globals/world_roof"):
		RenderingServer.global_shader_parameter_add(&"world_roof", RenderingServer.GLOBAL_VAR_TYPE_SAMPLER2D, null)


static func put(key: StringName, value: Variant) -> void:
	RenderingServer.global_shader_parameter_set(key, value)
