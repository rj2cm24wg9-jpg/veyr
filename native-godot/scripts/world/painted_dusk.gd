class_name PaintedDusk
extends Node3D
## The light: a low amber sun, violet in everything it does not reach, and the painted sky they come from
## (shaders/look/dusk.gdshader). Haze gathers with distance and is whole where the preset stops drawing the land, so the
## land has no edge.

const SHADE := Color("6b5a8c")
const HAZE := Color("a8728a")
const CLEAR := 14.0 ## metres before the haze begins
const SUN := Color("ffb066")

var _env: Environment
var _sun: DirectionalLight3D


func _init() -> void:
	name = "PaintedDusk"
	var sky := Sky.new()
	sky.sky_material = Look.material("dusk")
	sky.radiance_size = Sky.RADIANCE_SIZE_128
	sky.process_mode = Sky.PROCESS_MODE_QUALITY # it never changes, so it is worked out once
	var env := Environment.new()
	env.background_mode = Environment.BG_SKY
	env.sky = sky
	# violet fills the shade, with some of the sky's own light: cool from above, warm from the west
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	env.ambient_light_sky_contribution = 0.5
	env.ambient_light_color = SHADE
	env.ambient_light_energy = 0.8
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	env.tonemap_exposure = 1.05
	env.fog_enabled = true
	env.fog_mode = Environment.FOG_MODE_DEPTH
	env.fog_light_color = HAZE
	env.fog_density = 1.0
	env.fog_depth_begin = CLEAR
	env.fog_depth_curve = 0.9
	env.fog_aerial_perspective = 0.55
	env.fog_sun_scatter = 0.2
	env.fog_sky_affect = 0.0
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
	add_child(sun)
	_env = env
	_sun = sun


func _ready() -> void:
	_apply()
	Settings.changed.connect(func(id: String) -> void:
		if id in ["preset", "brightness"]:
			_apply())


func _apply() -> void:
	var p := Settings.preset()
	_env.ssao_enabled = p.ssao
	_env.fog_depth_end = float(p.far) * 0.97
	_env.tonemap_exposure = 1.05 * Settings.part("brightness")
	_sun.directional_shadow_max_distance = p.shadow_far
	_sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS if p.shadow_splits == 4 else DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
