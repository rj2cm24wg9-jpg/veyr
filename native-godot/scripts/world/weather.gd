class_name Weather
extends Node3D
## Rain, storm, mist and snow over the hero, coming in slowly. The rules are in WeatherRules; this draws them: drops and
## flakes that follow the camera, ground that gets wet and dries, a wind the trees lean with, lightning and its thunder.

const FRONT := 9.0 ## seconds for a change to come in
const SOAK := 5.0
const DRY := 80.0
const TELL_EVERY := 45.0

## what the sky is doing now, eased
var now := {"cloud": 0.0, "precip": 0.0, "storm": 0.0, "fog": 0.0, "wind": 0.25}
var wet := 0.0
var snow := 0.0 ## how white the ground is
var cold := false

var _seed := WeatherRules.seed_of("solo")
var _held := ""
var _rain: GPUParticles3D
var _flakes: GPUParticles3D
var _rings: GPUParticles3D
var _fall: ParticleProcessMaterial
var _drift: ParticleProcessMaterial
var _said := 0.0
var _next := 8.0
var _rolling: Array[Vector2] = [] ## thunder on its way: seconds left, how near
var _told := {"wet": -1.0, "snow": -1.0, "wind": -1.0}


func _ready() -> void:
	_fall = _process_of(Vector3(24, 1, 24), 24.0, 30.0)
	_rain = _particles(1500, 0.75, _fall, _streak(), AABB(Vector3(-26, -26, -26), Vector3(52, 40, 52)))
	_drift = _process_of(Vector3(18, 6, 18), 1.6, 2.6)
	_drift.turbulence_enabled = true
	_drift.turbulence_noise_strength = 0.8
	_drift.turbulence_noise_scale = 3.0
	_drift.turbulence_influence_min = 0.02
	_drift.turbulence_influence_max = 0.08
	_flakes = _particles(1300, 6.0, _drift, _flake(), AABB(Vector3(-24, -20, -24), Vector3(48, 34, 48)))
	var ring := _process_of(Vector3(11, 0.01, 11), 0.0, 0.0)
	ring.scale_curve = _grow()
	_rings = _particles(260, 0.4, ring, _ring(), AABB(Vector3(-13, -1, -13), Vector3(26, 2, 26)))
	Events.zone_entered.connect(func(_z: String) -> void: settle())
	Tick.add(self, 10.0)


# ------------------------------------------------------------------ what the sky does

## The weather the rules give this moment.
func target() -> Dictionary:
	if _held:
		return GameData.table("world").skies[_held]
	return WeatherRules.at(_seed, _hours(), _land())


func _hours() -> float:
	return Game.day * 24.0 + Game.hour


func _land() -> Dictionary:
	var c: Dictionary = GameData.table("world").climate
	return c.get(Game.zone, {"wet": 0.0, "storm": 0.0, "fog": 0.0, "wind": 0.1})


## Holds one kind of sky: clear, overcast, rain, storm, fog or snow. "" lets it go its own way again.
func turn(kind: String, at_once := true) -> void:
	_held = kind
	if at_once:
		settle()


## Everything at once, for a land just entered: nobody watched the front come in.
func settle() -> void:
	now = target().duplicate()
	cold = _freezing()
	wet = now.precip if not cold else 0.0
	snow = now.precip if cold else 0.0
	var kind := WeatherRules.label(now, cold)
	if kind != Game.weather:
		Game.weather = kind
		Events.weather_changed.emit(kind)
	_show()


func _freezing() -> bool:
	return _held == "snow" or (_held == "" and WeatherRules.freezing(_seed, _hours(), _land()))


func think(dt: float) -> void:
	if get_tree().paused:
		return
	var to := target()
	var k := 1.0 - exp(-dt / FRONT)
	for part: String in now:
		now[part] += (float(to[part]) - float(now[part])) * k
	# what falls turns to snow or rain only while little of it is falling
	if now.precip < 0.1:
		cold = _freezing()
	var falling: float = now.precip
	wet = _toward(wet, 0.0 if cold else falling, dt)
	snow = _toward(snow, falling if cold else 0.0, dt * (0.25 if cold else 1.0))
	_said += dt
	var kind := WeatherRules.label(now, cold)
	if kind != Game.weather:
		var words := WeatherRules.line(Game.weather, kind)
		Game.weather = kind
		Events.weather_changed.emit(kind)
		if words and _said >= TELL_EVERY:
			_said = 0.0
			Game.say(words)
	_storm(dt)
	_show()


func _toward(from: float, to: float, dt: float) -> float:
	return lerpf(from, to, 1.0 - exp(-dt / (SOAK if to > from else DRY)))


func _storm(dt: float) -> void:
	for i in range(_rolling.size() - 1, -1, -1):
		_rolling[i].x -= dt
		if _rolling[i].x <= 0.0:
			Events.thunder.emit(_rolling[i].y)
			if _rolling[i].y > 0.7:
				Pad.rumble(0.25, 0.0, 0.5)
			_rolling.remove_at(i)
	if now.storm < 0.25:
		return
	_next -= dt
	if _next <= 0.0:
		_next = WeatherRules.lightning_gap(now.storm, randf())
		strike(randf())


## One stroke. The light first, then the thunder: a near one is on you at once, a far one takes three seconds.
func strike(near: float) -> void:
	var sky := _daylight()
	if sky:
		sky.flash = 0.45 + 0.55 * near
	Events.lightning.emit(near)
	_rolling.append(Vector2(lerpf(3.2, 0.4, near), near))


# ------------------------------------------------------------------ how it looks

func _daylight() -> Daylight:
	return get_parent().systems.get("daylight") as Daylight if get_parent() is Main else null


func _show() -> void:
	var sky := _daylight()
	if sky:
		sky.sky_now = now
	var hard: float = clampf((float(now.precip) - 0.04) / 0.96, 0.0, 1.0)
	_pour(_rain, 0.0 if cold else hard)
	_pour(_rings, 0.0 if cold else hard)
	_pour(_flakes, hard if cold else 0.0)
	var blow: float = now.wind
	_fall.direction = Vector3(0.34 * blow, -1.0, 0.2 * blow).normalized()
	_drift.direction = Vector3(1.1 * blow, -1.0, 0.6 * blow).normalized()
	# the paint is told in steps, so a wet field costs nothing while nothing changes
	if absf(blow - _told.wind) > 0.02:
		_told.wind = blow
		Sway.tell(&"wind", blow)
	if absf(wet - _told.wet) > 0.03 or absf(snow - _told.snow) > 0.03:
		_told.wet = wet
		_told.snow = snow
		Sway.tell(&"wet", wet)
		Sway.tell(&"snow", snow)
		for key: Array in Kit._mats:
			if key[1] > 0.0:
				continue
			var m: StandardMaterial3D = Kit._mats[key]
			var full: float = 0.5 if m.metallic > 0.0 else 0.92
			m.roughness = lerpf(full, 0.42, wet * 0.8)
			m.albedo_color = (key[0] as Color).darkened(0.26 * wet).lerp(Color("bfc3d2"), snow * 0.62)


func _pour(p: GPUParticles3D, share: float) -> void:
	var on := share > 0.01
	if p.emitting != on:
		p.emitting = on
	if on:
		p.amount_ratio = share


func _process(_dt: float) -> void:
	var cam := get_viewport().get_camera_3d()
	if cam == null or not (_rain.emitting or _flakes.emitting):
		return
	var ahead := -cam.global_basis.z
	ahead.y = 0.0
	var at := cam.global_position + ahead.normalized() * 9.0
	_rain.global_position = at + Vector3(0, 11, 0)
	_flakes.global_position = at + Vector3(0, 6, 0)
	_rings.global_position = Vector3(at.x, Game.hero.global_position.y + 0.04 if Game.hero else 0.0, at.z)


func _process_of(room: Vector3, slow: float, fast: float) -> ParticleProcessMaterial:
	var m := ParticleProcessMaterial.new()
	m.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_BOX
	m.emission_box_extents = room
	m.direction = Vector3.DOWN
	m.spread = 2.0
	m.gravity = Vector3.ZERO
	m.initial_velocity_min = slow
	m.initial_velocity_max = fast
	return m


func _particles(n: int, life: float, how: ParticleProcessMaterial, what: Mesh, room: AABB) -> GPUParticles3D:
	var p := GPUParticles3D.new()
	p.amount = n
	p.lifetime = life
	p.process_material = how
	p.draw_pass_1 = what
	p.visibility_aabb = room
	p.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	p.emitting = false
	if n == 1500:
		p.transform_align = GPUParticles3D.TRANSFORM_ALIGN_Z_BILLBOARD_Y_TO_VELOCITY
	add_child(p)
	return p


static func _mist(color: Color) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.albedo_color = color
	# nothing right before the eyes: it would be a bar across the picture
	m.distance_fade_mode = BaseMaterial3D.DISTANCE_FADE_PIXEL_ALPHA
	m.distance_fade_min_distance = 1.5
	m.distance_fade_max_distance = 6.0
	return m


static func _streak() -> QuadMesh:
	var q := QuadMesh.new()
	q.size = Vector2(0.014, 0.75)
	q.material = _mist(Color(0.72, 0.76, 0.86, 0.3))
	return q


static func _flake() -> QuadMesh:
	var q := QuadMesh.new()
	q.size = Vector2(0.055, 0.055)
	var m := _mist(Color(0.88, 0.89, 0.95, 0.85))
	m.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES
	m.albedo_texture = _dot([Color.WHITE, Color.WHITE, Color(1, 1, 1, 0)], [0.0, 0.5, 1.0])
	q.material = m
	return q


static func _ring() -> PlaneMesh:
	var q := PlaneMesh.new()
	q.size = Vector2(0.2, 0.2)
	var m := _mist(Color(0.75, 0.8, 0.9, 0.22))
	m.albedo_texture = _dot([Color(1, 1, 1, 0), Color(1, 1, 1, 0), Color.WHITE, Color(1, 1, 1, 0)], [0.0, 0.62, 0.8, 1.0])
	q.material = m
	return q


static func _dot(colors: Array[Color], places: Array[float]) -> GradientTexture2D:
	var g := Gradient.new()
	g.colors = PackedColorArray(colors)
	g.offsets = PackedFloat32Array(places)
	var t := GradientTexture2D.new()
	t.gradient = g
	t.width = 32
	t.height = 32
	t.fill = GradientTexture2D.FILL_RADIAL
	t.fill_from = Vector2(0.5, 0.5)
	t.fill_to = Vector2(1.0, 0.5)
	return t


static func _grow() -> CurveTexture:
	var c := Curve.new()
	c.add_point(Vector2(0, 0.1))
	c.add_point(Vector2(0.75, 1.0))
	c.add_point(Vector2(1, 0.0))
	var t := CurveTexture.new()
	t.curve = c
	return t
