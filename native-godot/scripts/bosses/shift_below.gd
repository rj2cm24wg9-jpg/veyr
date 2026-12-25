class_name ShiftBelow
extends Boss
## The Shift Below (web/src/game/play/bosses/shift-below.ts): eighteen miners made one, out of a dropped cage, with a
## winding drum for a heart and a cage on a cable for a fist.
##  1. One cage too many: a sweep of the hook to parry, a lash of cable to sidestep, and the cage, hoisted over you. It
##     comes down and jams, and the axle stands open.
##  2. The second cage: another falls after every first, unless somebody stands on a crank and pins it.
##  3. The drum will not stop: the cage falls three times running; a crank stops the drum dead.
## Nothing it does is quick. What it does is known: `ORDER` never changes, so it can be learned.

const ORDER := {1: ["sway", "lash", "sway", "cage"], 2: ["sway", "cage", "lash", "cage"], 3: ["sway", "sway", "cage"]}

var _n: Dictionary = GameData.table("boss_moves").shift
var _beat_n := 0
var _far_for := 0.0
var _rounds := 0
var _pinned := 0.0
var _turned_back := true
var _cranks: Array[Node3D] = []
var _crank_rest: Array[float] = [0.0, 0.0]
var _held: Array[float] = [0.0, 0.0]
var _rings: Array[FloorMark] = []
var _cage: Node3D
var _cage_at := Vector3.ZERO
var _cage_up := 0.0
var _cage_state := "" ## "", "up", "down"
var _cable: MeshInstance3D
var _drum: Node3D
var _torso: Node3D
var _hook_arm: Node3D
var _lamps: Array[Node3D] = []
var _lash: MeshInstance3D


func _init() -> void:
	greeting = "Eighteen on the board. Nineteen tins. Send the cage down."
	phase_names = ["", "One cage too many", "The second cage", "The drum will not stop"]
	steps = [_n.phase2, _n.phase3]
	speeds = [0.0, 1.5, 1.7, 1.9]
	near = 2.9
	size = Vector2(1.1, 3.2)
	word_height = 4.3
	table = {
		"sway": {"how": How.STRIKE, "tell": _n.sway.tell, "lock": 0.6, "turn": 2.6, "r": _n.sway.r, "half": _n.sway.half, "time": _n.sway.swing, "dmg": _n.sway.dmg, "knock": 2.0, "rest": 0.5},
		"back": {"how": How.STRIKE, "tell": _n.sway.back, "lock": 0.5, "turn": 2.6, "r": _n.sway.r, "half": _n.sway.half, "time": _n.sway.swing, "dmg": _n.sway.dmg, "knock": 2.0, "rest": 0.5},
		"lash": {"how": How.RAY, "tell": _n.lash.tell, "lock": _n.lash.lock, "turn": 3.4, "len": _n.lash.len, "w": _n.lash.w, "time": _n.lash.out, "dmg": _n.lash.dmg, "guard": "block", "knock": 1.6, "rest": 0.6},
		"cage": {"how": How.ACT, "tell": 0.35},
	}


func _next(far: float) -> String:
	if _cage_state != "":
		return ""
	var id: String = ORDER[phase][_beat_n % ORDER[phase].size()]
	if id == "sway" and far > float(_n.sway.r) - 0.5:
		if _far_for < 1.6:
			pause = 0.1
			_far_for += 0.1
			return ""
		id = "lash" # keep away from it and the cable comes instead
	_far_for = 0.0
	_beat_n += 1
	_rounds = 0
	_turned_back = false
	return id


func _after(mv: Dictionary) -> void:
	if move_id == "sway" and phase >= 2 and not _turned_back:
		_turned_back = true
		use_move("back") # the hook comes back
		return
	super(mv)


func _act(_id: String) -> void:
	_hoist()


## The cage goes up over the hero, follows a little, then hangs still, then falls.
func _hoist() -> void:
	_cage_state = "up"
	_rounds += 1
	var wait := float(_n.drop.hoist) + float(_n.drop.fall)
	falling_cage(_n.drop, wait, _n.drop.lock)
	go("hoist", wait)


func falling_cage(of: Dictionary, wait: float, lock: float) -> void:
	drop_on(ground_at(_inside(foe_now.global_position, 1.6)), of.r, wait, of.dmg, "none", false, foe_now, wait * lock)


func _special(_k: float, dt: float) -> void:
	match moment:
		"hoist":
			turn_to(foe_now.global_position, 1.2, dt)
			if t <= 0.0:
				_cage_state = "down"
				Events.impact.emit(0.8, _cage_at)
				if phase == 2 and _pinned <= 0.0:
					falling_cage(_n.second, _n.second.tell, _n.second.lock)
					word("The second cage!", 1.2)
				if phase == 3 and _rounds < int(_n.rounds):
					go("jam", _n.beatJam)
				else:
					word("The drum slips!" if phase == 3 else "The cage is jammed!", 1.6)
					open_up(_n.jam)
		"jam":
			if t <= 0.0:
				_hoist()
		_:
			_cage_state = ""
			recover(0.0)


func _fight(dt: float) -> void:
	if moment in ["walk", "tell"]:
		_cage_state = ""
	_pinned -= dt
	_cranks_turn(dt)


## Stand a moment in the lit ring by a crank: it pins the second cage, or stops the drum.
func _cranks_turn(dt: float) -> void:
	for i in 2:
		_crank_rest[i] -= dt
		var lit := phase >= 2 and _crank_rest[i] <= 0.0 and moment != "change"
		if lit and _rings[i] == null:
			_rings[i] = FloorMark.lend()
			_rings[i].tone(FloorMark.HELP)
		elif not lit and _rings[i]:
			Spare.give(_rings[i])
			_rings[i] = null
		if not lit:
			continue
		var on := false
		for f in fighters():
			on = on or span(f.global_position - _cranks[i].global_position) < float(_n.crank.r)
		_held[i] = _held[i] + dt if on else 0.0
		_rings[i].circle(ground_at(_cranks[i].global_position), _n.crank.r, _held[i] / float(_n.crank.hold))
		_cranks[i].rotation.y += dt * (7.0 if on else 0.0)
		if _held[i] >= float(_n.crank.hold):
			_held[i] = 0.0
			_crank_rest[i] = _n.crank.cool
			Events.impact.emit(0.4, _cranks[i].global_position)
			if phase == 2:
				_pinned = _n.crank.pin
				word("Second cage pinned!", 1.6)
			else:
				word("Drum brake on!", 1.6)
				open_up(_n.stopped)


func _price(amount: float, how: String, behind: bool) -> float:
	return super(amount, how, behind) * (1.15 if moment == "open" and how == "blunt" else 1.0)


func _tidy() -> void:
	_beat_n = 0
	_pinned = 0.0
	_cage_state = ""
	for i in 2:
		_crank_rest[i] = 0.0
		_held[i] = 0.0
		if _rings.size() == 2 and _rings[i]:
			Spare.give(_rings[i])
			_rings[i] = null


func _die() -> void:
	super()
	Events.subtitle.emit(str(def.name), "That one was for the dog. He used to bring the last man out.", 5.0)


# ------------------------------------------------------------------ the shape of it

func _build() -> void:
	_rings = [null, null]
	var iron := Color("4a4544")
	# two short legs of pit props under a cage frame
	for s: float in [-1.0, 1.0]:
		Kit.put(figure, Kit.box(Vector3(0.45, 1.0, 0.55)), Vector3(s * 0.6, 0.5, 0), Kit.TIMBER.darkened(0.2))
		Kit.put(figure, Kit.box(Vector3(0.6, 0.2, 0.9)), Vector3(s * 0.6, 0.1, 0.1), iron)
	_torso = Node3D.new()
	_torso.position = Vector3(0, 1.0, 0)
	figure.add_child(_torso)
	for x: float in [-1.0, 1.0]:
		for z: float in [-1.0, 1.0]:
			Kit.put(_torso, Kit.box(Vector3(0.14, 1.9, 0.14)), Vector3(x * 0.95, 0.95, z * 0.6), iron)
	for y: float in [0.05, 1.9]:
		Kit.put(_torso, Kit.box(Vector3(2.1, 0.14, 1.4)), Vector3(0, y, 0), iron)
	# the faces of the shift behind the bars
	for i in 9:
		var at := Vector3(-0.6 + (i % 3) * 0.6, 0.4 + floorf(i / 3.0) * 0.5, 0.35 + (i % 2) * 0.12)
		Kit.put(_torso, Kit.ball(0.17), at, Color("8f8478"))
		Kit.put(_torso, Kit.tube(0.1, 0.19, 0.12, 7), at + Vector3(0, 0.13, 0), Kit.COPPER.darkened(0.25))
		var lamp := Kit.put(_torso, Kit.ball(0.05), at + Vector3(0, 0.15, 0.17), Kit.AMBER, Vector3.ZERO, 3.5)
		_lamps.append(lamp)
	# the drum: its heart, and where to strike
	_drum = Node3D.new()
	_drum.position = Vector3(0, 2.25, -0.1)
	_torso.add_child(_drum)
	Kit.put(_drum, Kit.tube(0.42, 0.42, 1.3, 10), Vector3.ZERO, Kit.TIMBER, Vector3(0, 0, PI / 2))
	for s: float in [-1.0, 1.0]:
		Kit.put(_drum, Kit.tube(0.62, 0.62, 0.12, 10), Vector3(s * 0.7, 0, 0), iron, Vector3(0, 0, PI / 2))
		Kit.put(_drum, Kit.box(Vector3(0.14, 0.2, 1.3)), Vector3(s * 0.79, 0, 0), Kit.GOLD)
	Kit.put(_drum, Kit.tube(0.16, 0.16, 1.9, 8), Vector3.ZERO, Kit.AMBER.darkened(0.2), Vector3(0, 0, PI / 2), 1.2)
	# one arm of cable and a hook as long as a man
	_hook_arm = Node3D.new()
	_hook_arm.position = Vector3(-1.15, 1.6, 0)
	_torso.add_child(_hook_arm)
	Kit.put(_hook_arm, Kit.ball(0.3), Vector3.ZERO, iron)
	Kit.put(_hook_arm, Kit.tube(0.12, 0.12, 1.7, 7), Vector3(0, 0, 0.85), Kit.SOOT, Vector3(PI / 2, 0, 0))
	Kit.put(_hook_arm, Kit.box(Vector3(0.16, 0.16, 0.9)), Vector3(0, 0, 2.0), Kit.COPPER)
	Kit.put(_hook_arm, Kit.box(Vector3(0.9, 0.16, 0.16)), Vector3(0.4, 0, 2.4), Kit.COPPER)
	Kit.put(_hook_arm, Kit.tube(0.0, 0.13, 0.6, 5), Vector3(0.8, 0, 2.15), Kit.BONE, Vector3(-PI / 2, 0, 0))
	# the cage it drops, and the cable that holds it
	_cage = Node3D.new()
	_cage.top_level = true
	add_child(_cage)
	for i in 8:
		var a := TAU * i / 8
		Kit.put(_cage, Kit.box(Vector3(0.12, 1.9, 0.12)), Vector3(sin(a) * 1.2, 0.95, cos(a) * 1.2), iron)
	for y: float in [0.08, 1.0, 1.9]:
		Kit.put(_cage, Kit.tube(1.3, 1.3, 0.12, 8), Vector3(0, y, 0), Kit.COPPER.darkened(0.3))
	Kit.put(_cage, Kit.tube(0.05, 1.2, 0.7, 8), Vector3(0, 2.3, 0), iron)
	_cage.hide()
	_cable = Kit.put(self, Kit.tube(0.05, 0.05, 1.0, 5), Vector3.ZERO, Kit.SOOT)
	_cable.top_level = true
	_cable.hide()
	_lash = Kit.put(self, Kit.box(Vector3(0.16, 0.16, 1.0)), Vector3.ZERO, Kit.COPPER)
	_lash.hide()
	for s: float in [-1.0, 1.0]:
		var c := Node3D.new()
		c.top_level = true
		add_child(c)
		c.global_position = ground_at(centre + Vector3(s * 5.0, 0, 1.6))
		Kit.put(c, Kit.tube(0.16, 0.24, 1.1, 8), Vector3(0, 0.55, 0), iron)
		Kit.put(c, Kit.box(Vector3(1.3, 0.12, 0.12)), Vector3(0, 1.1, 0), Kit.COPPER)
		Kit.put(c, Kit.box(Vector3(0.12, 0.4, 0.12)), Vector3(0.6, 1.3, 0), Kit.TIMBER)
		_cranks.append(c)


func _pose(k: float, dt: float) -> void:
	var step := sin(clock * 3.4) if _speed_now > 0.0 else 0.0
	var lean := Vector3(0.05, 0, step * 0.07)
	var arm := Vector3(0.35, 0.5, 0)
	var drop := absf(step) * 0.06
	var side := -1.0 if move_id == "back" else 1.0
	match moment:
		"asleep":
			lean.x = 0.4
			arm = Vector3(1.0, 0, 0)
		"intro":
			lean.x = 0.4 * (1.0 - k)
		"tell":
			if move_id == "lash":
				arm = Vector3(-1.3 * k, 0, 0)
				lean.x = -0.25 * k
			else:
				lean.y = -0.9 * k * side
				arm = Vector3(-0.1, -1.3 * k * side, 0)
		"blow":
			if move_id == "lash":
				arm = Vector3(0.25, 0, 0)
				lean.x = 0.3
			else:
				lean.y = lerpf(-0.9, 0.8, minf(1.0, k * 2.0)) * side
				arm = Vector3(0.2, lerpf(-1.3, 1.1, minf(1.0, k * 2.0)) * side, 0)
		"hoist":
			lean.x = -0.3
			arm = Vector3(-1.5, 0.3, 0)
		"jam", "change":
			lean.z = sin(clock * 30.0) * 0.04
			arm = Vector3(-0.8, 0.2, 0)
		"open": # bowed over the jammed cable, the drum in reach
			lean.x = 0.55
			drop = -0.15
			arm = Vector3(0.9, 0.2, 0)
		"fallen":
			lean.x = 0.6 * k
			drop = -0.9 * k
			arm = Vector3(1.1, 0, 0)
	var e := minf(1.0, dt * (20.0 if moment == "blow" else 8.0))
	_torso.rotation = _torso.rotation.lerp(lean, e)
	_hook_arm.rotation = _hook_arm.rotation.lerp(arm, e)
	figure.position.y = lerpf(figure.position.y, drop, e)
	if moment == "hoist" or phase == 3 and moment != "open" and state != DEAD:
		_drum.rotation.x += dt * 9.0
	# the lamps go out one by one when it is over
	for i in _lamps.size():
		_lamps[i].visible = state != DEAD or k * _lamps.size() < i
	_lash.visible = moment == "blow" and move_id == "lash"
	if _lash.visible:
		var l := float(_n.lash.len) * minf(1.0, k * 1.6 + 0.2)
		_lash.scale = Vector3(1, 1, l)
		_lash.position = Vector3(-0.2, 0.7, l / 2.0)
	_show_cage(k, dt)


func _show_cage(k: float, dt: float) -> void:
	var held := _cage_state != "" and state != DEAD
	_cage.visible = held
	_cable.visible = held
	if not held:
		_cage_up = 0.0
		return
	if _cage_state == "up":
		for d in falling:
			if float(d.r) == float(_n.drop.r):
				_cage_at = d.at
		var fall := float(_n.drop.fall) / dur
		_cage_up = 7.0 * smoothstep(0.0, 0.35, k) if k < 1.0 - fall else 7.0 * (1.0 - k) / fall
	else:
		_cage_up = maxf(0.0, _cage_up - dt * 40.0)
	_cage.global_position = _cage_at + Vector3.UP * _cage_up
	var top := _cage.global_position + Vector3.UP * 2.6
	var from := _drum.global_position
	var way := top - from
	_cable.global_transform = Transform3D(Basis(Quaternion(Vector3.UP, way.normalized())).scaled_local(Vector3(1, way.length(), 1)), (top + from) / 2.0)
