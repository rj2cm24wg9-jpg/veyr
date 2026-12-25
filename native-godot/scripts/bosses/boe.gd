class_name Boe
extends Boss
## Boe, the Collared Hound (web/src/game/play/bosses/boe.ts). He is a good dog with a bad collar.
##  1. The hound wants a hand: he trots up, wags and licks. Lash out and the collar wakes. Then he bites, and charges.
##  2. The collar burns: he charges twice, snaps sticks out of the air, and the collar throws out rings of red: dodge
##     through them.
##  3. His ears harden into wings: he circles overhead and dives. He is only in reach once he has landed.

var _flying := 0.0
var _way_round := 0.0
var _charges := 0
var _licked := false
var _legs: Array[Node3D] = []
var _head: Node3D
var _ears: Array[Node3D] = []
var _tail: Node3D
var _collar: Array[MeshInstance3D] = []
var _trunk: Node3D


func _init() -> void:
	greeting = "The hound wants a hand. The collar does not."
	phase_names = ["", "The hound wants a hand", "The collar burns.", "His ears harden into wings."]
	speeds = [0.0, 3.0, 3.6, 3.6]
	size = Vector2(0.9, 1.9)
	word_height = 3.0
	parry_open = 1.9
	near = 2.2
	table = {
		"nip": {"how": How.STRIKE, "tell": 0.45, "lock": 0.6, "turn": 6.0, "r": 2.9, "half": 0.8, "time": 0.25, "dmg": 10, "knock": 1.4, "rest": 0.55},
		"charge": {"how": How.RUSH, "tell": 0.75, "lock": 0.6, "turn": 5.0, "speed": 15.0, "time": 0.9, "r": 1.5, "w": 1.3, "dmg": 14, "guard": "block", "knock": 3.0, "rest": 0.7, "bump": 1.6},
		"pounce": {"how": How.LEAP, "tell": 0.7, "lock": 0.5, "r": 2.6, "time": 0.55, "high": 2.4, "dmg": 18, "guard": "block", "knock": 2.6, "rest": 0.8},
		"pulse": {"how": How.WAVE, "tell": 0.95, "lock": 1.0, "speed": 8.0, "time": 1.35, "dmg": 15, "guard": "none", "knock": 1.6, "rest": 0.8},
		"fetch": {"how": How.ACT, "tell": 0.4, "rest": 0.6},
		"dive": {"how": How.LEAP, "tell": 0.9, "lock": 0.4, "r": 2.8, "time": 0.45, "high": 0.0, "dmg": 22, "guard": "block", "knock": 3.0, "open": 2.2, "open_word": "Winded!"},
	}


## He does not begin by fighting. After the intro he only wants to play.
func _moment(k: float, dt: float) -> void:
	if moment == "intro" and t <= 0.0:
		go("play", 6.0)
		return
	super(k, dt)


func _special(_k: float, dt: float) -> void:
	var to := foe_now.global_position
	match moment:
		"play":
			turn_to(to, 4.0, dt)
			if span(to - global_position) > 1.9:
				forward_by(3.2, dt)
			elif not _licked:
				_licked = true
				go("lick", 1.5)
				if foe_now == Game.hero:
					Game.hero.hp = minf(Game.hero.max_hp(), Game.hero.hp + Game.hero.max_hp() * 0.08)
			if t <= 0.0:
				_wake_collar(1.4)
		"lick":
			if t <= 0.0:
				_wake_collar(1.4)
		"glow":
			if t <= 0.0:
				recover(0.0)
		"rise":
			lift = lerpf(0.0, 3.6, smoothstep(0.0, 1.0, _k))
			if t <= 0.0:
				_flying = randf_range(2.4, 3.6)
				var out := global_position - centre
				_way_round = atan2(out.x, out.z)
				go("fly", _flying)
		"fly":
			_way_round += dt * 0.95
			var spot_ := centre + Vector3(sin(_way_round), 0, cos(_way_round)) * 6.5
			var was := global_position
			global_position = global_position.move_toward(Vector3(spot_.x, was.y, spot_.z), dt * 7.0)
			turn_to(global_position + (global_position - was) * 10.0, 6.0, dt)
			lift = 3.6 + sin(clock * 3.0) * 0.2
			if t <= 0.0:
				use_move("dive")
		_:
			recover(0.0)


func _wake_collar(seconds: float) -> void:
	word("The collar glows red.", 1.6)
	go("glow", seconds)


func _next(far: float) -> String:
	pause = 0.3
	if phase == 3 and randf() < 0.5:
		go("rise", 0.8)
		return ""
	if phase >= 2 and randf() < 0.3:
		return "pulse"
	if phase >= 2 and far > 3.0 and randf() < 0.3:
		return "fetch"
	if far < 3.0:
		return "nip" if phase == 1 or randf() < 0.75 else "pounce"
	if far > 6.0:
		_charges = 1 if phase == 1 else 2
		return "charge"
	if far > 3.5 and randf() < 0.5:
		return "pounce"
	return ""


func _after(mv: Dictionary) -> void:
	if move_id == "charge":
		_charges -= 1
		if _charges > 0:
			use_move("charge") # round he comes again
			return
	super(mv)


## Sticks, thrown up and snapped out of the air: two of them, one after the other.
func _act(_id: String) -> void:
	word("Fetch!", 1.0)
	var at := foe_now.global_position
	drop_on(ground_at(_inside(at, 1.8)), 2.2, 1.3, 12.0, "block", false, foe_now, 0.5)
	drop_on(ground_at(_inside(at + forward() * 3.0, 1.8)), 2.2, 2.0, 12.0, "block")


func _price(amount: float, how: String, behind: bool) -> float:
	return super(amount, how, behind)


func take_hit(amount: float, from: Vector3, how := "cut") -> int:
	if lift > 1.6 and state != DEAD:
		return 0 # over your head
	var n := super(amount, from, how)
	if n > 0 and moment in ["play", "lick"]:
		_wake_collar(1.1)
	return n


func _on_phase(n: int) -> void:
	go("change", 1.6 if n == 2 else 2.2)
	word(phase_names[n], 2.4)


func _tidy() -> void:
	_licked = false
	_charges = 0


func _die() -> void:
	super()
	word("He whimpers.", 3.0)
	for c in _collar:
		c.hide() # it falls open, and lies there dark


func _build() -> void:
	var fur := Color("6b5140")
	_trunk = Node3D.new()
	_trunk.position = Vector3(0, 1.15, 0)
	figure.add_child(_trunk)
	Kit.put(_trunk, Kit.tube(0.42, 0.56, 1.7, 9), Vector3(0, 0, 0), fur, Vector3(PI / 2, 0, 0))
	Kit.put(_trunk, Kit.ball(0.6), Vector3(0, 0.03, 0.75), fur.lightened(0.05))
	Kit.put(_trunk, Kit.ball(0.45), Vector3(0, 0, -0.8), fur)
	Kit.put(_trunk, Kit.ball(0.4), Vector3(0, -0.2, 0.85), Kit.BONE)
	for z: float in [0.7, -0.7]:
		for s: float in [-1.0, 1.0]:
			var leg := Node3D.new()
			leg.position = Vector3(s * 0.36, 1.05, z)
			figure.add_child(leg)
			Kit.put(leg, Kit.tube(0.16, 0.12, 1.0, 7), Vector3(0, -0.5, 0), fur.darkened(0.1))
			Kit.put(leg, Kit.box(Vector3(0.26, 0.14, 0.36)), Vector3(0, -0.98, 0.07), Kit.BONE)
			_legs.append(leg)
	_head = Node3D.new()
	_head.position = Vector3(0, 0.55, 1.15)
	_trunk.add_child(_head)
	Kit.put(_head, Kit.ball(0.45), Vector3(0, 0.15, 0.1), fur)
	Kit.put(_head, Kit.box(Vector3(0.36, 0.28, 0.6)), Vector3(0, 0.05, 0.6), Kit.BONE.darkened(0.08))
	Kit.put(_head, Kit.ball(0.11), Vector3(0, 0.17, 0.92), Kit.SOOT)
	for s: float in [-1.0, 1.0]:
		Kit.put(_head, Kit.ball(0.07), Vector3(s * 0.2, 0.32, 0.45), Kit.AMBER, Vector3.ZERO, 2.0)
		Kit.put(_head, Kit.tube(0.0, 0.04, 0.16, 4), Vector3(s * 0.12, -0.14, 0.82), Color.WHITE, Vector3(PI, 0, 0))
		var ear := Node3D.new()
		ear.position = Vector3(s * 0.36, 0.42, 0.0)
		_head.add_child(ear)
		Kit.put(ear, Kit.box(Vector3(0.75, 0.08, 0.42)), Vector3(s * 0.36, 0, 0), fur.darkened(0.3))
		Kit.put(ear, Kit.tube(0.0, 0.22, 0.5, 4), Vector3(s * 0.9, 0, 0), fur.darkened(0.3), Vector3(0, 0, -s * PI / 2))
		_ears.append(ear)
	# the collar: too big, too red, with a tag
	for i in 2:
		_collar.append(Kit.put(_trunk, Kit.tube(0.6, 0.6, 0.2, 10), Vector3(0, 0.28, 0.98), Color("a02c28"), Vector3(1.05, 0, 0), 0.4 + i * 4.0))
	_collar.append(Kit.put(_trunk, Kit.tube(0.14, 0.14, 0.05, 8), Vector3(0, -0.18, 1.38), Kit.GOLD, Vector3(PI / 2, 0, 0)))
	_tail = Node3D.new()
	_tail.position = Vector3(0, 0.25, -1.1)
	_trunk.add_child(_tail)
	Kit.put(_tail, Kit.tube(0.04, 0.12, 0.9, 6), Vector3(0, 0.4, -0.1), fur, Vector3(-0.4, 0, 0))


func _pose(k: float, dt: float) -> void:
	var run := _speed_now
	var lean := Vector3.ZERO
	var nod := 0.0
	var wag := 0.25 * sin(clock * 5.0)
	var drop := 0.0
	var glow := phase >= 2 or moment in ["glow", "tell", "blow"]
	match moment:
		"asleep":
			drop = -0.5
			nod = 0.5
		"intro", "play":
			wag = sin(clock * 16.0) * 0.8
			nod = -0.15 + sin(clock * 8.0) * 0.08
		"lick":
			wag = sin(clock * 20.0) * 0.9
			nod = sin(clock * 14.0) * 0.25
		"glow", "change":
			lean.x = -0.25 * sin(PI * k)
			nod = -0.5
			wag = 0.0
		"tell":
			wag = 0.0
			match move_id:
				"nip": nod = -0.7 * k
				"pulse":
					nod = -0.9 * k
					lean.x = -0.2 * k
				"dive": lean.x = 0.6 * k
				_:
					lean.x = 0.28 * k # down in front, haunches up
					drop = -0.3 * k
		"blow":
			nod = 0.5 if move_id == "nip" else 0.1
			lean.x = 0.7 if move_id == "dive" else 0.0
			run = 9.0 if move_id == "charge" else run
		"open":
			drop = -0.45
			nod = 0.5
			lean.z = sin(clock * 6.0) * 0.08
		"fallen": # he lies down, and his tail begins to go
			drop = -0.75 * minf(1.0, k * 3.0)
			nod = 0.55
			wag = sin(clock * 6.0) * 0.5 * k
			glow = false
	var e := minf(1.0, dt * 14.0)
	_trunk.rotation = _trunk.rotation.lerp(lean, e)
	_trunk.position.y = lerpf(_trunk.position.y, 1.15 + drop, e)
	_head.rotation.x = lerpf(_head.rotation.x, nod, e)
	_tail.rotation.z = lerpf(_tail.rotation.z, wag, e)
	for i in 4:
		var swing := sin(clock * run * 2.4 + (PI if i in [1, 2] else 0.0)) * minf(0.7, run * 0.12)
		_legs[i].rotation.x = lerpf(_legs[i].rotation.x, swing if lift < 0.5 else 0.6, e)
		_legs[i].position.y = lerpf(_legs[i].position.y, 1.05 + drop * 0.6, e)
	for i in 2:
		var s := -1.0 if i == 0 else 1.0
		var hard := phase == 3 and state != DEAD
		var flap := sin(clock * 11.0) * 0.6 if lift > 0.5 and hard else 0.0
		_ears[i].rotation.z = lerpf(_ears[i].rotation.z, s * (0.35 + flap) if hard else -s * 1.15, e)
		_ears[i].scale = _ears[i].scale.lerp(Vector3.ONE * (2.2 if hard else 1.0), minf(1.0, dt * 3.0))
	if state != DEAD:
		_collar[0].visible = not glow
		_collar[1].visible = glow
		_collar[2].visible = true
