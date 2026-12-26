class_name Weather
extends Node3D
## The sky over the hero: rain, storm, mist and snow that come in slowly, the ground that soaks and dries, the wind the woods
## lean with, and lightning. What the sky does is WeatherRules'; the light under it is PaintedDusk's; the drops are placed by
## the graphics card (shaders/look/falling.gdshader). Here are only the numbers they go by.

const FRONT := 9.0 ## seconds (time constants) for a change of weather, for the ground to soak and to dry
const SOAK := 5.0
const DRY := 80.0
const SETTLE := 25.0 ## and for snow to settle, to thaw, to wash off in rain, and to fade in a hard frost
const THAW := 90.0
const WASH := 15.0
const FROST := 900.0
const TELL_EVERY := 45.0
const JUMP := 0.6 ## hours gone at once: the front has arrived unseen
const WRAP := 1e4
const FAR := 150.0 ## metres to the curtains of a front
## The most of each at once (look/falling.ts, FALLING): the browser game's Medium, High and Ultra.
const MOST := {"performance": [1500, 160, 880], "balanced": [4200, 520, 2240], "quality": [4500, 800, 3600]}
const TRUNK := 26
const BRANCHES := 5
const TWIG := 7

var main: Main
## What the sky is doing now, eased.
var now := {"cloud": 0.0, "precip": 0.0, "storm": 0.0, "fog": 0.0, "wind": 0.25}
var wet := 0.0
var lying := 0.0 ## snow on the ground
var cold := false ## what falls is snow
var kind := "clear"
var open := true ## the hero is under the sky

var _seed := WeatherRules.seed_of("solo") # as the browser game's own journeys; whoever shares the clock shares the sky
var _held := ""
var _hours := -1.0
var _said := TELL_EVERY
var _rain: MultiMeshInstance3D
var _hits: MultiMeshInstance3D
var _snow: MultiMeshInstance3D
var _front: MeshInstance3D
var _bolt: MeshInstance3D
var _lens := ColorRect.new()
var _run := Vector4.ZERO
var _drift := Vector2.ZERO
var _shelf := 0.0
var _since := 99.0 ## seconds since the last stroke
var _toward := Vector3.UP
var _shown := 0 ## the first pictures, behind the curtain, draw all of it once


func _ready() -> void:
	main = get_parent() as Main
	_rain = _layer(0, _card(true))
	_hits = _layer(1, _card(false))
	_snow = _layer(2, _card(false))
	_front = MeshInstance3D.new()
	var ring := CylinderMesh.new()
	ring.top_radius = FAR
	ring.bottom_radius = FAR
	ring.height = FAR * 1.1
	ring.radial_segments = 40
	ring.rings = 0
	ring.cap_top = false
	ring.cap_bottom = false
	_front.mesh = _lifted(ring, FAR * 0.38)
	_front.material_override = Look.material("front")
	_bolt = MeshInstance3D.new()
	_bolt.mesh = _forked(Vector3.ZERO, 0.0, 200.0)
	_bolt.material_override = Look.material("bolt")
	for m: GeometryInstance3D in [_front, _bolt]:
		_always(m)
	(_front.material_override as Material).render_priority = -1
	var over := CanvasLayer.new()
	over.layer = 0
	_lens.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_lens.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_lens.color = Color("dfe6ff", 0.0)
	over.add_child(_lens)
	add_child(over)
	_fit()
	Settings.changed.connect(func(id: String) -> void:
		if id == "preset":
			_fit())
	Sound.lightning.connect(strike)
	settle()
	Tick.add(self, 10.0)


func _exit_tree() -> void:
	PaintedDusk.weather = {}
	PaintedDusk.flash = 0.0
	RenderingServer.global_shader_parameter_set(&"sky_fall", Vector4(0, 0, 0, 0.25))
	RenderingServer.global_shader_parameter_set(&"sky_mist", Vector4.ZERO)
	RenderingServer.global_shader_parameter_set(&"sky_bolt", Vector4(0, 1, 0, 0))


# ------------------------------------------------------------------ what the sky does

## The weather the rules give this moment.
func target() -> Dictionary:
	if _held:
		return GameData.table("world").skies[_held]
	return WeatherRules.at(_seed, _clock(), _land())


func _clock() -> float:
	return Game.day * 24.0 + Game.hour


func _land() -> Dictionary:
	return GameData.table("world").climate.get(Game.zone, {"wet": 0.0, "storm": 0.0, "fog": 0.0, "wind": 0.1})


func _freezing() -> bool:
	return _held == "snow" or (_held == "" and WeatherRules.freezing(_seed, _clock(), _land()))


## Holds one kind of sky: clear, overcast, rain, storm, fog or snow. "" lets it go its own way again.
func turn(to: String, at_once := true) -> void:
	_held = to
	if at_once:
		settle()


## Everything at once, for a land just entered or a night slept away: nobody watched the front come in.
func settle() -> void:
	now = target().duplicate()
	cold = _freezing()
	wet = 0.0 if cold or now.precip <= 0.05 else minf(1.0, now.precip * 1.5)
	lying = minf(1.0, now.precip * 1.4) if cold and now.precip > 0.03 else 0.0
	_hours = _clock()
	_shelf = _gathering()
	PaintedDusk.cut = true
	_name(false)
	_show()


func think(dt: float) -> void:
	if get_tree().paused:
		return
	var hours := _clock()
	if absf(hours - _hours) > JUMP:
		settle()
	_hours = hours
	var to := target()
	var k := 1.0 - exp(-dt / FRONT)
	for part: String in now:
		now[part] += (float(to[part]) - float(now[part])) * k
	cold = _freezing()
	var rain: float = 0.0 if cold else now.precip
	wet = soaked(wet, rain, dt)
	lying = laid(lying, now.precip if cold else 0.0, cold, rain, dt)
	# a thaw leaves the earth running with meltwater
	if not cold and lying > 0.05:
		wet = maxf(wet, minf(0.75, lying))
	_said += dt
	_name(true)
	_show()


## How wet the ground is after `dt` seconds under `rain`: it soaks fast and dries slowly.
static func soaked(was: float, rain: float, dt: float) -> float:
	var to := minf(1.0, maxf(0.0, rain) * 1.5)
	return was + (to - was) * (1.0 - exp(-maxf(0.0, dt) / (SOAK if to > was else DRY)))


## How deep the snow lies: it builds while it falls, and keeps as long as it freezes.
static func laid(was: float, snow: float, frozen: bool, rain: float, dt: float) -> float:
	var fall := minf(1.0, maxf(0.0, snow) * 1.4)
	var rising := fall > 0.03
	if rising and fall <= was:
		return was
	var slow := SETTLE if rising else (WASH if rain > 0.05 else (FROST if frozen else THAW))
	return was + ((fall if rising else 0.0) - was) * (1.0 - exp(-maxf(0.0, dt) / slow))


func _name(aloud: bool) -> void:
	var is_ := WeatherRules.label(now, cold)
	if is_ == kind:
		return
	var words := WeatherRules.line(kind, is_)
	kind = is_
	Events.weather_changed.emit(kind)
	if aloud and words and open and _said >= TELL_EVERY and main and main.hud.screen == "":
		_said = 0.0
		main.hud.say(words)


## How bright a stroke is so long after it lands: it stutters, as real ones do.
static func stroke(t: float) -> float:
	if t < 0.0:
		return 0.0
	var v := exp(-t / 0.05)
	if t >= 0.11:
		v = maxf(v, 0.75 * exp(-(t - 0.11) / 0.05))
	if t >= 0.21:
		v = maxf(v, 0.95 * exp(-(t - 0.21) / 0.16))
	return 0.0 if v < 0.01 else v


## One stroke, two in three where the player looks. Its thunder is Sound's.
func strike() -> void:
	if not open:
		return
	Events.lightning.emit(randf())
	var eye := get_viewport().get_camera_3d()
	if eye == null:
		return
	var ahead := -eye.global_basis.z
	var way := atan2(ahead.x, ahead.z) + (randf() - 0.5) * 0.9 if randf() < 0.67 else randf() * TAU
	_bolt.mesh = _forked(eye.global_position, way, randf_range(170.0, 300.0))
	# toward the stroke, and well up: the cloud is what lights the land
	_toward = Vector3(sin(way), 0.62, cos(way)).normalized()
	_since = 0.0
	_lens.color.a = 0.22 + 0.18 * randf()


# ------------------------------------------------------------------ how it looks

func _show() -> void:
	PaintedDusk.weather = now
	var hard: float = now.precip if open else 0.0
	RenderingServer.global_shader_parameter_set(&"sky_fall", Vector4(wet if wet > 0.01 else 0.0, lying if lying > 0.01 else 0.0, hard if not cold else 0.0, now.wind))
	RenderingServer.global_shader_parameter_set(&"sky_mist", Vector4(clampf((now.fog - 0.08) * 1.35, 0.0, 1.0), _drift.x, _drift.y, 0.0))
	var from := Look.material("grass")
	var to := Look.material("falling")
	for what: StringName in [&"lie", &"lie_at"]:
		var v: Variant = from.get_shader_parameter(what)
		if v != null and v != to.get_shader_parameter(what):
			for m: MultiMeshInstance3D in [_rain, _hits, _snow]:
				(m.material_override as ShaderMaterial).set_shader_parameter(what, v)


func _process(dt: float) -> void:
	_since += dt
	var lit := stroke(_since)
	if lit > 0.0 or _bolt.visible:
		RenderingServer.global_shader_parameter_set(&"sky_bolt", Vector4(_toward.x, _toward.y, _toward.z, lit * 1.6))
		PaintedDusk.flash = maxf(0.0, 1.0 - _since * 3.2)
		_bolt.visible = lit > 0.0
	if _lens.color.a > 0.0:
		_lens.color.a = maxf(0.0, _lens.color.a - dt * 2.5)
	var eye := get_viewport().get_camera_3d()
	if eye == null:
		return
	open = _is_open(eye.global_position)
	var blow: float = now.wind
	var hard: float = now.precip if open and now.precip >= 0.02 else 0.0
	var most: Array = MOST[Settings.preset_name()]
	_pour(_rain, 0 if cold else int(most[0] * hard))
	_pour(_hits, most[1] if open and not cold and (hard > 0.0 or wet > 0.25) else 0)
	_pour(_snow, int(most[2] * hard) if cold else 0)
	_shelf += (_gathering() - _shelf) * (1.0 - exp(-dt / 3.0))
	_front.visible = open and (hard > 0.0 or _shelf > 0.02)
	if _shown < 12:
		_shown += 1
		for m: Node3D in [_rain, _hits, _snow, _front, _bolt]:
			m.visible = true
	_run = Vector4(fmod(_run.x + dt * (17.0 + blow * 7.0), WRAP), fmod(_run.y + dt * blow * 9.0, WRAP), fmod(_run.z + dt * (1.15 + blow * 0.5), WRAP), fmod(_run.w + dt * blow * 4.0, WRAP))
	_drift = Vector2(fmod(_drift.x + dt * (0.35 + blow * 1.6), 2048.0), fmod(_drift.y + dt * (0.14 + blow * 0.5), 2048.0))
	if _front.visible:
		_front.global_position = eye.global_position
		var f := _front.material_override as ShaderMaterial
		f.set_shader_parameter(&"shelf", _shelf)
		f.set_shader_parameter(&"snowy", 1.0 if cold else 0.0)
	var ahead := -eye.global_basis.z
	var focus := Vector2(eye.global_position.x, eye.global_position.z) + Vector2(ahead.x, ahead.z).normalized() * 7.0
	for m: MultiMeshInstance3D in [_rain, _hits, _snow]:
		if m.visible:
			m.global_position = eye.global_position
			var look := m.material_override as ShaderMaterial
			look.set_shader_parameter(&"run", _run)
			look.set_shader_parameter(&"focus", focus)


## How far a storm's shelf is up: heavy rain and a gale together.
func _gathering() -> float:
	return 0.0 if cold or not open else clampf((now.precip - 0.72) * 6.0, 0.0, 1.0) * clampf((now.wind - 0.45) * 4.0, 0.0, 1.0)


func _is_open(at: Vector3) -> bool:
	if main == null:
		return true
	return main.world != null and main.world.is_visible_in_tree() and not (main.world.site != null and main.world.site.is_below(at))


func _pour(m: MultiMeshInstance3D, n: int) -> void:
	m.visible = n > 0
	if n > 0 and m.multimesh.visible_instance_count != n:
		m.multimesh.visible_instance_count = n


func _fit() -> void:
	var most: Array = MOST[Settings.preset_name()]
	for i in 3:
		([_rain, _hits, _snow][i] as MultiMeshInstance3D).multimesh.instance_count = most[i]


func _layer(what: int, mesh: Mesh) -> MultiMeshInstance3D:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = mesh
	mm.custom_aabb = AABB(Vector3.ONE * -40.0, Vector3.ONE * 80.0)
	var m := MultiMeshInstance3D.new()
	m.multimesh = mm
	var look := Look.material("falling").duplicate() as ShaderMaterial
	look.set_shader_parameter(&"kind", what)
	look.render_priority = 5
	m.material_override = look
	_always(m)
	return m


func _always(m: GeometryInstance3D) -> void:
	m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	m.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	m.visible = false
	add_child(m)


## A thin upright card for each drop: x -1 to 1 across, y 0 to 1 up. A streak is one triangle, drawn out to a point behind.
static func _card(streak: bool) -> ArrayMesh:
	var uv: Array = [Vector2(-1, 0), Vector2(1, 0), Vector2(0, 1)] if streak else [Vector2(-1, 0), Vector2(1, 0), Vector2(1, 1), Vector2(-1, 0), Vector2(1, 1), Vector2(-1, 1)]
	var a := []
	a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = PackedVector3Array(uv.map(func(v: Vector2) -> Vector3: return Vector3(v.x, v.y, 0)))
	a[Mesh.ARRAY_TEX_UV] = PackedVector2Array(uv)
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
	return m


static func _lifted(from: PrimitiveMesh, up: float) -> ArrayMesh:
	var a := from.get_mesh_arrays()
	var at: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
	for i in at.size():
		at[i].y += up
	a[Mesh.ARRAY_VERTEX] = at
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
	return m


## A jagged trunk with its branches and the glow in the cloud, `far` metres off, `way` radians round from z.
static func _forked(eye: Vector3, way: float, far: float) -> ArrayMesh:
	var at := PackedVector3Array()
	var next := PackedFloat32Array()
	var uv := PackedVector2Array()
	var part := PackedVector2Array()
	var foot := eye + Vector3(sin(way), 0, cos(way)) * far
	var side := Vector3(cos(way), 0, -sin(way))
	var corner := func(p: Vector3, n: Vector3, across: float, wide: float, tip: float) -> void:
		at.append(p)
		next.append_array([n.x, n.y, n.z, 0.0])
		uv.append(Vector2(across, wide))
		part.append(Vector2(tip, 0))
	var step_ := func(a: Vector2, b: Vector2, wide: float, tip: float) -> void:
		var p := foot + side * a.x + Vector3.UP * a.y
		var q := foot + side * b.x + Vector3.UP * b.y
		# both ends are turned to the eye by the shader: the far end looks back along it
		for c: Array in [[p, q, -1.0], [p, q, 1.0], [q, q * 2.0 - p, 1.0], [p, q, -1.0], [q, q * 2.0 - p, 1.0], [q, q * 2.0 - p, -1.0]]:
			corner.call(c[0], c[1], c[2], wide, tip)
	var top := far * 0.62
	var long := (top + 14.0) / TRUNK
	var here := Vector2(0, top)
	var trunk: Array[Vector2] = [here]
	var lean := (randf() - 0.5) * 0.7
	for i in TRUNK:
		var there := here + Vector2(((randf() - 0.5) * 1.7 + lean) * long, -long * (0.7 + randf() * 0.6))
		step_.call(here, there, far * 0.0085 * (1.0 - 0.45 * i / TRUNK), 0.0)
		here = there
		if randf() < 0.3:
			lean = (randf() - 0.5) * 0.9
		trunk.append(here)
	for b in BRANCHES:
		here = trunk[2 + int(randf() * TRUNK * 0.65)]
		var to := -1.0 if randf() < 0.5 else 1.0
		var s := long * (0.55 + randf() * 0.5)
		for i in TWIG:
			var there := here + Vector2((to * (0.5 + randf() * 0.6) + (randf() - 0.5) * 0.9) * s, -s * (0.35 + randf() * 0.75))
			step_.call(here, there, far * 0.004 * (1.0 - 0.6 * i / TWIG), 0.25 + 0.75 * i / TWIG)
			here = there
	var wide := far * 0.85
	for c: Vector2 in [Vector2(-1, -1), Vector2(1, -1), Vector2(1, 1), Vector2(-1, -1), Vector2(1, 1), Vector2(-1, 1)]:
		corner.call(foot + Vector3.UP * top * 0.95, Vector3(c.x * wide * 1.3, c.y * wide * 0.66, 0), 0.0, wide, 2.0)
	var a := []
	a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = at
	a[Mesh.ARRAY_TEX_UV] = uv
	a[Mesh.ARRAY_TEX_UV2] = part
	a[Mesh.ARRAY_CUSTOM0] = next
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a, [], {}, Mesh.ARRAY_CUSTOM_RGBA_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT)
	m.custom_aabb = AABB(eye - Vector3.ONE * 700.0, Vector3.ONE * 1400.0)
	return m
