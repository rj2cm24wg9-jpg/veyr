class_name HeroFigure
extends Node3D
## The hero's body in plain shapes, moved by what the hero does: it walks, draws back, cuts, guards, rolls, casts and
## rides. It faces +Z, so its right hand is at -X. In first person only the hands and what they hold are drawn.

const CLOTH := Color("5a3438")
const TUNIC := Color("4d4a3a")
const SKIN := Color("c99a78")
const SWORN := [0.7, 1.2, 1.7, 2.4, PI]

var hero: Hero
var phase := 0.0
var right := HeroGear.new()
var left := HeroGear.new()
var eye_right := HeroGear.new()
var eye_left := HeroGear.new()

var _core: Node3D
var _chest: Node3D
var _head: Node3D
var _arm_r: Node3D
var _arm_l: Node3D
var _leg_r: Node3D
var _leg_l: Node3D
var _hands: Node3D
var _eye_r: Node3D
var _eye_l: Node3D
var _slashes: Array[MeshInstance3D] = []
var _slash: MeshInstance3D
var _slash_t := 0.0
var _slash_paint: StandardMaterial3D


func build(p_hero: Hero) -> void:
	hero = p_hero
	_core = _joint(self, Vector3(0, 0.9, 0))
	_chest = _joint(_core, Vector3(0, 0.05, 0))
	Kit.put(_chest, Kit.tube(0.23, 0.2, 0.55, 9), Vector3(0, 0.28, 0), TUNIC)
	Kit.put(_chest, Kit.tube(0.215, 0.215, 0.08, 9), Vector3(0, 0.0, 0), Kit.GOLD.darkened(0.35))
	Kit.put(_chest, Kit.tube(0.2, 0.3, 0.32, 9), Vector3(0, -0.14, 0), TUNIC.darkened(0.15))
	Kit.put(_chest, Kit.tube(0.14, 0.3, 0.95, 9), Vector3(0, 0.05, -0.13), CLOTH)
	_head = _joint(_chest, Vector3(0, 0.62, 0))
	Kit.put(_head, Kit.ball(0.14), Vector3(0, 0.1, 0.02), SKIN)
	Kit.put(_head, Kit.ball(0.17), Vector3(0, 0.13, -0.035), CLOTH)
	Kit.put(_head, Kit.tube(0.15, 0.24, 0.12, 9), Vector3(0, -0.02, -0.02), CLOTH)
	for s: float in [-1.0, 1.0]:
		var leg := _joint(_core, Vector3(0.11 * s, 0, 0))
		Kit.put(leg, Kit.tube(0.095, 0.075, 0.55, 7), Vector3(0, -0.3, 0), Kit.SOOT)
		Kit.put(leg, Kit.tube(0.085, 0.09, 0.3, 7), Vector3(0, -0.7, 0), Kit.TIMBER)
		Kit.put(leg, Kit.box(Vector3(0.13, 0.09, 0.27)), Vector3(0, -0.84, 0.05), Kit.TIMBER)
		var arm := _arm(_chest, Vector3(0.27 * s, 0.47, 0))
		if s < 0.0:
			_leg_r = leg
			_arm_r = arm
		else:
			_leg_l = leg
			_arm_l = arm
	_hold(_arm_r, right, Vector3(0, -0.56, 0.02), Vector3(1.25, 0, 0))
	_hold(_arm_l, left, Vector3(0.05, -0.5, 0.1), Vector3.ZERO)
	# the same two hands as the eyes see them
	_hands = Node3D.new()
	hero.camera.add_child(_hands)
	_hands.rotation.y = PI # the camera looks down -Z, the hands reach toward +Z
	_eye_r = _arm(_hands, Vector3(-0.3, -0.26, 0.1))
	_eye_l = _arm(_hands, Vector3(0.3, -0.26, 0.1))
	_hold(_eye_r, eye_right, Vector3(0, -0.56, 0.02), Vector3(1.25, 0, 0))
	_hold(_eye_l, eye_left, Vector3(0.05, -0.5, 0.1), Vector3.ZERO)
	_slash_paint = StandardMaterial3D.new()
	_slash_paint.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	_slash_paint.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	_slash_paint.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	_slash_paint.cull_mode = BaseMaterial3D.CULL_DISABLED
	_slash_paint.vertex_color_use_as_albedo = true
	for half: float in SWORN:
		var m := MeshInstance3D.new()
		m.mesh = _ribbon(half)
		m.material_override = _slash_paint
		m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		m.hide()
		add_child(m)
		_slashes.append(m)


func wear(main: Dictionary, off: Dictionary) -> void:
	var bow: bool = main.get("family", "") == "bow"
	# a bow is held in the left hand and drawn with the right
	for pair: Array in [[right, left], [eye_right, eye_left]]:
		(pair[0] as HeroGear).hold({} if bow else main)
		(pair[1] as HeroGear).hold(main if bow else off)


func see_through_eyes(on: bool) -> void:
	_core.visible = not on
	_hands.visible = on


## The path of a blade through the air, as wide and as long as the swing really reaches.
func slash(reach: float, arc: float, slot: String) -> void:
	if _slash:
		_slash.hide()
	var k := 0
	while k < SWORN.size() - 1 and SWORN[k] < arc - 0.15:
		k += 1
	_slash = _slashes[k]
	_slash.scale = Vector3(reach * (-1.0 if slot == "light2" else 1.0), 1.0, reach)
	_slash.position = Vector3(0, 1.15, 0.1)
	_slash.rotation = Vector3(0, 0, {"light1": 0.28, "light2": -0.28, "light3": 0.0, "heavy": 0.7}.get(slot, 0.0))
	_slash_t = 0.16
	_slash.show()


func pose(dt: float) -> void:
	var a := hero.arms
	var v := hero.speed()
	var ground := hero.is_on_floor()
	if ground:
		phase += v * dt * (1.75 if hero.running else 2.15)
	var gait := clampf(v / GameData.sprint_speed, 0.0, 1.0) * (1.0 if ground else 0.35)
	var step := sin(phase) * 0.85 * gait
	var k := 1.0 - exp(-18.0 * dt)
	var body := Vector3(0.16 * gait if hero.running else 0.05 * gait, 0, 0)
	var arm_r := Vector3(-0.25 + step * 0.7, 0, -0.12)
	var arm_l := Vector3(-0.2 - step * 0.7, 0, 0.12)
	var leg_r := Vector3(-step, 0, 0)
	var leg_l := Vector3(step, 0, 0)
	var spin := 0.0
	var sink := absf(cos(phase)) * 0.045 * gait
	var t := a.part()
	var family := hero.family()
	var quick := false
	if not ground and hero.velocity.y > -4.0 and hero.velocity.y != 0.0:
		leg_r.x = -0.9
		leg_l.x = 0.4
	if hero.blocking:
		arm_l = Vector3(-1.35, -0.55, 0.1)
		arm_r = Vector3(-0.9, 0.2, -0.2)
		body = Vector3(0.12, 0.25, 0)
		sink += 0.07
	if hero.aiming or (family == "bow" and (a.action == "charge" or a.swinging())):
		arm_l = Vector3(-PI / 2 - hero.tilt(), 0.0, 0.0)
		arm_r = Vector3(-PI / 2 - hero.tilt(), 0.25 + 0.5 * a.charge(), 0.0)
		body = Vector3(0, 0.35, 0)
	elif a.swinging() or a.action in ["charge", "work"]:
		var from := Vector3.ZERO
		var to := Vector3.ZERO
		match "heavy" if a.action == "charge" else a.action:
			"light1":
				from = Vector3(-2.3, 0, -1.0)
				to = Vector3(-0.7, 0, 0.9)
			"light2":
				from = Vector3(-1.5, 0, 1.2)
				to = Vector3(-1.4, 0, -1.1)
			"light3":
				from = Vector3(-0.35, 0, -0.35)
				to = Vector3(-1.62, 0, 0.12)
			"heavy":
				from = Vector3(-3.0 - 0.25 * a.charge(), 0, -0.25)
				to = Vector3(-0.45, 0, 0.35)
		if a.action == "work":
			from = Vector3(-2.6, 0, -0.3)
			to = Vector3(-0.8, 0, 0.2)
		elif family == "spear" and a.action != "heavy":
			from = Vector3(-0.6, 0, -0.4)
			to = Vector3(-1.6, 0, 0.0)
		elif family == "pick":
			from = Vector3(-2.9, 0, -0.1)
			to = Vector3(-0.8, 0, 0.15)
		var hit: float = Moves.LANDS.get(a.action, 0.45)
		var cut := 0.0 if a.action == "charge" else smoothstep(hit * 0.55, hit + 0.12, t)
		var back := 1.0 if a.action == "charge" else smoothstep(0.0, hit * 0.5, t)
		var home := smoothstep(0.72, 1.0, t) if a.action != "charge" else 0.0
		arm_r = arm_r.lerp(from, back).lerp(to, cut).lerp(Vector3(-0.3, 0, -0.12), home)
		var twist := 0.55 if a.action != "light2" else -0.55
		body = Vector3(0.1 + 0.3 * cut * (1.0 - home), lerpf(-twist * back, twist, cut) * (1.0 - home), 0)
		if family in ["greatsword", "mace", "axe", "staff", "spear", "pick"]:
			arm_l = arm_r * Vector3(0.95, 0, -0.6) + Vector3(0, 0, -0.35)
		sink += 0.08 * cut * (1.0 - home)
		quick = true
	match a.action:
		"dodge":
			quick = true
			if family == "dagger":
				body.x = 0.45 * sin(PI * t)
				sink = 0.25 * sin(PI * t)
			else:
				spin = TAU * smoothstep(0.0, 0.85, t)
				sink = 0.42 * sin(PI * minf(1.0, t * 1.15))
				leg_r.x = -1.7 * sin(PI * t)
				leg_l.x = -1.9 * sin(PI * t)
				arm_r = Vector3(-1.4, 0, 0.3)
				arm_l = Vector3(-1.4, 0, -0.3)
		"hurt":
			body = Vector3(-0.4, 0.2, 0.1) * (1.0 - t)
			arm_r.z = -0.7
			arm_l.z = 0.7
		"cast":
			arm_l = Vector3(-1.6 if t > 0.2 else -0.5, 0, -0.1)
			if family == "staff":
				arm_r = Vector3(-1.5, 0, 0)
			body = Vector3(0.1, -0.35, 0)
	if hero.riding:
		leg_r = Vector3(-1.1, 0, -0.5)
		leg_l = Vector3(-1.1, 0, 0.5)
		arm_r = Vector3(-0.8, 0, 0.15)
		arm_l = Vector3(-0.8, 0, -0.15)
		sink = 0.0
	if hero.hp <= 0.0:
		spin = lerpf(_core.rotation.x, -PI / 2, 1.0 - exp(-7.0 * dt))
		sink = 0.7
	if quick:
		k = 1.0 - exp(-38.0 * dt)
	_core.position.y = lerpf(_core.position.y, 0.9 - sink + hero.lift(), k)
	_core.rotation.x = spin
	_chest.rotation = _chest.rotation.lerp(body, k)
	_head.rotation.y = lerpf(_head.rotation.y, clampf(angle_difference(hero.facing, hero.heading), -0.9, 0.9) - body.y * 0.7, k * 0.5)
	_arm_r.rotation = _arm_r.rotation.lerp(arm_r, k)
	_arm_l.rotation = _arm_l.rotation.lerp(arm_l, k)
	_leg_r.rotation = _leg_r.rotation.lerp(leg_r, k)
	_leg_l.rotation = _leg_l.rotation.lerp(leg_l, k)
	_seen_hands(arm_r, arm_l, k, gait, step)
	_fade(dt)


## In first person the hands idle low and forward, and everything they do is seen from behind them.
func _seen_hands(arm_r: Vector3, arm_l: Vector3, k: float, gait: float, step: float) -> void:
	if not hero.first_person:
		return
	var a := hero.arms
	var busy := a.action != "" or hero.blocking or hero.aiming
	var r := arm_r * Vector3(0.62, 0.6, 0.75) + Vector3(-0.55, 0, 0) if busy else Vector3(-1.2 + step * 0.05, 0, 0.05)
	var l := arm_l * Vector3(0.8, 1, 0.8) + Vector3(-0.25, 0, 0) if busy else Vector3(-1.0 - step * 0.05, 0, -0.05)
	if hero.aiming:
		l = Vector3(-1.5, 0, -0.3)
		r = Vector3(-1.45, 0, 0.4)
	_eye_r.rotation = _eye_r.rotation.lerp(r, k)
	_eye_l.rotation = _eye_l.rotation.lerp(l, k)
	_hands.position = Vector3(sin(phase) * 0.012 * gait, -absf(cos(phase)) * 0.016 * gait - hero.feel.dip * 0.3, 0)


func _fade(dt: float) -> void:
	if _slash == null or not _slash.visible:
		return
	_slash_t -= dt
	if _slash_t <= 0.0:
		_slash.hide()
	else:
		_slash_paint.albedo_color = Color(1.0, 0.86, 0.62, 0.55 * _slash_t / 0.16)


func _joint(parent: Node3D, at: Vector3) -> Node3D:
	var n := Node3D.new()
	n.position = at
	parent.add_child(n)
	return n


func _arm(parent: Node3D, at: Vector3) -> Node3D:
	var n := _joint(parent, at)
	Kit.put(n, Kit.tube(0.075, 0.055, 0.34, 7), Vector3(0, -0.15, 0), TUNIC.darkened(0.1))
	Kit.put(n, Kit.tube(0.058, 0.045, 0.24, 7), Vector3(0, -0.4, 0), Kit.TIMBER)
	Kit.put(n, Kit.ball(0.055), Vector3(0, -0.55, 0), SKIN)
	return n


func _hold(arm: Node3D, gear: HeroGear, at: Vector3, turn: Vector3) -> void:
	gear.position = at
	gear.rotation = turn
	arm.add_child(gear)


## A flat ribbon one metre out, `half` radians to each side, bright at the rim and at its leading end.
static func _ribbon(half: float) -> ArrayMesh:
	var v := PackedVector3Array()
	var c := PackedColorArray()
	var n := 20
	for i in n:
		for q: Array in [[i, 0.55], [i, 1.0], [i + 1, 1.0], [i, 0.55], [i + 1, 1.0], [i + 1, 0.55]]:
			var u := float(q[0]) / n
			var a := lerpf(-half, half, u)
			v.append(Vector3(sin(a), 0, cos(a)) * float(q[1]))
			c.append(Color(1, 1, 1, (u * u) if q[1] == 1.0 else 0.0))
	var arrays: Array = []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = v
	arrays[Mesh.ARRAY_COLOR] = c
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	return m
