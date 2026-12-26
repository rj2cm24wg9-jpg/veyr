class_name PaintedDusk
extends Node3D
## Shows the light of the hour (scripts/look/hour.gd): one light with a shadow, the sun and after dark the moon; the sky
## (shaders/look/sky.gdshader) and what it gives to the shade; the haze, the lens and the grade of the picture; and the lamps.
## It looks at the clock, and whoever moves Game.hour moves the light.

const SHADE := Color("6b5a8c") ## the violet of the deep places (scripts/mining/delve.gd)
const HOUR := 90.0 ## seconds in one, as in the browser game
const LOOK := 0.1 ## seconds between looks at the clock
const JUMP := 0.6 ## hours gone at once: a night slept away, whose light is there at once
const TILE := 2300.0 ## metres to a repeat of the clouds
const ACES := 1.08 ## the engine's own ACES is three's with this much more light in it
const ACES_WHITE := 14.26 ## where that curve reaches one, so that it is not stretched
const MOONRISE := 0.004 ## too little light to be worth a shadow
const LAMP := 10.0 / PI ## what a lamp gives after dark; the browser game's candles are the engine's times pi
const FIRE := Vector2(9.0, 8.0) / PI ## by day, and what the night adds
const LUT := 24

## The Compatibility renderer, for a console without shader model 6, adds the sun to the finished colours of the shade: the
## look's own shaders give it less by just as much (shaders/look/older.gdshaderinc), and the engine's lamp is turned down for
## the materials that cannot. That is reckoned for a colour of this much light, with the sun this far over.
static var older := RenderingServer.get_current_rendering_method() == "gl_compatibility"
const PLAIN := 0.3
const ASLANT := 0.7

## What the weather does to the light, 0 to 1 each (GameData.table("world").skies). Whoever makes the weather sets it.
static var weather: Dictionary = {}

static var evening := 0.0 ## how far the village's lamps are lit, 0 by day to 1
static var night := 0.0 ## 0 full day to 1
static var waking := 0.0 ## 1 from when all of them burn until all are out: they go out in the morning's order

static var _burn := {&"lamps": 0.0, &"fires": FIRE.x} ## how strongly lamps and fires burn now

var light := HourLight.new() ## what is shown now
var shown := 0 ## how often anything was changed, and how often the sky's light was painted again: for the tests
var painted := 0

var _env: Environment
var _sun: DirectionalLight3D
var _sky: ShaderMaterial
var _stars: MeshInstance3D
var _corners: ShaderMaterial
var _want := HourLight.new()
var _hour := -1.0
var _day := -1
var _zone := ""
var _woods := false
var _moving := true
var _since := LOOK
var _drift := 0.0
var _given := Color() ## the light of the shade when it was last painted
var _given_from := Vector3.UP
var _share := 1.0 ## of the sun, what the engine's lamp gives
var _film := ImageTexture3D.new()
var _film_tint := Vector3.ZERO
var _film_rest := Vector3.ZERO
var _film_job := -1
var _film_made: Array[Image] = []


func _init() -> void:
	name = "PaintedDusk"
	_sky = Look.material("sky", {"clouds": "clouds.png"})
	var sky := Sky.new()
	sky.sky_material = _sky
	sky.radiance_size = Sky.RADIANCE_SIZE_64
	sky.process_mode = Sky.PROCESS_MODE_INCREMENTAL # painted again over some frames, and only when `_paint` asks
	var env := Environment.new()
	env.background_mode = Environment.BG_SKY
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	env.ambient_light_sky_contribution = 1.0
	env.tonemap_mode = Environment.TONE_MAPPER_ACES
	env.tonemap_white = ACES_WHITE
	env.fog_enabled = true
	env.fog_mode = Environment.FOG_MODE_DEPTH
	env.fog_density = 1.0
	env.fog_depth_begin = 0.0
	env.fog_depth_curve = 1.0
	env.fog_aerial_perspective = 0.0
	env.fog_sky_affect = 0.0
	env.glow_enabled = true
	env.glow_blend_mode = Environment.GLOW_BLEND_MODE_ADDITIVE
	env.glow_bloom = 0.0
	env.glow_hdr_scale = 0.05
	for i in 7: # three's bloom at its radius of 0.55
		env.set_glow_level(i, [0.56, 0.58, 0.6, 0.62, 0.64, 0.0, 0.0][i])
	env.adjustment_enabled = true
	var world := WorldEnvironment.new()
	world.environment = env
	add_child(world)
	var sun := DirectionalLight3D.new()
	sun.name = "Sun"
	sun.shadow_enabled = true
	sun.shadow_blur = 1.6
	if older:
		sun.shadow_normal_bias = 6.0 # with the usual 2 the low sun draws stripes on flat ground there
		sun.directional_shadow_pancake_size = 160.0 # it cuts off what stands farther toward the sun, where others flatten it
	add_child(sun)
	_env = env
	_sun = sun
	_stars = _night_sky()
	add_child(_stars)
	var under := CanvasLayer.new()
	under.layer = -1
	var corners := ColorRect.new()
	corners.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	corners.mouse_filter = Control.MOUSE_FILTER_IGNORE
	corners.material = Look.material("vignette")
	_corners = corners.material
	under.add_child(corners)
	add_child(under)


func _ready() -> void:
	_apply()
	Settings.changed.connect(func(id: String) -> void:
		if id in ["preset", "brightness"]:
			_apply())
	look()


func _exit_tree() -> void:
	if _film_job >= 0:
		WorkerThreadPool.wait_for_task_completion(_film_job)
		_film_job = -1


func _apply() -> void:
	var p := Settings.preset()
	_env.ssao_enabled = p.ssao
	_sun.directional_shadow_max_distance = p.shadow_far
	_sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS if p.shadow_splits == 4 else DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
	if _hour >= 0.0:
		_air()


func _process(dt: float) -> void:
	# a world of the game's own keeps the time (core/game.gd); until one runs here, time goes by all the same
	if not Game.playing():
		Game.hour += dt / HOUR
		if Game.hour >= 24.0:
			Game.hour -= 24.0
			Game.day += 1
	# the wind aloft carries the clouds, and we walk under them
	_drift += dt
	var eye := get_viewport().get_camera_3d()
	var at := eye.global_position if eye else Vector3.ZERO
	RenderingServer.global_shader_parameter_set(&"hour_drift", Vector4(fposmod(_drift * 5.2 / TILE, 1.0) - at.x / TILE, fposmod(_drift * 2.1 / TILE, 1.0) - at.z / TILE, fmod(_drift, 3600.0), _env.tonemap_exposure))
	_since += dt
	if _since >= LOOK:
		look(_since, at)
		_since = 0.0


## Where the clock stands. Nothing else here asks.
static func clock() -> Vector2:
	return Vector2(Game.hour, Game.day)


## Looks at the clock and goes `dt` seconds' worth of the way to its light. Does nothing when there is nothing to do.
func look(dt := 0.0, at := Vector3.ZERO) -> void:
	var now := clock()
	var woods := Game.zone == "over" and HourLight.in_woods(at)
	var jumped := _hour < 0.0 or Game.zone != _zone or absf(fposmod(now.x - _hour + 12.0, 24.0) - 12.0) > JUMP
	if jumped or now.x != _hour or int(now.y) != _day or woods != _woods or not weather.is_empty():
		_hour = now.x
		_day = int(now.y)
		_zone = Game.zone
		_woods = woods
		_want.at(_hour, _day, _zone, _woods, weather)
		_moving = true
	if _film_job >= 0 and WorkerThreadPool.is_task_completed(_film_job):
		WorkerThreadPool.wait_for_task_completion(_film_job)
		_film_job = -1
		_film.update(_film_made)
	if not _moving:
		return
	if jumped:
		light.ease_to(_want, 1.0, 1.0, 1.0, 1.0)
	else:
		_moving = light.ease_to(_want, 1.0 - exp(-dt * 3.0), minf(1.0, dt * 2.0), minf(1.0, dt * 1.5), minf(1.0, dt * 1.5))
		if not _moving:
			return
	shown += 1
	_show(jumped)


func _show(at_once: bool) -> void:
	var l := light
	if older:
		_share = share(l, l.exposure / ACES * Settings.part("brightness"))
	_sun.light_color = l.sun.linear_to_srgb()
	_sun.light_energy = l.sun_i / PI * _share
	_sun.visible = l.sun_i > MOONRISE
	evening = l.lamps
	night = l.night
	if l.lamps >= 0.99 or l.lamps <= 0.01 or at_once:
		waking = 1.0 if l.lamps >= 0.99 or (l.lamps > 0.01 and l.morning) else 0.0
	_sun.basis = Basis.looking_at(-l.key, Vector3.UP if absf(l.key.y) < 0.99 else Vector3.BACK)
	_air()
	_picture_of_the_sky()
	_shade(at_once)
	_grade(at_once)
	_stars.visible = l.stars > 0.01
	_burn[&"lamps"] = LAMP * smoothstep(0.3, 0.7, l.night)
	_burn[&"fires"] = FIRE.x + FIRE.y * l.night
	for kind: StringName in _burn:
		for n: Node in get_tree().get_nodes_in_group(kind):
			(n as Light3D).light_energy = _burn[kind]
			(n as Light3D).visible = _burn[kind] > 0.0


## How strongly the lamps or the fires burn now.
static func burning(kind: StringName) -> float:
	return _burn[kind]


## The haze and the lens. The land and all that stands on it have the browser game's own haze (air() in hour.gdshaderinc); this is
## for what wears the engine's materials, people and foes. The engine's haze by depth, from nothing to all over sqrt(3) lengths, lies within 0.06 of the browser
## game's 1 - exp(-d * d); where the preset draws less land than that, it closes at the edge instead.
func _air() -> void:
	var l := light
	_env.tonemap_exposure = l.exposure / ACES * Settings.part("brightness")
	_env.glow_hdr_threshold = 0.95 * _env.tonemap_exposure
	_env.glow_intensity = l.bloom
	_env.fog_light_color = l.fog.linear_to_srgb()
	_env.fog_depth_end = minf(sqrt(3.0) / (l.density * 1.0577), float(Settings.preset().far) * 0.97)
	_tell(&"hour_glow", Vector4(l.glow.r, l.glow.g, l.glow.b, l.glow_k))
	_tell(&"hour_thick", Vector4(l.density, 1.0, Settings.preset().far, 0.0))
	var sun := l.sun.get_luminance() * l.sun_i
	_env.fog_sun_scatter = maxf(0.0, (l.glow.get_luminance() - l.fog.get_luminance()) * l.glow_k / sun) if sun > 0.01 else 0.0


func _picture_of_the_sky() -> void:
	var l := light
	var day := 1.0 - l.night
	var s := Vector3(-l.to_sun.x, l.to_sun.y, -l.to_sun.z)
	var dim := minf(1.0, pow(l.exposure, -0.85))
	# three's Sky, the part of it that is the same all over the sky
	var strength := 1000.0 * maxf(0.0, 1.0 - exp(-((1.6110731556870734 - acos(s.y)) / 1.5)))
	var rayleigh := lerpf(0.035, 1.1, day) - (1.0 - clampf(exp(s.y / 450.0), 0.0, 1.0))
	var mie := 0.434 * 0.2e-17 * lerpf(8.0, 2.4, day) * lerpf(0.0002, 0.004, day)
	_tell(&"hour_sun", Vector4(s.x, s.y, s.z, l.night))
	_tell(&"hour_air", Vector4(5.804542996261093e-6 * rayleigh, 1.3562911419845635e-5 * rayleigh, 3.0265902468824876e-5 * rayleigh, strength))
	_tell(&"hour_mist", Vector4(1.8399918514433978e14 * mie, 2.7798023919660528e14 * mie, 4.0790479543861094e14 * mie, lerpf(0.55, 0.7, day)))
	_tell(&"hour_lens", Vector4(dim, l.exposure, clampf(pow(1.0 - s.y, 5.0), 0.0, 1.0), minf(1.0, l.cloud * 0.94 + l.storm * 0.06) if l.cloud > 0.02 else 0.0))
	_tell(&"hour_dusk", Vector4(l.dome, l.dusk, 1.0 if l.morning else 0.0, minf(1.0, l.cloud)))
	_tell(&"hour_moon", Vector4(l.moon, l.stars, l.moon_angle, 0.15 + l.lamps * 1.1))
	_tell(&"hour_disc", l.disc)
	var flat := sqrt((1.0 - l.disc_y * l.disc_y) / maxf(1e-6, s.x * s.x + s.z * s.z))
	_tell(&"hour_sun_at", Vector4(s.x * flat, l.disc_y, s.z * flat, 1.0 / _share))
	_tell(&"hour_haze", Vector4(l.fog.r, l.fog.g, l.fog.b, waking))
	var edge := 0.82 - 0.5 * (0.34 + 0.24 * l.mood)
	var share := 0.0 if _zone == "keep" else (1.0 - minf(1.0, l.cloud * 1.05)) * (0.18 if _zone == "waste" else 1.0)
	_tell(&"hour_cloud", Vector4(edge, edge + 0.17, share * (0.55 + 0.45 * day), 0.5 * day))
	var low := 1.0 - smoothstep(0.05, 0.42, s.y)
	_tell(&"hour_lit", Vector4(0.93, 0.89, 0.82, 0).lerp(Vector4(0.95, 0.56, 0.36, 0), low).lerp(Vector4(0.12, 0.14, 0.22, 0), l.night))
	_tell(&"hour_shade", Vector4(0.45, 0.45, 0.54, 0).lerp(Vector4(0.27, 0.2, 0.33, 0), low).lerp(Vector4(0.045, 0.055, 0.1, 0), l.night))
	var deck := l.deck()
	_tell(&"hour_deck", Vector4(deck.r, deck.g, deck.b, 0.0))
	_tell(&"hour_deck_glow", (Vector4(0.8, 0.34, 0.28, 0) if l.morning else Vector4(0.85, 0.3, 0.09, 0)) * l.dusk * (1.0 - l.storm * 0.8))


func _tell(what: StringName, v: Vector4) -> void:
	RenderingServer.global_shader_parameter_set(what, v)


## The sky's own part of it. The sky is brightest low down, round the sun above all, so by day what looks up gets less than the
## mean of the sky and a wall more: by how much is measured in the browser game (tests/look/hour_tests.gd).
static func from_sky(l: HourLight, up: float, court: bool) -> Vector3:
	var floor_ := _vec(l.env_up) if court else _vec(l.ground) * l.hemi_i
	var own := floor_.lerp(_vec(l.env_up), 0.5 + 0.5 * up) * l.env_i
	if court:
		return own
	var high := smoothstep(0.1, 0.85, l.to_sun.y)
	var above := (Vector3.ONE * 0.93).lerp(Vector3(0.73, 0.66, 0.73).lerp(Vector3(0.88, 0.84, 0.87), high), 1.0 - l.night)
	var aside := Vector3.ONE.lerp(Vector3(1.47, 1.24, 1.04).lerp(Vector3(1.33, 1.21, 1.04), high), 1.0 - l.night)
	return own * (aside.lerp(above, up) if up > 0.0 else aside.lerp(Vector3.ONE, -up))


## The light of the shade on what looks up (1), to the side (0) or down (-1): shaders/look/sky.gdshader, light_of, as a surface
## gathers it from all round.
static func shade(l: HourLight, up: float, court: bool) -> Vector3:
	var over := 0.5 + 0.5 * up
	var own := from_sky(l, up, court)
	own = own.lerp(Vector3.ONE * own.dot(Vector3(0.3, 0.5, 0.2)), 0.35)
	var c := own + (_vec(l.ground) * l.hemi_i / PI).lerp(_vec(l.sky) * l.hemi_i / PI, over)
	var violet := HourLight.SHADE * l.fill if l.fill > 0.0 else Vector3.ONE
	return c * violet * (1.0 - (0.4 + 0.22 * (1.0 - l.night)) * (0.27 - 0.2 * up))


## How much of the sun the engine's lamp may give there, so that a plain surface comes out as bright as elsewhere.
static func share(l: HourLight, exposure: float) -> float:
	var under := _luma(shade(l, 0.4, false)) * PLAIN * exposure
	var more := _luma(_vec(l.sun)) * l.sun_i / PI * ASLANT * PLAIN * exposure
	if more <= 0.0001:
		return 1.0
	var right := pow((_written(under + more) - _written(under) + 0.055) / 1.055, 2.4)
	return clampf(right / more, 0.05, 1.0)


static func _written(c: float) -> float:
	return maxf(1.055 * pow(c, 1.0 / 2.4) - 0.055, 0.0)


static func _luma(c: Vector3) -> float:
	return c.dot(Vector3(0.2126, 0.7152, 0.0722))


## What the shade is lit with. Between two paintings only its strength follows the hour; it is painted again when its colour
## or the sun's place has moved enough to be seen.
func _shade(at_once: bool) -> void:
	var l := light
	if older:
		for part: Array in [[&"shade_up", 1.0], [&"shade_side", 0.0], [&"shade_down", -1.0]]:
			var c := shade(l, part[1], _zone == "keep")
			_tell(part[0], Vector4(c.x, c.y, c.z, 0.0))
	var own := Color(l.env_up.r * l.env_i, l.env_up.g * l.env_i, l.env_up.b * l.env_i)
	var up := l.sky * (l.hemi_i / PI) + own
	var bright := up.get_luminance()
	var was := _given.get_luminance()
	var k := bright / was if was > 0.0 else 0.0
	if at_once or absf(k - 1.0) > 0.25 or absf(up.r / k - _given.r) + absf(up.b / k - _given.b) > 0.06 * was or _given_from.angle_to(l.to_sun) > 0.05:
		_given = up
		_given_from = l.to_sun
		k = 1.0
		painted += 1
		var court := _zone == "keep"
		_sky.set_shader_parameter(&"from_above", _vec(l.sky) * l.hemi_i / PI)
		_sky.set_shader_parameter(&"from_below", _vec(l.ground) * l.hemi_i / PI)
		_sky.set_shader_parameter(&"own_floor", _vec(l.env_up) if court else _vec(l.ground) * l.hemi_i)
		_sky.set_shader_parameter(&"own_add", HourLight.NIGHT_SKY * l.night)
		_sky.set_shader_parameter(&"own_flat", _vec(l.env_up))
		_sky.set_shader_parameter(&"open_sky", 0.0 if court else 1.0)
		_sky.set_shader_parameter(&"own", l.env_i)
		_sky.set_shader_parameter(&"violet", HourLight.SHADE * l.fill if l.fill > 0.0 else Vector3.ONE)
		_sky.set_shader_parameter(&"shut", 0.4 + 0.22 * (1.0 - l.night))
	_env.ambient_light_energy = k


## The grade as a table of colours. The first is made here and now; while evening falls a new one is made beside the game.
func _grade(at_once: bool) -> void:
	var l := light
	_corners.set_shader_parameter(&"depth", l.vignette)
	var rest := Vector3(l.saturation, l.contrast, l.lift * 4.0)
	if l.tint.distance_to(_film_tint) + rest.distance_to(_film_rest) < (0.0005 if at_once else 0.015) or (_film_job >= 0 and not at_once):
		return
	if _film_job >= 0:
		WorkerThreadPool.wait_for_task_completion(_film_job)
		_film_job = -1
	_film_tint = l.tint
	_film_rest = rest
	if at_once:
		var made := film(l.tint, l.saturation, l.contrast, l.lift)
		if _film.get_width() == LUT:
			_film.update(made)
		else:
			_film.create(Image.FORMAT_RGB8, LUT, LUT, LUT, false, made)
			_env.adjustment_color_correction = _film
	else:
		_film_job = WorkerThreadPool.add_task(func() -> void: _film_made = film(_film_tint, _film_rest.x, _film_rest.y, _film_rest.z / 4.0))


## The grade of every colour, a slice for each step of blue. A place in the table stands for the middle of its cell.
static func film(tint: Vector3, sat: float, contrast: float, lift: float) -> Array[Image]:
	var out: Array[Image] = []
	for b in LUT:
		var bytes := PackedByteArray()
		bytes.resize(LUT * LUT * 3)
		var i := 0
		for g in LUT:
			for r in LUT:
				var c := HourLight.graded(Vector3(r + 0.5, g + 0.5, b + 0.5) / LUT, tint, sat, contrast, lift) * 255.0
				bytes[i] = roundi(c.x)
				bytes[i + 1] = roundi(c.y)
				bytes[i + 2] = roundi(c.z)
				i += 3
		out.append(Image.create_from_data(LUT, LUT, false, Image.FORMAT_RGB8, bytes))
	return out


## The nine hundred stars of engine/sky-dusk.ts, at the same places, as one shape.
static func _night_sky() -> MeshInstance3D:
	var s := [0x6d2b79f5]
	var random := func() -> float:
		var x: int = s[0]
		x = ((x ^ (x >> 15)) * (1 | x)) & 0xffffffff
		x = ((x + (((x ^ (x >> 7)) * (61 | x)) & 0xffffffff)) & 0xffffffff) ^ x
		s[0] = x
		return float(x ^ (x >> 14)) / 4294967296.0
	var river := Vector3(0.72, 0.38, -0.58).normalized()
	var at := PackedVector3Array()
	var corner := PackedVector2Array()
	var beat := PackedVector2Array()
	var tint := PackedFloat32Array()
	var order := PackedInt32Array()
	for i in 900:
		var a: float = random.call() * TAU
		var y: float = random.call() * 2.0 - 1.0
		var v := Vector3(cos(a) * sqrt(1.0 - y * y), y, sin(a) * sqrt(1.0 - y * y))
		if i % 2:
			v = (v - river * v.dot(river) * (0.75 + random.call() * 0.25)).normalized()
		v.y = absf(v.y) * 0.94 + 0.06
		v = v.normalized()
		var bright := pow(random.call(), 4.0)
		var warm: float = random.call()
		var c := Color("ffd6a0" if warm > 0.86 else ("dfe8ff" if warm > 0.45 else "aec4ff")).srgb_to_linear() * (0.3 + bright * 1.5)
		var phase: float = random.call() * TAU
		for q: Vector2 in [Vector2(0, 0), Vector2(1, 0), Vector2(1, 1), Vector2(0, 1)]:
			at.append(v)
			corner.append(q)
			beat.append(Vector2(1.3 + bright * 2.6, phase))
			tint.append_array([c.r, c.g, c.b, 1.0])
		for k: int in [0, 1, 2, 0, 2, 3]:
			order.append(i * 4 + k)
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = at
	arrays[Mesh.ARRAY_TEX_UV] = corner
	arrays[Mesh.ARRAY_TEX_UV2] = beat
	arrays[Mesh.ARRAY_CUSTOM0] = tint
	arrays[Mesh.ARRAY_INDEX] = order
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays, [], {}, Mesh.ARRAY_CUSTOM_RGBA_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT)
	mesh.custom_aabb = AABB(Vector3.ONE * -4000.0, Vector3.ONE * 8000.0)
	var n := MeshInstance3D.new()
	n.name = "Stars"
	n.mesh = mesh
	n.material_override = Look.material("stars", {"clouds": "clouds.png"})
	n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	n.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	return n


static func _vec(c: Color) -> Vector3:
	return Vector3(c.r, c.g, c.b)
