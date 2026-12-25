class_name PaintedDusk
extends Node3D
## The light: a low amber sun, violet in everything it does not reach, and a sky in the shipping game's dusk colours
## (web/src/game/engine/sky-dusk.ts).

const SKY_TOP := Color("2f2e62")
const SKY_LOW := Color("f09a55")
const SHADE := Color("6b5a8c")
const SUN := Color("ffb066")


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
	env.ssao_enabled = true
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
	sun.directional_shadow_max_distance = 90.0
	add_child(sun)
