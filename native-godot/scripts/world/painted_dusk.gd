class_name PaintedDusk
extends Node3D
## The light: a low amber sun, violet in everything it does not reach, and a sky in the shipping game's dusk colours
## (web/src/game/engine/sky-dusk.ts).

const SKY_TOP := Color("2f2e62")
const SKY_LOW := Color("f09a55")
const SHADE := Color("6b5a8c")
const SUN := Color("ffb066")

var _env: Environment
var _sun: DirectionalLight3D
var _sky_paint: ProceduralSkyMaterial
## The hour the light stands at, once something sets it (the cold open sets 23.5 on the Kingsroad
## and 7.5 on waking, as the web game's cutClock does); -1 is the painted dusk the game otherwise
## keeps. No clock runs here yet: the hour holds for the sitting and is never stored, so Continue
## opens on the dusk as before.
var hour := -1.0


func _init() -> void:
	name = "PaintedDusk"
	var sky_paint := ProceduralSkyMaterial.new()
	sky_paint.sky_top_color = SKY_TOP
	sky_paint.sky_horizon_color = SKY_LOW
	sky_paint.sky_curve = 0.22
	sky_paint.ground_bottom_color = Color("2a2440")
	sky_paint.ground_horizon_color = SKY_LOW
	sky_paint.sun_angle_max = 14.0
	sky_paint.sun_curve = 0.12
	var sky := Sky.new()
	sky.sky_material = sky_paint
	var env := Environment.new()
	env.background_mode = Environment.BG_SKY
	env.sky = sky
	# violet, not the sky's own average, is what fills the shade
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = SHADE
	env.ambient_light_energy = 0.75
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	env.tonemap_exposure = 1.05
	env.fog_enabled = true
	env.fog_light_color = Color("a8728a")
	env.fog_density = 0.006
	env.fog_sun_scatter = 0.25
	env.fog_sky_affect = 0.15
	env.glow_enabled = true
	env.glow_intensity = 0.5
	env.glow_bloom = 0.04
	var world := WorldEnvironment.new()
	world.environment = env
	add_child(world)
	var sun := DirectionalLight3D.new()
	sun.name = "Sun"
	sun.rotation_degrees = Vector3(-20, -118, 0)
	sun.light_color = SUN
	sun.light_energy = 1.9
	sun.shadow_enabled = true
	sun.shadow_blur = 1.6
	if RenderingServer.get_current_rendering_method() == "gl_compatibility":
		sun.shadow_normal_bias = 6.0 # with the usual 2 the low sun draws stripes on flat ground there
	add_child(sun)
	_env = env
	_sun = sun
	_sky_paint = sky_paint


## The light at an hour of the web game's day (data/day_keys.json, its TIME_KEYS), eased between the
## two keys either side as updateLighting does. Only the cold open calls this: 23.5 for the night
## road, its dark sky and faint sun below the horizon, then 7.5 for morning in Hearthfen.
func set_hour(h: float) -> void:
	var keys: Array = GameData.rows("day_keys")
	var i := 0
	while i < keys.size() - 2 and float(keys[i + 1].h) <= h:
		i += 1
	var a: Dictionary = keys[i]
	var b: Dictionary = keys[i + 1]
	var t := clampf((h - float(a.h)) / (float(b.h) - float(a.h)), 0.0, 1.0)
	hour = h
	_sun.light_color = _key_colour(a, b, "sun", t)
	_sun.light_energy = lerpf(float(a.si), float(b.si), t)
	_env.ambient_light_color = _key_colour(a, b, "hs", t)
	_env.ambient_light_energy = lerpf(float(a.hi), float(b.hi), t)
	_sky_paint.sky_top_color = _key_colour(a, b, "zen", t)
	_sky_paint.sky_horizon_color = _key_colour(a, b, "hor", t)
	_sky_paint.ground_horizon_color = _key_colour(a, b, "hor", t)
	_env.fog_light_color = _key_colour(a, b, "fog", t)
	_env.tonemap_exposure = lerpf(float(a.ex), float(b.ex), t) * Settings.part("brightness")
	# where the web sun stands at this hour: azimuth round the day, elevation from the keys
	var el := deg_to_rad(lerpf(float(a.el), float(b.el), t))
	var azi := ((h - 6.0) / 14.0) * PI
	var toward_sun := Vector3(cos(azi) * cos(el), sin(el), -sin(azi) * cos(el) - 0.25).normalized()
	_sun.visible = true
	if is_inside_tree():
		_sun.look_at_from_position(Vector3.ZERO, -toward_sun)


func _key_colour(a: Dictionary, b: Dictionary, field: String, t: float) -> Color:
	return _rgb(int(a[field])).lerp(_rgb(int(b[field])), t)


func _rgb(v: int) -> Color:
	return Color8((v >> 16) & 255, (v >> 8) & 255, v & 255)


func _ready() -> void:
	_apply()
	Settings.changed.connect(func(id: String) -> void:
		if id in ["preset", "brightness"]:
			_apply())


func _apply() -> void:
	var p := Settings.preset()
	_env.ssao_enabled = p.ssao
	if hour >= 0.0:
		set_hour(hour) # brightness moved: this hour's own exposure, scaled, not the dusk's
	else:
		_env.tonemap_exposure = 1.05 * Settings.part("brightness")
	_sun.directional_shadow_max_distance = p.shadow_far
	_sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS if p.shadow_splits == 4 else DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
