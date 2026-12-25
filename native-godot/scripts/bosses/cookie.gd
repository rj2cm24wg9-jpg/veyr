class_name Cookie
extends Boss
## Evil Toy Penguin Caller Cookie (web/src/game/play/boss.ts).
##  1. Peck and call: waddles, pecks, slides on its belly, rings for its toys. Comic.
##  2. The coat opens: it bows first, then spins; its button eyes burn a line across the ring.
##  3. The music box: it climbs up, toys fall where you stand, and it throws itself off at you. That is when to strike.

const BOX_TOP := 1.5
const BOX_R := 1.1

var _call_in := 5.0
var _drop_in := 3.0
var _on_box := false
var _coat := 0.0
var _spin := 0.0
var _head: Node3D
var _wings: Array[Node3D] = []
var _flaps: Array[Node3D] = []
var _key: Node3D
var _arms: Node3D
var _beam: MeshInstance3D
var _box: StaticBody3D
var _lid: Node3D


func _init() -> void:
	parry_open = 1.9
	greeting = "Caller Cookie, button and bow, count the toys and don't be slow."
	phase_names = ["", "Peck and call", "The coat opens.", "Cookie climbs the music box!"]
	var peck: Dictionary = GameData.table("boss_fights").cookie.peck
	var beam: Dictionary = GameData.table("boss_fights").cookie.beam
	table = {
		"peck": {"how": How.STRIKE, "tell": peck.tell, "lock": peck.lockAt, "turn": 4.0, "r": peck.reach, "half": peck.half, "time": 0.3, "dmg": 14, "knock": 1.8, "rest": 1.0},
		"slide": {"how": How.RUSH, "tell": 0.75, "lock": 0.6, "turn": 5.0, "speed": 13.0, "time": 1.05, "r": 1.7, "w": 1.4, "dmg": 16, "guard": "block", "knock": 3.0, "rest": 1.0, "bump": 1.8},
		"spin": {"how": How.WHIRL, "tell": 0.8, "lock": 1.0, "turn": 1.0, "r": 3.5, "time": 1.8, "every": 0.45, "dmg": 10, "guard": "block", "knock": 2.4, "open": 1.4},
		"beam": {"how": How.RAY, "tell": 0.95, "lock": 0.65, "turn": 3.0, "len": beam.reach, "w": beam.half, "time": 0.55, "dmg": 18, "guard": "block", "knock": 1.4, "rest": 0.9},
		"slam": {"how": How.LEAP, "tell": 1.15, "lock": 0.5, "r": 4.3, "time": 0.65, "high": 4.5, "dmg": 22, "guard": "block", "knock": 3.4, "open": 2.0},
		"call": {"how": How.ACT, "tell": 1.4, "rest": 0.5},
	}


func _next(far: float) -> String:
	if _on_box:
		if _call_in <= 0.0 and standing() < _limit():
			return "call"
		return "slam" if randf() < 0.45 else "beam"
	if phase == 3:
		_climb()
		return ""
	if _call_in <= 0.0 and standing() < _limit():
		return "call"
	if phase >= 2 and far < 6.0 and randf() < 0.55:
		return "spin"
	if phase >= 2 and far > 4.0 and randf() < 0.6:
		return "beam"
	if far < 3.4:
		return "peck"
	if far > 5.5 and randf() < 0.65:
		return "slide"
	return ""


func _limit() -> int:
	return 2 if _party >= 2 else 1


func _act(_id: String) -> void:
	_call_in = 14.0
	call_up(_limit() - standing())


func _on_phase(n: int) -> void:
	super(n)
	if n == 3:
		_climb()


func _climb() -> void:
	_box.show()
	hop(centre, BOX_TOP, 1.3)


func _hopped() -> void:
	_on_box = true
	_box.collision_layer = 1
	_drop_in = 0.5
	_call_in = maxf(_call_in, 2.0)
	Events.impact.emit(0.4, global_position)
	recover(0.3)


func _fight(dt: float) -> void:
	_call_in -= dt
	if moment == "blow" and move_id == "slam":
		_on_box = false
	if not (_on_box and moment == "walk"):
		return
	# toys fall where the hero stands, faster near the end
	_drop_in -= dt
	if _drop_in <= 0.0:
		var angry := hp <= max_hp * 0.15
		_drop_in = 2.8 if angry else 4.2
		pause = maxf(pause, 1.15)
		drop_on(ground_at(_inside(foe_now.global_position, 1.7)), 1.7, 1.15, 15.0, "block", true)
		if angry:
			word("The music box winds faster!", 1.6)


## A penguin on a box is hard to reach: strike it when it comes down. Fire always hurts it.
func _price(amount: float, how: String, behind: bool) -> float:
	if how in ["fire", "ember"]:
		return amount * 1.5
	if _on_box:
		return amount * 0.5
	return super(amount, how, behind) * (1.3 if behind and how in ["heavy", "blunt"] else 1.0)


## The back-stitch: a heavy blow from behind stops it dead.
func _felt(_n: int, how: String, behind: bool) -> void:
	if behind and how in ["heavy", "blunt"] and not _on_box and lift < 0.1 and moment != "open":
		word("Back-stitch!", 1.2)
		open_up(1.1)


## The browser game sends you here with a few levels and forged gear; this one lets you walk up on the first evening, so
## it goes easier on somebody that green who comes alone.
func might() -> float:
	return 0.7 if _party == 1 and Game.level() < 3 else 1.0


func _tidy() -> void:
	_on_box = false
	_call_in = 5.0
	_beam.hide()
	_box.hide()
	_box.collision_layer = 0


func _build() -> void:
	company("soldier", 1)
	company("mouse", 1)
	var soot := Kit.SOOT.lightened(0.04)
	Kit.put(figure, Kit.ball(0.9), Vector3(0, 0.95, 0), soot)
	Kit.put(figure, Kit.ball(0.74), Vector3(0, 0.9, 0.25), Kit.BONE)
	for i in 3:
		Kit.put(figure, Kit.ball(0.07), Vector3(0, 1.35 - i * 0.3, 0.93 + (0.05 if i == 1 else 0.0)), Kit.GOLD)
	for s: float in [-1.0, 1.0]:
		Kit.put(figure, Kit.box(Vector3(0.42, 0.12, 0.65)), Vector3(s * 0.36, 0.07, 0.3), Kit.COPPER)
		var wing := Node3D.new()
		wing.position = Vector3(s * 0.8, 1.55, 0)
		figure.add_child(wing)
		Kit.put(wing, Kit.box(Vector3(0.14, 1.0, 0.44)), Vector3(s * 0.08, -0.45, 0), soot)
		_wings.append(wing)
		var flap := Node3D.new()
		flap.position = Vector3(s * 0.72, 0.95, 0.2)
		figure.add_child(flap)
		Kit.put(flap, Kit.box(Vector3(0.08, 1.15, 0.75)), Vector3(0, 0, 0.35), Color("5b2430"))
		_flaps.append(flap)
	# the armature the coat hides: a brass spine with too many arms
	_arms = Node3D.new()
	_arms.position = Vector3(0, 1.15, 0.2)
	figure.add_child(_arms)
	for i in 4:
		var way := Vector3(0, i * TAU / 4 + 0.4, 0)
		var limb := Node3D.new()
		limb.rotation = way
		_arms.add_child(limb)
		Kit.put(limb, Kit.box(Vector3(0.08, 0.08, 1.9)), Vector3(0, (i % 2) * 0.35, 1.2), Kit.GOLD)
		Kit.put(limb, Kit.tube(0.0, 0.13, 0.6, 5), Vector3(0, (i % 2) * 0.35, 2.4), Kit.BONE, Vector3(PI / 2, 0, 0))
	_arms.scale = Vector3.ONE * 0.01
	_arms.hide()
	_head = Node3D.new()
	_head.position = Vector3(0, 1.75, 0)
	figure.add_child(_head)
	Kit.put(_head, Kit.ball(0.55), Vector3(0, 0.2, 0), soot)
	Kit.put(_head, Kit.ball(0.4), Vector3(0, 0.16, 0.22), Kit.BONE)
	Kit.put(_head, Kit.tube(0.0, 0.17, 0.6, 6), Vector3(0, 0.12, 0.8), Kit.COPPER, Vector3(PI / 2, 0, 0))
	for s: float in [-1.0, 1.0]:
		Kit.put(_head, Kit.tube(0.15, 0.15, 0.06, 10), Vector3(s * 0.2, 0.33, 0.55), Kit.SOOT, Vector3(PI / 2, 0, 0))
		Kit.put(_head, Kit.ball(0.085), Vector3(s * 0.2, 0.33, 0.58), Kit.AMBER, Vector3.ZERO, 2.2)
		Kit.put(_head, Kit.tube(0.0, 0.2, 0.42, 6), Vector3(s * 0.22, -0.3, 0.62), Color("a03038"), Vector3(0, 0, s * PI / 2))
	_key = Node3D.new()
	_key.position = Vector3(0, 1.2, -0.85)
	figure.add_child(_key)
	Kit.put(_key, Kit.tube(0.05, 0.05, 0.5, 6), Vector3(0, 0, -0.15), Kit.GOLD, Vector3(PI / 2, 0, 0))
	for s: float in [-1.0, 1.0]:
		Kit.put(_key, Kit.box(Vector3(0.42, 0.34, 0.09)), Vector3(s * 0.24, 0, -0.42), Kit.GOLD)
	_beam = Kit.put(self, Kit.tube(1.0, 1.0, 1.0, 8), Vector3.ZERO, Kit.AMBER, Vector3.ZERO, 7.0)
	_beam.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_beam.hide()
	_build_box()


## The music box under it all. It comes up out of the ring for the last part of the fight.
func _build_box() -> void:
	_box = StaticBody3D.new()
	_box.top_level = true
	_box.collision_layer = 0
	_box.collision_mask = 0
	add_child(_box)
	_box.global_position = centre
	var shape := CollisionShape3D.new()
	var c := CylinderShape3D.new()
	c.radius = BOX_R
	c.height = BOX_TOP
	shape.shape = c
	shape.position.y = BOX_TOP / 2
	_box.add_child(shape)
	Kit.put(_box, Kit.tube(BOX_R, BOX_R + 0.15, BOX_TOP - 0.1, 8), Vector3(0, BOX_TOP / 2 - 0.05, 0), Color("6b2c34"))
	Kit.put(_box, Kit.tube(BOX_R + 0.18, BOX_R + 0.18, 0.14, 8), Vector3(0, BOX_TOP - 0.08, 0), Kit.GOLD)
	Kit.put(_box, Kit.tube(BOX_R + 0.28, BOX_R + 0.28, 0.16, 8), Vector3(0, 0.08, 0), Kit.GOLD)
	for i in 8:
		var a := TAU * (i + 0.5) / 8
		Kit.put(_box, Kit.box(Vector3(0.12, 0.8, 0.06)), Vector3(sin(a), 0, cos(a)) * (BOX_R + 0.06) + Vector3(0, 0.75, 0), Kit.AMBER, Vector3(0, a, 0), 1.6)
	_lid = Node3D.new()
	_lid.position = Vector3(0, BOX_TOP, 0)
	_box.add_child(_lid)
	Kit.put(_lid, Kit.box(Vector3(1.9, 1.9, 0.12)), Vector3(0, 0.9, -BOX_R - 0.15), Color("6b2c34"))
	_box.hide()


func _pose(k: float, dt: float) -> void:
	var open := 1.0 if phase >= 2 and moment != "asleep" else 0.0
	_coat = move_toward(_coat, open, dt * 0.9)
	var gait := sin(clock * 7.0) if _speed_now > 0.0 and moment == "walk" else 0.0
	var lean := Vector3(0, 0, gait * 0.16)
	var nod := 0.0
	var wing := 0.15 + absf(gait) * 0.15
	var drop := 0.0
	var turning := false
	match moment:
		"asleep":
			nod = 0.35 + sin(clock * 1.2) * 0.04
		"intro": # it bows
			lean.x = 0.75 * sin(PI * minf(1.0, k * 1.4))
			wing = 0.9 * sin(PI * k)
		"tell":
			match move_id:
				"peck":
					lean.x = -0.45 * k
					nod = -0.5 * k
					wing = 0.9 * k
				"slide":
					lean.x = 0.55 * k
					drop = -0.15 * k
					wing = 1.6 * k
				"spin":
					lean.x = 0.7 * sin(PI * k)
					wing = 1.2
				"beam":
					nod = -0.25 * k
				"slam":
					drop = -0.3 * k
					wing = 2.4 * k
				"call":
					lean.z = sin(clock * 18.0) * 0.12
					wing = 2.2
		"blow":
			match move_id:
				"peck":
					lean.x = 0.75 * sin(PI * minf(1.0, k + 0.25))
					nod = 0.4
				"slide":
					lean.x = 1.35
					drop = 0.25
					wing = 1.4
				"spin":
					turning = true
					wing = 1.4
				"beam":
					nod = 0.1
				"slam":
					lean.x = lerpf(-0.4, 1.1, k)
					wing = 2.2
		"open":
			lean = Vector3(0.18, 0, sin(clock * 5.0) * 0.28)
			nod = 0.4
		"change":
			lean.x = 0.7 * sin(PI * k)
			wing = 1.6 * k
		"hop":
			wing = 1.8 + sin(clock * 30.0) * 0.4
		"fallen": # winds down, spinning, then drops on its face
			if k < 0.55:
				_spin += dt * 16.0 * (1.0 - k)
				wing = 1.4
			else:
				lean.x = 1.5 * minf(1.0, (k - 0.55) / 0.2)
				drop = 0.55 * minf(1.0, (k - 0.55) / 0.2)
	_spin = _spin + dt * 16.0 if turning else (_spin if moment == "fallen" else lerp_angle(_spin, 0.0, minf(1.0, dt * 6.0)))
	var ease_in := minf(1.0, dt * 16.0)
	figure.rotation.x = lerpf(figure.rotation.x, lean.x, ease_in)
	figure.rotation.z = lerpf(figure.rotation.z, lean.z, ease_in)
	figure.rotation.y = _spin
	figure.position.y = lerpf(figure.position.y, drop, ease_in)
	_head.rotation.x = lerpf(_head.rotation.x, nod, ease_in)
	for i in 2:
		var s := -1.0 if i == 0 else 1.0
		_wings[i].rotation.z = lerpf(_wings[i].rotation.z, s * wing, ease_in)
		_flaps[i].rotation.y = -s * (0.75 - _coat * 1.7)
	_key.rotation.z = clock * (1.0 if phase < 3 else 4.0) if moment != "asleep" and state != DEAD else _key.rotation.z
	var out := _coat * (1.0 if turning or move_id == "spin" and moment == "tell" else 0.45)
	_arms.visible = out > 0.05
	_arms.scale = Vector3.ONE * maxf(0.01, lerpf(_arms.scale.x, out, ease_in))
	_lid.rotation = Vector3(-0.12 + (sin(clock * 8.0) * 0.05 if phase == 3 else 0.0), yaw if lift > 0.1 else _lid.rotation.y, 0)
	_show_beam()


## A thread of light while it aims, a bar of it when it strikes.
func _show_beam() -> void:
	var on := move_id == "beam" and moment in ["tell", "blow"]
	_beam.visible = on
	if not on:
		return
	var from := Vector3(0, 2.1, 0.6)
	var to := Vector3(0, 0.2 - lift, float(table.beam.len))
	var way := to - from
	var thick := 0.03 if moment == "tell" else 0.16 + sin(clock * 60.0) * 0.03
	_beam.position = (from + to) * 0.5
	_beam.basis = Basis(Quaternion(Vector3.UP, way.normalized())).scaled_local(Vector3(thick, way.length(), thick))
