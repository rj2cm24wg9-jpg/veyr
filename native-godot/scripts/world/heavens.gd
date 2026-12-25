class_name Heavens
extends Node3D
## Sun, moon, sky, air, rain and lamps by the hour, the land and the weather, with the shipped game's own keys
## (web/src/game: updateLighting in Game.ts, look/daylight.ts, engine/sky-phase.ts). The colours are worked out ten times
## a second and the light that falls on the land is redrawn only then; nothing here runs every frame but the easing.

const DAYLIGHT: Array[Array] = [ # hour, sun, sky light, exposure stops, blue in the fill, violet in the shade
	[0.0, 30.0, 2.4, 0.0, 0.4, 1.25], [5.0, 15.0, 1.6, 0.0, 0.4, 1.5], [6.2, 1.5, 0.5, 0.6, 0.75, 1.75], [7.6, 1.3, 0.42, 0.75, 0.75, 1.7],
	[12.5, 1.2, 0.4, 0.75, 0.75, 1.4], [17.0, 1.3, 0.42, 0.75, 0.75, 1.8], [19.4, 1.5, 0.5, 0.6, 0.75, 1.8], [20.6, 15.0, 1.6, 0.0, 0.4, 1.6], [24.0, 30.0, 2.4, 0.0, 0.4, 1.25]]
const ROOMS := {"castle": [1.25, 0.9, 0.35], "keep": [1.5, 1.45, 1.25], "citadel": [1.3, 1.5, 1.15], "kennel": [1.1, 1.3, 0.95]}
const ROOM := [1.1, 1.0, 0.6]
const AIR := {"over": [0.006, 0.22, 0.05], "kingdom": [0.0048, 0.3, 0.035], "mire": [0.031, 0.84, 0.2], "keep": [0.018, 0.9, 0.12], "waste": [0.009, 0.72, 0.14]}
const MOON_KEY := Vector3(0.166, 0.67, 0.735)
const MOON_MONTH := 8
const SHADE := Color("6b5a8c")
const LAMPS := 10
const EVERY := 0.1
## Drops of rain in the mesh round the eye, by preset.
const DROPS := 1400

## "live" is the world's own; anything else holds that sky.
var held_weather := ""
## A scene's own hour, or below 0 for the world's.
var held_hour := -1.0
var now := Weather.clear()
var cold := false
var wet := 0.0
var snow := 0.0
## 0 by day, 1 when every window burns.
var lamps := 0.0
var open_sky := true

var _env := Environment.new()
var _sun := DirectionalLight3D.new()
var _paint := ShaderMaterial.new()
var _rain: MeshInstance3D
var _rain_paint := ShaderMaterial.new()
var _keys: Array = []
var _wait := 0.0
var _drift := 0.0
var _bolt := 8.0
var _flash := 0.0
var _said := "clear"
var _snap := true
var _seed := -1
var _seed_of := ""
var _lit: Array[OmniLight3D] = []
var _lit_as: Array[int] = []
var _lamp_t := 0.0
# what the light eases toward
var _at := {}
var _is := {}


func _ready() -> void:
	name = "Heavens"
	ZoneGlobals.ensure()
	_keys = GameData.rows("day_keys")
	_paint.shader = load("res://shaders/sky/heavens.gdshader")
	var sky := Sky.new()
	sky.sky_material = _paint
	sky.radiance_size = Sky.RADIANCE_SIZE_64
	sky.process_mode = Sky.PROCESS_MODE_INCREMENTAL
	_env.background_mode = Environment.BG_SKY
	_env.sky = sky
	_env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	_env.reflected_light_source = Environment.REFLECTION_SOURCE_SKY
	_env.tonemap_mode = Environment.TONE_MAPPER_ACES
	_env.tonemap_white = 16.0
	_env.fog_enabled = true
	_env.fog_mode = Environment.FOG_MODE_DEPTH
	_env.fog_depth_begin = 0.0
	_env.fog_depth_curve = 1.0
	_env.fog_sky_affect = 0.0
	_env.fog_density = 1.0
	_env.glow_enabled = true
	_env.glow_intensity = 0.35
	_env.glow_bloom = 0.0
	_env.glow_hdr_threshold = 1.1
	_env.ssao_radius = 0.8
	_env.ssao_intensity = 1.4
	var world := WorldEnvironment.new()
	world.environment = _env
	add_child(world)
	_sun.shadow_enabled = true
	_sun.shadow_blur = 1.2
	_sun.shadow_normal_bias = 1.5
	_sun.directional_shadow_blend_splits = true
	add_child(_sun)
	_make_rain()
	for i in LAMPS:
		var l := OmniLight3D.new()
		l.visible = false
		l.shadow_enabled = false
		l.distance_fade_enabled = true
		l.distance_fade_begin = 32.0
		l.distance_fade_length = 10.0
		l.omni_attenuation = 1.6
		add_child(l)
		_lit.append(l)
		_lit_as.append(-1)
	Settings.changed.connect(func(what: String) -> void:
		if what in ["preset", "brightness"]:
			_apply_preset())
	Land.arrived.connect(func(_zone: String) -> void: snap())
	_apply_preset()


func _apply_preset() -> void:
	var p := Settings.preset()
	_env.ssao_enabled = p.ssao
	_sun.directional_shadow_max_distance = p.shadow_far
	_sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS if p.shadow_splits == 4 else DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS


func _make_rain() -> void:
	var points := PackedVector3Array()
	var uvs := PackedVector2Array()
	var places := PackedColorArray()
	var turns := PackedInt32Array()
	var dice := RandomNumberGenerator.new()
	dice.seed = 11
	for i in DROPS:
		var home := Color(dice.randf(), dice.randf(), dice.randf(), dice.randf())
		for c: Vector2 in [Vector2(-1, -1), Vector2(1, -1), Vector2(1, 1), Vector2(-1, 1)]:
			points.append(Vector3(c.x, c.y, 0) * 0.5)
			uvs.append(c * 0.5 + Vector2(0.5, 0.5))
			places.append(home)
		for t: int in [0, 1, 2, 0, 2, 3]:
			turns.append(i * 4 + t)
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = points
	arrays[Mesh.ARRAY_TEX_UV] = uvs
	arrays[Mesh.ARRAY_COLOR] = places
	arrays[Mesh.ARRAY_INDEX] = turns
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	mesh.custom_aabb = AABB(Vector3(-1e4, -1e4, -1e4), Vector3(2e4, 2e4, 2e4))
	_rain_paint.shader = load("res://shaders/sky/rain.gdshader")
	mesh.surface_set_material(0, _rain_paint)
	_rain = MeshInstance3D.new()
	_rain.mesh = mesh
	_rain.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_rain.visible = false
	add_child(_rain)


## The next picture takes the new hour, land and weather at once.
func snap() -> void:
	_snap = true
	_wait = 0.0


func hour() -> float:
	return held_hour if held_hour >= 0.0 else Game.hour


func _process(dt: float) -> void:
	_wait -= dt
	_drift += dt * (0.008 + 0.02 * float(now["wind"]))
	if _wait <= 0.0:
		_weather(EVERY)
		_work_out()
		_wait = EVERY
		_show(1.0 if _snap else 1.0 - exp(-EVERY * 3.0))
		_snap = false
	_storm(dt)
	_lamp_t -= dt
	if _lamp_t <= 0.0:
		_lamp_t = 0.25
		_choose_lamps()
	_flicker()
	if Fighter.mine:
		var p := Fighter.mine.global_position
		ZoneGlobals.put(&"world_hero", Vector4(p.x, p.y, p.z, clampf(Fighter.mine.velocity_flat.length() / 6.0, 0.0, 1.0)))


# ------------------------------------------------------------------ weather

func _weather(dt: float) -> void:
	var to := Weather.clear()
	var climates: Dictionary = GameData.table("climate")
	var climate: Dictionary = climates.get(Land.zone, {})
	cold = held_weather == "snow" or climate.get("cold", false)
	if held_weather != "":
		to = Weather.fixed(held_weather)
	elif climate and not open_roof():
		var id := str(Game.world.get("id", "solo"))
		if id != _seed_of:
			_seed_of = id
			_seed = Weather.seed_of(id)
		var hours := Game.day * 24.0 + hour()
		to = Weather.at(_seed, hours, climate)
		cold = Weather.freezing(_seed, hours, climate)
	var k := 1.0 if _snap or held_weather != "" else 1.0 - exp(-dt / 9.0)
	for part in Weather.PARTS:
		now[part] = lerpf(now[part], to[part], k)
	var falls: float = now["precip"]
	# the ground soaks fast and dries slowly; snow lies as long as the cold holds
	var soak := 0.0 if cold else minf(1.0, falls * 1.5)
	wet = soak if _snap else wet + (soak - wet) * (1.0 - exp(-dt / (5.0 if soak > wet else 80.0)))
	var lies := minf(1.0, falls * 1.4) if cold else 0.0
	snow = lies if _snap else snow + (lies - snow) * (1.0 - exp(-dt / (40.0 if lies > snow else 25.0)))
	var word := Weather.label(now, cold)
	if word != _said:
		var told := Weather.line(_said, word)
		if told and not _snap and not Zones.def(Land.zone).get("indoor", false):
			Game.say(told)
		_said = word
	var out := open_sky
	_rain.visible = falls > 0.03 and out
	if _rain.visible:
		_rain_paint.set_shader_parameter("amount", falls)
		_rain_paint.set_shader_parameter("snow", 1.0 if cold else 0.0)
		_rain_paint.set_shader_parameter("slant", now["wind"])
	ZoneGlobals.put(&"world_wind", 0.3 + 1.6 * float(now["wind"]))
	ZoneGlobals.put(&"world_wet", wet)
	ZoneGlobals.put(&"world_snow", snow)
	ZoneGlobals.put(&"world_rain", 0.0 if cold else falls)


func open_roof() -> bool:
	return Zones.def(Land.zone).get("indoor", false) and not open_sky


func _storm(dt: float) -> void:
	_flash = maxf(0.0, _flash - dt * 3.0)
	if now["storm"] > 0.3:
		_bolt -= dt
		if _bolt <= 0.0:
			var s: float = now["storm"]
			_bolt = (14.0 - 8.0 * s) + randf() * (22.0 - 12.0 * s)
			Sound.thunder_in(0.4 + randf() * 2.8)
			if open_sky:
				_flash = 1.0
	if _flash > 0.0:
		_env.ambient_light_energy = 1.0 + _flash * (0.6 if Settings.part("shake") < 0.3 else 2.0)
	elif _env.ambient_light_energy != 1.0:
		_env.ambient_light_energy = 1.0


# ------------------------------------------------------------------ light

static func _ramp(x: float, a: float, b: float) -> float:
	var t := clampf((x - a) / (b - a), 0.0, 1.0)
	return t * t * (3.0 - 2.0 * t)


static func _hex(n: Variant) -> Color:
	return Color.hex(int(n) << 8 | 0xff).srgb_to_linear()


static func _v(c: Color) -> Vector3:
	return Vector3(c.r, c.g, c.b)


func _work_out() -> void:
	var h := hour()
	var def := Zones.def(Land.zone)
	var indoor: bool = def.get("indoor", false)
	var here := Fighter.mine.global_position if Fighter.mine else Vector3.ZERO
	var roof: float = Land.data.cover_at(here.x, here.z) if indoor and Land.data else 0.0
	open_sky = not indoor or (Land.zone != "castle" and Land.zone in ["keep", "citadel"] and (roof <= 0.0 or roof >= 10.0))
	var i := 0
	while i < _keys.size() - 2 and _keys[i + 1]["h"] <= h:
		i += 1
	var a: Dictionary = _keys[i]
	var b: Dictionary = _keys[i + 1]
	var t := clampf((h - float(a["h"])) / (float(b["h"]) - float(a["h"])), 0.0, 1.0)
	var el := lerpf(a["el"], b["el"], t)
	var day := clampf((el + 4.0) / 14.0, 0.0, 1.0)
	var azi := (h - 6.0) / 14.0 * PI
	var dir := Vector3(cos(azi) * cos(deg_to_rad(el)), sin(deg_to_rad(el)), -sin(azi) * cos(deg_to_rad(el)) - 0.25).normalized()
	var drawn := dir
	var sun := _hex(a["sun"]).lerp(_hex(b["sun"]), t)
	var sun_i := lerpf(a["si"], b["si"], t)
	var up := _hex(a["hs"]).lerp(_hex(b["hs"]), t)
	var down := _hex(a["hg"]).lerp(_hex(b["hg"]), t)
	var fill_i := lerpf(a["hi"], b["hi"], t)
	var zen := _hex(a["zen"]).lerp(_hex(b["zen"]), t)
	var hor := _hex(a["hor"]).lerp(_hex(b["hor"]), t)
	var air := _hex(a["fog"]).lerp(_hex(b["fog"]), t)
	var ex := lerpf(a["ex"], b["ex"], t)
	var profile: Array = AIR.get(Land.zone, AIR["over"])
	var density: float = profile[0]
	var violet := 0.0
	if indoor and open_sky:
		sun = _hex(0xc8d0dc)
		sun_i = (0.45 + 0.4 * day) * 1.5
		up = _hex(0x9aa4b4)
		down = _hex(0x2a2a30)
		fill_i = (0.7 + 0.3 * day) * 1.45
		zen = _hex(0x3a4250)
		hor = _hex(0x6a7280)
		air = _hex(0x3a4048)
		density = 0.02
		ex = 0.95 * pow(2.0, float((ROOMS.get(Land.zone, ROOM) as Array)[2]))
		dir = Vector3(0.3, 0.9, -0.3).normalized()
	elif indoor:
		var court := Land.zone == "castle" and here.z > 101.0
		var room: Array = ROOMS.get(Land.zone, ROOM)
		sun = _hex(0xffc890 if court else 0xffb070)
		sun_i = (1.1 if court else 0.45) * float(room[0])
		up = _hex(0x9a8c7c)
		down = _hex(0x3a3028)
		fill_i = 0.6 * float(room[1])
		zen = _hex(0x3a3050)
		hor = _hex(0xb07a5a)
		air = _hex(0x4a3438 if court else 0x1e1814)
		density = 0.012 if court else 0.03
		ex = 0.95 * pow(2.0, float(room[2]))
		dir = Vector3(0.35, 0.9, -0.25).normalized()
	else:
		var deep := Land.zone == "over" and here.z > 62.0 or Land.zone == "hunt"
		if deep:
			density = 0.0105
			air = air.lerp(_hex(0x8a9068), 0.18 * day)
		var d := 0
		while d < DAYLIGHT.size() - 2 and DAYLIGHT[d + 1][0] <= h:
			d += 1
		var da: Array = DAYLIGHT[d]
		var db: Array = DAYLIGHT[d + 1]
		var dt := clampf((h - float(da[0])) / (float(db[0]) - float(da[0])), 0.0, 1.0)
		# the sun's own light dies as it sets, the moon's comes once that is gone, from higher than it is drawn
		if el > -3.5:
			sun_i *= _ramp(el, -3.5, 1.5)
		else:
			sun_i *= 1.0 - _ramp(el, -9.0, -3.5)
			dir = MOON_KEY.normalized()
		sun_i *= lerpf(da[1], db[1], dt)
		fill_i *= lerpf(da[2], db[2], dt)
		up = up.lerp(up * Color(0.86, 0.97, 1.2), lerpf(da[4], db[4], dt))
		violet = lerpf(da[5], db[5], dt)
		var ev := lerpf(da[3], db[3], dt) + (-0.42 if Land.zone == "kingdom" else 0.0) * day
		ex *= pow(2.0, ev)
		air *= pow(2.0, ev * -0.35)
	var own: Dictionary = Land.data.fog if Land.data else {}
	if own and not (indoor and open_sky):
		var its: Color = own["color"]
		if not indoor:
			its *= lerpf(0.28, 1.0, day)
		air = air.lerp(its, 1.0 if indoor else minf(1.0, float(profile[1]) + 0.18 * day))
		density = lerpf(own["density"], profile[0], float(profile[2]) * 0.35)
	var moon_turn := (floori(Game.day) + (1 if h >= 12.0 else 0) + 2) % MOON_MONTH / float(MOON_MONTH) * TAU
	var moon_lit := (1.0 - cos(moon_turn)) * 0.5
	var storm: float = now["storm"]
	var cover: float = 0.0 if indoor else now["cloud"]
	if not indoor:
		var k := _ramp(1.0 - day, 0.6, 1.0)
		sun_i *= 1.0 + k * (0.45 + 0.8 * moon_lit - 1.0)
		fill_i *= 1.0 + k * (0.8 + 0.25 * moon_lit - 1.0)
	var grey := _hex(0x8d959f).lerp(_hex(0x4b5159), storm) * (0.12 + 0.88 * day)
	if cover > 0.01:
		var k := cover * (0.45 + 0.55 * day)
		sun_i *= 1.0 - 0.62 * k
		sun = sun.lerp(_hex(0xcfd6de), k * 0.6)
		fill_i *= 1.0 - 0.2 * k - 0.1 * storm * day
		zen = zen.lerp(grey, cover * 0.85)
		hor = hor.lerp(grey, cover * 0.8)
		air = air.lerp(grey, minf(1.0, cover * (0.5 + 0.35 * storm)))
		ex *= 1.0 - 0.1 * k
	if open_sky and (now["fog"] > 0.01 or now["precip"] > 0.01):
		air = air.lerp(_hex(0x9aa2a8).lerp(_hex(0x646b74), storm) * (0.15 + 0.85 * day), minf(0.6, float(now["fog"]) * 0.6))
		density = maxf(density, minf(0.04, density * (1.0 + float(now["fog"]) * 2.4 + float(now["precip"]) * 0.7)))
	# how much of each part of the painted sky shows
	var night := 1.0 - day
	var morning := h < 12.0
	var clear_ := 1.0 - minf(1.0, cover * 1.3)
	var dusk := _ramp(night, 0.02, 0.35 if morning else 0.4) * (1.0 - _ramp(night, 0.68, 1.0))
	lamps = 1.0 if indoor else maxf(minf(night, _ramp(night, 0.45, 0.95)) if morning else _ramp(night, 0.25, 0.8), minf(0.5, _ramp(now["precip"], 0.05, 0.6) * 0.4 + storm * 0.15))
	var y := drawn.y
	var low := 1.0 - _ramp(y, 0.01, 0.15)
	var seen := 0.0 if indoor else clear_
	_paint.set_shader_parameter("disc", Vector4(0.026 + 0.05 * low, low, (1.0 - _ramp(y, 0.17, 0.24)) * _ramp(y, -0.095, -0.065) * seen, (1.0 - _ramp(y, 0.12, 0.26)) * _ramp(y, -0.13, -0.04) * seen))
	var high := sin(minf(1.2, asin(clampf(y, -1.0, 1.0)) * 2.0 + 0.18))
	var around := Vector2(drawn.x, drawn.z).normalized() * sqrt(maxf(0.0, 1.0 - high * high))
	_paint.set_shader_parameter("sun_at", Vector3(around.x, high, around.y))
	_paint.set_shader_parameter("sun_dir", drawn)
	_paint.set_shader_parameter("dome", 0.0 if indoor else _ramp(night, 0.02, 0.6 if morning else 0.62) * (1.0 - cover * 0.9))
	_paint.set_shader_parameter("dusk", dusk)
	_paint.set_shader_parameter("dawn", 1.0 if morning else 0.0)
	_paint.set_shader_parameter("moon", 0.0 if indoor else _ramp(night, 0.45, 0.9) * (1.0 - minf(1.0, cover * 0.9)))
	_paint.set_shader_parameter("stars", 0.0 if indoor else _ramp(night, 0.7 if morning else 0.55, 1.0 if morning else 0.95) * clear_)
	_paint.set_shader_parameter("phase", moon_turn)
	_paint.set_shader_parameter("cloud", cover)
	_paint.set_shader_parameter("drift", _drift)
	_paint.set_shader_parameter("deck_glow", Vector3(0.9, 0.34, 0.14) * dusk * (1.0 - storm * 0.8) * 0.5)
	# three spreads a lamp's light over pi and Godot does not
	var shade := SHADE.srgb_to_linear() * violet * 0.10
	_at = {"sun": sun, "sun_i": sun_i / PI, "up": up * (fill_i / PI) + shade + zen.lerp(hor, 0.5) * 0.10 * day, "down": down * (fill_i / PI) + shade * 0.8,
		"zen": zen, "hor": hor, "air": air, "ex": ex, "dir": dir, "dense": density, "grey": grey}


func _show(k: float) -> void:
	if _is.is_empty():
		_is = _at.duplicate()
	for key: String in _at:
		if key == "dir":
			_is[key] = (_is[key] as Vector3).lerp(_at[key], k).normalized()
		else:
			_is[key] = lerp(_is[key], _at[key], k)
	var dir: Vector3 = _is["dir"]
	_sun.light_color = (_is["sun"] as Color).linear_to_srgb()
	_sun.light_energy = _is["sun_i"]
	_sun.visible = _is["sun_i"] > 0.004
	_sun.basis = Basis.looking_at(-dir, Vector3.UP if absf(dir.y) < 0.98 else Vector3.RIGHT)
	_env.tonemap_exposure = float(_is["ex"]) * 0.926 * Settings.part("brightness")
	_env.fog_light_color = (_is["air"] as Color).linear_to_srgb()
	_env.fog_depth_end = 1.75 / maxf(0.0005, _is["dense"])
	_paint.set_shader_parameter("exposure", _is["ex"])
	_paint.set_shader_parameter("light_up", _v(_is["up"]))
	_paint.set_shader_parameter("light_down", _v(_is["down"]))
	_paint.set_shader_parameter("zenith", _v(_is["zen"]))
	_paint.set_shader_parameter("horizon", _v(_is["hor"]))
	_paint.set_shader_parameter("haze", _v(_is["air"]))
	_paint.set_shader_parameter("deck", _v(_is["grey"]))
	ZoneGlobals.put(&"world_sun", Vector4(dir.x, dir.y, dir.z, 0))
	var light: Color = (_is["sun"] as Color) * float(_is["sun_i"])
	ZoneGlobals.put(&"world_sun_color", Vector4(light.r, light.g, light.b, 1))
	var air: Color = _is["air"]
	ZoneGlobals.put(&"world_sky_low", Vector4(air.r, air.g, air.b, _is["dense"]))
	var zen: Color = _is["zen"]
	ZoneGlobals.put(&"world_sky_high", Vector4(zen.r, zen.g, zen.b, 1))
	ZoneGlobals.put(&"world_lamps", lamps)


# ------------------------------------------------------------------ lamps

## The few lamps nearest the eye burn for real; the rest are only painted bright.
func _choose_lamps() -> void:
	var eye := get_viewport().get_camera_3d()
	var all: Array = Land.data.lights if Land.data else []
	var near: Array = []
	if eye:
		var from := eye.global_position - eye.global_basis.z * 6.0
		for i in all.size():
			var d := from.distance_squared_to(all[i]["at"])
			if d < 1700.0 and (lamps > 0.02 or all[i].get("always", false)):
				near.append([d, i])
		near.sort_custom(func(a: Array, b: Array) -> bool: return a[0] < b[0])
		near.resize(mini(near.size(), LAMPS))
	var want := {}
	for n: Array in near:
		want[n[1]] = true
	for j in LAMPS:
		if _lit_as[j] >= 0 and not want.has(_lit_as[j]):
			_lit_as[j] = -1
			_lit[j].visible = false
		else:
			want.erase(_lit_as[j])
	for i: int in want:
		var j := _lit_as.find(-1)
		if j < 0:
			break
		_lit_as[j] = i
		_lit[j].global_position = all[i]["at"]
		_lit[j].light_color = (all[i]["color"] as Color).linear_to_srgb()
		_lit[j].omni_range = all[i]["reach"]
		_lit[j].visible = true
	var fires := PackedVector3Array()
	for j in LAMPS:
		if _lit_as[j] >= 0 and all[_lit_as[j]]["kind"] == "fire":
			fires.append(_lit[j].global_position)
	Sound.set_fires(fires)


func _flicker() -> void:
	if Land.data == null:
		return
	var t := Time.get_ticks_msec() * 0.001
	for j in LAMPS:
		if _lit_as[j] >= 0 and _lit_as[j] < Land.data.lights.size():
			var l: Dictionary = Land.data.lights[_lit_as[j]]
			var burn := lerpf(float(l["energy"]), float(l["night_energy"]), lamps) * (1.0 if l.get("always", false) else lamps)
			var shy := 0.09 if str(l.get("flicker", "")) == "fire" else 0.02
			_lit[j].light_energy = burn * (1.0 + shy * (sin(t * 11.0 + j * 2.1) + sin(t * 17.3 + j)))
