class_name FoeBody
extends Node3D
## A common foe's body: the shared pieces of its kind, moved by hand. When the real figures land (scripts/core/figure.gd)
## the figure is worn instead, and only the lean of the whole body is used.

const FIGURES := "res://scripts/core/figure.gd"
const SEEN := 95.0
const FLASH := 0.09

var family := "folk"
var _parts: Array[MeshInstance3D] = []
var _hang: PackedVector3Array = []
var _step := 0.0
var _lit := 0.0
var _own := 0.0 ## so that no two of a kind move together


static func make(kind: String, height: float) -> FoeBody:
	var b := FoeBody.new()
	b.family = FoeShapes.look(kind).family
	b._own = randf() * TAU
	if ResourceLoader.exists(FIGURES):
		b.family = "figure"
		b.add_child((load(FIGURES) as GDScript).call("make", kind, {}))
		return b
	b.scale = Vector3.ONE * (height / FoeShapes.tall(kind))
	for p: Array in FoeShapes.pieces(kind):
		var m := MeshInstance3D.new()
		m.mesh = p[0]
		m.position = p[1]
		m.visibility_range_end = SEEN
		# the trunk's shadow is enough
		m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if b._parts.is_empty() else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		b.add_child(m)
		b._parts.append(m)
		b._hang.append(p[1])
	return b


## The light on it as a blow lands.
func flash() -> void:
	_lit = FLASH
	for p in _parts:
		p.material_overlay = FoeShapes.flash()


## `k` is how far the state has gone, 0 to 1; `speed` in m/s; `how` the blow's own pose word from the table.
func pose(state: int, k: float, speed: float, dt: float, how := "", calm := WildMind.IDLE) -> void:
	if _lit > 0.0:
		_lit -= dt
		if _lit <= 0.0:
			for p in _parts:
				p.material_overlay = null
	_step = fmod(_step + dt * (1.2 + speed * 2.6), TAU * 8.0)
	var lean := 0.0
	var roll := 0.0
	var low := 0.0
	match state:
		Foe.TELL: lean = -0.2 * k
		Foe.STRIKE: lean = 0.3 * sin(minf(k * 1.4, 1.0) * PI * 0.5)
		Foe.RECOVER: lean = 0.3 * (1.0 - k)
		Foe.STAGGER:
			lean = -0.35 * (1.0 - k)
			roll = sin(k * 22.0) * 0.1 * (1.0 - k)
		Foe.DEAD: low = minf(1.0, k)
	match family:
		"beast": _beast(state, k, speed, how, calm, low, lean, roll)
		"spider": _spider(state, k, speed, low, lean, roll)
		"bat": _bat(state, k, low, lean, roll)
		"ooze": _ooze(state, k, speed, low)
		"ghost": _ghost(state, k, how, low, lean, roll)
		"figure": rotation = Vector3(lean - PI / 2 * low, 0, roll)
		_: _folk(state, k, speed, how, low, lean, roll)


func _folk(state: int, k: float, speed: float, how: String, low: float, lean: float, roll: float) -> void:
	var swing := sin(_step * 2.0) * minf(0.75, speed * 0.22)
	rotation = Vector3(lean - PI / 2 * low, 0, roll)
	position.y = absf(cos(_step * 2.0)) * minf(0.05, speed * 0.015) + 0.16 * low
	var right := swing * 0.7 + sin(_step + _own) * 0.04
	var left := -swing * 0.7
	match state:
		Foe.TELL:
			if how == "cast":
				right = -2.3 * k
				left = -2.0 * k
			elif how == "charge":
				right = -3.0 * k
				left = -2.6 * k
			else:
				right = lerpf(0.0, -2.5, minf(1.0, k * 1.6))
				left = 0.4 * k
		Foe.STRIKE:
			var q := minf(1.0, k * 2.2)
			right = lerpf(-2.5, -0.5, q)
			left = lerpf(-2.4, -0.7, q) if how in ["cast", "charge"] else 0.5
		Foe.RECOVER:
			right = lerpf(-0.5, 0.0, k)
		Foe.CHASE:
			right -= 0.55
			left -= 0.35
	_parts[1].rotation.x = right
	_parts[2].rotation.x = left
	_parts[3].rotation.x = -swing
	_parts[4].rotation.x = swing


func _beast(state: int, k: float, speed: float, how: String, calm: int, low: float, lean: float, roll: float) -> void:
	var fast := speed > 3.5
	var amp := minf(0.8, speed * 0.2)
	var a := sin(_step * (1.6 if fast else 2.4))
	var b := sin(_step * 1.6 + 0.9) if fast else -a
	var drop := 0.0
	var head := 0.0
	var tip := 0.0
	match state:
		Foe.TELL:
			if how == "rear" or how == "roar":
				tip = -0.75 * k
			else:
				drop = -0.14 * k
				tip = 0.12 * k
				head = -0.35 * k
		Foe.STRIKE:
			tip = -0.28 * sin(k * PI)
			head = 0.3
			drop = 0.22 * sin(k * PI)
		Foe.STAGGER: tip = lean * 0.6
		Foe.CHASE: head = 0.12
		Foe.IDLE:
			match calm:
				WildMind.GRAZE, WildMind.FEED: head = 1.25 + sin(_step * 2.2 + _own) * 0.07
				WildMind.ALERT: head = -0.3
				WildMind.REST: drop = -0.22
				_: head = sin(_step * 0.6 + _own) * 0.1
	rotation = Vector3(tip, 0, roll + PI / 2 * low)
	position.y = drop + (absf(a) * 0.12 * minf(1.0, speed * 0.2) if fast else 0.0) + 0.2 * low
	_parts[1].rotation.x = head
	_parts[2].rotation.x = a * amp
	_parts[3].rotation.x = (a if fast else -a) * amp
	_parts[4].rotation.x = -b * amp if fast else -a * amp
	_parts[5].rotation.x = -b * amp if fast else a * amp


func _spider(state: int, k: float, speed: float, low: float, lean: float, roll: float) -> void:
	rotation = Vector3(lean * 1.4, 0, roll + PI * low)
	position.y = 0.75 * low + (-0.12 * k if state == Foe.TELL else 0.0)
	var amp := minf(0.45, speed * 0.12)
	for i in 4:
		var p := _parts[2 + i]
		p.rotation.y = sin(_step * 3.0 + i * PI) * amp
		p.rotation.x = -0.7 * k if state == Foe.TELL and i == 3 else 0.0
		p.scale = Vector3.ONE * (1.0 - 0.35 * low)


func _bat(state: int, k: float, low: float, lean: float, roll: float) -> void:
	var beat := sin(_step * 6.0 + _own) * 0.7
	if state == Foe.TELL:
		beat = -0.9 * k
	rotation = Vector3(lean * 1.5, 0, roll)
	position.y = (sin(_step * 1.3 + _own) * 0.15 - (0.55 * sin(k * PI) if state == Foe.STRIKE else 0.0)) * (1.0 - low) - 1.35 * low * scale.y
	_parts[1].rotation.z = beat * (1.0 - low)
	_parts[2].rotation.z = -beat * (1.0 - low)


func _ooze(state: int, k: float, speed: float, low: float) -> void:
	var s := 1.0 + sin(_step * 1.4 + _own) * (0.05 + minf(0.08, speed * 0.04))
	if state == Foe.TELL:
		s = 1.0 - 0.35 * k
	elif state == Foe.STRIKE:
		s = 1.0 + 0.45 * sin(k * PI)
	s = maxf(0.12, s * (1.0 - 0.88 * low))
	_parts[0].scale = Vector3(1.0 / sqrt(s), s, 1.0 / sqrt(s))


func _ghost(state: int, k: float, how: String, low: float, lean: float, roll: float) -> void:
	rotation = Vector3(lean, 0, roll)
	position.y = 0.12 + sin(_step * 0.9 + _own) * 0.08 - low * 1.5 * scale.y
	var reach := -0.5 + sin(_step * 0.7 + _own) * 0.12
	if state == Foe.TELL:
		reach = lerpf(-0.5, -2.8 if how == "cast" else -2.2, k)
	elif state == Foe.STRIKE:
		reach = lerpf(-2.6, -1.0, minf(1.0, k * 2.0))
	_parts[1].rotation.x = reach
	_parts[2].rotation.x = reach
