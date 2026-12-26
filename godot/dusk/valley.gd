extends Node

# Original baked quarry paint. World-space UVs keep flagstones in place
# across greedy mesh rebuilds. No extra scenery nodes or dynamic shadows.
func _ready():
	get_parent().ready.connect(dress, CONNECT_ONE_SHOT)

func dress():
	var quarry = get_parent()
	var light = quarry.find_children("*","DirectionalLight3D",false,false)[0]
	light.rotation_degrees = Vector3(-31, 29, 0)
	light.light_color = Color("ffba71")
	light.light_energy = 1.08
	var horizon := ShaderMaterial.new()
	horizon.shader = preload("res://dusk/valley.gdshader")
	horizon.set_shader_parameter("valley",preload("res://dusk/bell_valley.webp"))
	var sky := Sky.new()
	sky.radiance_size = Sky.RADIANCE_SIZE_32
	sky.sky_material = horizon
	var env: Environment = quarry.camera.environment
	env.sky = sky
	env.background_mode = Environment.BG_SKY
	env.reflected_light_source = Environment.REFLECTION_SOURCE_DISABLED
	env.ambient_light_color = Color("aa94d2")
	env.ambient_light_energy = 0.72
	var paving := ShaderMaterial.new()
	paving.shader = preload("res://dusk/lanes.gdshader")
	paving.set_shader_parameter("paving",preload("res://dusk/lanes.webp"))
	quarry.surface.material_override = paving
