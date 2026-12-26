class_name PaintedDusk
extends Node3D
## The light of the hour: low amber suns, violet in what they do not reach, and a moon after dark. The numbers are the browser
## game's own (scripts/look/hour.gd, data/world.json). The clock runs here and nowhere else; it stands while the game is paused.

const SHADE := Color("6b5a8c") ## the violet of the deep places (scripts/mining/delve.gd)
const HOUR := 90.0 ## seconds in one, as in the browser game
const LOOK := 0.5 ## seconds between looks at the clock
const ACES := 1.08 ## the engine's own ACES is three's with this much more light in it
const SHUT := 0.55 ## how much of the day's skylight reaches these plain materials, which hold none of it back themselves
const LENS := 0.82 ## and how far the lens closes by day, for the same reason
const NIGHT_LENS := 1.8 ## how far it opens after dark: a wood can still be walked, on a television across the room
const ACES_WHITE := 14.26 ## where that curve reaches one, so that it is not stretched

var light := HourLight.new()

var _env: Environment
var _sun: DirectionalLight3D
var _sky := ProceduralSkyMaterial.new()
var _shown := -1.0
var _since := 0.0


func _init() -> void:
	name = "PaintedDusk"
	_sky.sky_curve = 0.22
	_sky.sun_angle_max = 14.0
	_sky.sun_curve = 0.12
	var sky := Sky.new()
	sky.sky_material = _sky
	sky.radiance_size = Sky.RADIANCE_SIZE_64
	sky.process_mode = Sky.PROCESS_MODE_INCREMENTAL
	var env := Environment.new()
	env.background_mode = Environment.BG_SKY
	env.sky = sky
	# the light of the hour, not the sky's own average, is what fills the shade
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.tonemap_mode = Environment.TONE_MAPPER_ACES
	env.tonemap_white = ACES_WHITE
	env.fog_enabled = true
	env.fog_mode = Environment.FOG_MODE_DEPTH
	env.fog_density = 1.0
	env.fog_depth_begin = 0.0
	env.fog_depth_curve = 1.0
	env.fog_sky_affect = 0.15
	env.glow_enabled = true
	env.glow_intensity = 0.5
	env.glow_bloom = 0.04
	var world := WorldEnvironment.new()
	world.environment = env
	add_child(world)
	var sun := DirectionalLight3D.new()
	sun.name = "Sun"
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
	_sun.directional_shadow_max_distance = p.shadow_far
	_sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS if p.shadow_splits == 4 else DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
	_show()


func _process(dt: float) -> void:
	# a world of the game's own keeps the time (core/game.gd); until one runs here, time goes by all the same
	if not Game.playing():
		Game.hour += dt / HOUR
		if Game.hour >= 24.0:
			Game.hour -= 24.0
			Game.day += 1
	_since += dt
	if _since >= LOOK or absf(Game.hour - _shown) > 0.1:
		_since = 0.0
		if Game.hour != _shown:
			_show()


func _show() -> void:
	_shown = Game.hour
	var l := light.at(Game.hour, Game.day)
	_sun.light_color = l.sun.linear_to_srgb()
	_sun.light_energy = l.sun_i / PI
	_sun.visible = l.sun_i > 0.004
	_sun.basis = Basis.looking_at(-l.key, Vector3.UP if absf(l.key.y) < 0.99 else Vector3.BACK)
	var up := l.sky * (l.hemi_i / PI) + l.env_up * l.env_i
	var fill := up.lerp(l.ground * (l.hemi_i / PI), 0.3)
	var violet := HourLight.SHADE * l.fill if l.fill > 0.0 else Vector3.ONE
	fill = Color(fill.r * violet.x, fill.g * violet.y, fill.b * violet.z) * lerpf(SHUT, 1.0, l.night)
	var strong := maxf(0.0001, maxf(fill.r, maxf(fill.g, fill.b)))
	_env.ambient_light_color = Color(fill.r / strong, fill.g / strong, fill.b / strong).linear_to_srgb()
	_env.ambient_light_energy = strong
	_env.tonemap_exposure = l.exposure / ACES * lerpf(LENS, NIGHT_LENS, l.night) * Settings.part("brightness")
	_env.fog_light_color = l.fog.linear_to_srgb()
	_env.fog_depth_end = minf(sqrt(3.0) / l.density, float(Settings.preset().far) * 0.97)
	var row := _colours(_shown)
	_sky.sky_top_color = row[0]
	_sky.sky_horizon_color = row[1]
	_sky.ground_horizon_color = row[1]
	_sky.ground_bottom_color = (row[1] as Color).darkened(0.7)
	for n: Node in get_tree().get_nodes_in_group(&"lamps"):
		(n as Light3D).light_energy = float(n.get_meta(&"full")) * smoothstep(0.3, 0.7, l.night)
		(n as Light3D).visible = (n as Light3D).light_energy > 0.0


## The sky overhead and at its edge.
static func _colours(hour: float) -> Array[Color]:
	var keys: Array = GameData.table("world").light
	var i := 0
	while i < keys.size() - 2 and keys[i + 1].h <= hour:
		i += 1
	var t := clampf((hour - keys[i].h) / (keys[i + 1].h - keys[i].h), 0.0, 1.0)
	return [Color(keys[i].zen).lerp(Color(keys[i + 1].zen), t), Color(keys[i].hor).lerp(Color(keys[i + 1].hor), t)]
