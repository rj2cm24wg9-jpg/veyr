extends Node
## The picture: what each of the three presets draws, how many frames a second are asked for, and a resolution that
## follows how hard the graphics chip is working.

## most, least: the 3D picture's share of the screen's height and width. shadow: the sun's map, a side.
const PRESETS := {
	"performance": {"most": 0.85, "least": 0.6, "msaa": Viewport.MSAA_2X, "shadow": 2048, "filter": RenderingServer.SHADOW_QUALITY_SOFT_VERY_LOW, "far": 60.0, "splits": DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS, "ssao": false, "volumetric": false, "lod": 2.0, "aniso": Viewport.ANISOTROPY_4X},
	"balanced": {"most": 1.0, "least": 0.7, "msaa": Viewport.MSAA_2X, "shadow": 4096, "filter": RenderingServer.SHADOW_QUALITY_SOFT_LOW, "far": 90.0, "splits": DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS, "ssao": true, "volumetric": false, "lod": 1.0, "aniso": Viewport.ANISOTROPY_8X},
	"quality": {"most": 1.0, "least": 0.85, "msaa": Viewport.MSAA_4X, "shadow": 4096, "filter": RenderingServer.SHADOW_QUALITY_SOFT_MEDIUM, "far": 130.0, "splits": DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS, "ssao": true, "volumetric": true, "lod": 1.0, "aniso": Viewport.ANISOTROPY_16X},
}
const STEP := 0.05
## Changing the resolution makes the engine lay out its buffers again, so it is done seldom: down at once when the chip
## falls behind, up only after a long quiet spell.
const LOOK_EVERY := 0.5
const QUIET := 6.0

## What the graphics chip took for the last frames, in ms. 0 where the machine cannot tell.
var gpu_ms := 0.0
## What the processor took to prepare the picture, in ms.
var draw_ms := 0.0
var scale := 1.0

var _screen: RID
var _clock := 0.0
var _easy := 0.0
var _sum := 0.0
var _n := 0


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	_screen = get_viewport().get_viewport_rid()
	RenderingServer.viewport_set_measure_render_time(_screen, true)
	Settings.changed.connect(_on_changed)
	Events.zone_entered.connect(func(_z: String) -> void: apply_world.call_deferred())
	apply()


func _on_changed(key: String) -> void:
	match key:
		"graphics", "dynamic_resolution": apply()
		"frame_rate": pace()
		"brightness": apply_world()


static func preset() -> Dictionary:
	return PRESETS[Settings.text("graphics")]


func apply() -> void:
	var p := preset()
	var v := get_viewport()
	v.msaa_3d = p.msaa
	v.mesh_lod_threshold = p.lod
	v.anisotropic_filtering_level = p.aniso
	v.scaling_3d_mode = Viewport.SCALING_3D_MODE_FSR
	RenderingServer.directional_shadow_atlas_set_size(p.shadow, true)
	RenderingServer.directional_soft_shadow_filter_set_quality(p.filter)
	RenderingServer.positional_soft_shadow_filter_set_quality(p.filter)
	RenderingServer.environment_set_ssao_quality(RenderingServer.ENV_SSAO_QUALITY_LOW, true, 0.5, 2, 40.0, 90.0)
	RenderingServer.environment_glow_set_use_bicubic_upscale(Settings.text("graphics") == "quality")
	_set_scale(p.most)
	pace()
	apply_world()


## What belongs to the zone's own sky and sun. Asked for again whenever a zone comes in.
func apply_world() -> void:
	var p := preset()
	var env := get_viewport().find_world_3d().environment
	if env:
		env.ssao_enabled = p.ssao
		env.volumetric_fog_enabled = p.volumetric
		if p.volumetric:
			env.volumetric_fog_density = 0.008
			env.volumetric_fog_length = 48.0
		env.adjustment_enabled = true
		env.adjustment_brightness = Settings.num("brightness") / 100.0
	if Game.world:
		for sun: DirectionalLight3D in Game.world.find_children("*", "DirectionalLight3D", true, false):
			sun.directional_shadow_mode = p.splits
			sun.directional_shadow_max_distance = p.far


## A television shows 60 pictures a second. The engine waits for it, and holds itself back only when asked for fewer
## pictures than the screen shows.
func pace() -> void:
	var fps := int(Settings.num("frame_rate"))
	var hz := DisplayServer.screen_get_refresh_rate()
	Engine.max_fps = 0 if hz > 0.0 and hz <= fps + 1.0 else fps
	# after a long frame the game slows for a moment rather than chasing the clock into a longer one
	Engine.max_physics_steps_per_frame = 4
	get_tree().physics_interpolation = fps > Engine.physics_ticks_per_second


func budget() -> float:
	return 1000.0 / Settings.num("frame_rate")


func _process(dt: float) -> void:
	draw_ms = RenderingServer.viewport_get_measured_render_time_cpu(_screen) + RenderingServer.get_frame_setup_time_cpu()
	_sum += RenderingServer.viewport_get_measured_render_time_gpu(_screen)
	_n += 1
	_clock += dt
	if _clock < LOOK_EVERY:
		return
	gpu_ms = _sum / _n
	_sum = 0.0
	_n = 0
	var spell := _clock
	_clock = 0.0
	if not Settings.on("dynamic_resolution") or gpu_ms <= 0.0:
		return
	var p := preset()
	var load := gpu_ms / budget()
	_easy = _easy + spell if load < 0.7 else 0.0
	var want := next_scale(scale, load, _easy, p.least, p.most)
	if want != scale:
		_easy = 0.0
		_set_scale(want)


## The share of the screen to draw next. `load` is the chip's time over the time it has; `easy` the seconds it has been light.
static func next_scale(now: float, load: float, easy: float, least: float, most: float) -> float:
	if load > 0.92:
		# the work goes with the number of pixels, the square of the scale
		return maxf(least, snappedf(minf(now * sqrt(0.8 / load), now - STEP), STEP))
	if easy >= QUIET and load * pow((now + STEP) / now, 2.0) < 0.8:
		return minf(most, snappedf(now + STEP, STEP))
	return now


func _set_scale(s: float) -> void:
	scale = s
	get_viewport().scaling_3d_scale = s
