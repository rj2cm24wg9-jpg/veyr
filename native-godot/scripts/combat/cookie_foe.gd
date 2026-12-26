extends BossFoe
## Evil Toy Penguin Caller Cookie (web/src/game/play/boss.ts).
##  1. Waddles, pecks, slides on its belly, rings for its toys.
##  2. The coat opens: it bows first, then spins; its button eyes burn a line across the ring.
##  3. Up on the music box: toys fall where you stand, and it throws itself down at you. Then it is dizzy: strike.

const BOX_TOP := 2.15
const BOX_R := 1.1
const BEHIND := Vector3(0, 0, -4.6) ## the box stands behind it, from where the road comes in
const ENRAGED := 0.15
const TOYS := [Color("8e2f35"), Color("b08a3e"), Color("4f6b72"), Color("5d6138")]

var _on_box := false
var _call_in := 5.0
var _drop_in := 0.5
var _coat := 0.0
var _spin := 0.0
var _arms: Node3D
var _beam: MeshInstance3D
var _box: StaticBody3D
var _lid: Node3D


func _init() -> void:
	greeting = "Caller Cookie, button and bow, count the toys and don't be slow."
	phase_words = ["", "", "The coat opens.", "Cookie climbs the music box!"]
	walk = [0.0, 2.3, 2.9, 0.0]
	var peck: Dictionary = GameData.table("boss_moves").cookie.peck
	var beam: Dictionary = GameData.table("boss_moves").cookie.beam
	moves = {
		"peck": {"how": How.FAN, "tell": peck.tell, "lock": peck.lockAt, "turn": 4.0, "r": peck.reach, "half": peck.half, "time": 0.3, "dmg": 14, "rest": 1.0, "parry": true},
		"slide": {"how": How.RUSH, "tell": 0.75, "lock": 0.6, "turn": 5.0, "speed": 13.0, "time": 1.05, "r": 1.7, "dmg": 16, "rest": 1.0, "bump": 1.8},
		"spin": {"how": How.SPIN, "tell": 0.8, "lock": 1.0, "turn": 1.0, "r": 3.5, "time": 1.8, "every": 0.45, "dmg": 10, "open": 1.4},
		"beam": {"how": How.RAY, "tell": 0.95, "lock": 0.65, "turn": 3.0, "r": beam.reach, "half": beam.half, "time": 0.55, "dmg": 18, "rest": 0.9},
		"slam": {"how": How.LEAP, "tell": 1.15, "lock": 0.5, "turn": 4.0, "r": 4.3, "time": 0.65, "high": 4.5, "dmg": 22, "open": 2.0},
		"call": {"how": How.CALL, "tell": 1.4, "time": 0.1, "rest": 0.5},
	}


func _ready() -> void:
	# made here, not with him: one who never enters the world leaves nothing behind
	_arms = Node3D.new()
	_box = StaticBody3D.new()
	_lid = Node3D.new()
	super()
	_build_arms()
	_build_box()
	_beam = Kit.put(self, Kit.tube(1.0, 1.0, 1.0, 8), Vector3.ZERO, Color("ff9a3c"), Vector3.ZERO, 1.6)
	_beam.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_beam.hide()


func _next(far: float) -> String:
	if phase == 3 and not _on_box:
		_climb()
		return ""
	if _call_in <= 0.0 and standing().size() < _most_toys():
		return "call"
	if _on_box:
		return "slam" if dice.randf() < 0.45 else "beam"
	if phase == 2 and far < 6.0 and dice.randf() < 0.55:
		return "spin"
	if phase == 2 and far > 4.0 and dice.randf() < 0.6:
		return "beam"
	if far < 3.4:
		return "peck"
	if far > 5.5 and dice.randf() < 0.65:
		return "slide"
	return ""


func _most_toys() -> int:
	return 2 if company.size() >= 2 else 1


func _called() -> void:
	_call_in = 14.0
	var up := standing()
	if company.size() >= 2: # one of each for a party
		for kind_: String in ["soldier", "mouse"]:
			if not up.any(func(f: SliceFoe) -> bool: return f.kind == kind_):
				call_up(kind_, 1)
	elif up.is_empty():
		call_up("soldier" if dice.randf() < 0.7 else "mouse", 1)


## Somebody that green who comes alone is let off lightly.
func _might() -> float:
	return 0.7 if company.size() < 2 and not target is Friend and target.get("progress") is Progress and (target.get("progress") as Progress).level() < 3 else 1.0


func _climb() -> void:
	move = ""
	_safe = 1.3
	_rest = 1.3
	_enter(RECOVER)
	_jump(_box.global_position + Vector3(0, BOX_TOP + 0.02, 0), 3.0, 1.3)


func _landed_from_air() -> void:
	if state == RECOVER:
		_on_box = true
		_drop_in = 0.5
		_call_in = maxf(_call_in, 2.0)
		_cool = 0.3
		_thud(0.3)


func _fight(dt: float) -> void:
	_call_in -= dt
	if not _on_box or state != CHASE:
		return
	_drop_in -= dt
	if _drop_in <= 0.0:
		var angry := hp <= max_hp * ENRAGED
		_drop_in = 2.8 if angry else 4.2
		_cool = maxf(_cool, 1.15)
		var from := (target.global_position - _post) * Vector3(1, 0, 1)
		drop(_post + from.limit_length(arena - 1.0), 1.7, 1.15, 15.0)
		if angry:
			Fx.number("The music box winds faster!", global_position + Vector3(0, 3.6, 0), "info")


func _began(what: String, s: int) -> void:
	if what != "slam":
		return
	if s == STRIKE:
		_on_box = false


## It never comes down on its own box.
func _jump(to: Vector3, high: float, time: float) -> void:
	if move == "slam":
		var off := (to - _box.global_position) * Vector3(1, 0, 1)
		if off.length() < 2.4:
			to = _box.global_position + (off.normalized() if off.length() > 0.1 else Vector3.BACK) * 2.4
			to.y = _ground(to)
	super(to, high, time)


## Up there a blade hardly reaches it.
func _price(n: float) -> float:
	return n * (1.0 if burnt else 0.5) if _on_box else super(n)


func in_the_back(from: Vector3) -> bool:
	return super(from) and not _on_box


func _falling() -> Node3D:
	var n := Node3D.new()
	var b := Kit.put(n, Kit.box(Vector3.ONE * 1.1), Vector3(0, 0.6, 0), TOYS.pick_random(), Vector3(randf(), randf(), 0))
	Kit.put(b, Kit.box(Vector3(1.14, 0.18, 1.14)), Vector3.ZERO, Kit.BONE)
	return n


func _tidy() -> void:
	_on_box = false
	_call_in = 5.0
	if _beam:
		_beam.hide()


func fall() -> void:
	if state == DEAD:
		return
	super()
	_box.collision_layer = 0
	create_tween().tween_property(_box, "global_position:y", _box.global_position.y - BOX_TOP - 1.0, 2.2).set_ease(Tween.EASE_IN)


# ---------------------------------------------------------------- what is seen

func _show(k: float, dt: float) -> void:
	var lean := 0.0 # back is more than nothing, forward less
	var sway := 0.0
	var turning := false
	_coat = move_toward(_coat, 1.0 if phase >= 2 else 0.0, dt)
	match state:
		CHASE:
			sway = sin(_clock * 7.0) * 0.14 if phase < 3 else sin(_clock * 3.0) * 0.05
		TELL:
			match move:
				"peck":
					lean = 0.45 * k
				"slide":
					lean = -0.4 * k
				"spin":
					lean = -0.7 * sin(PI * k)
				"slam":
					lean = 0.3 * k
				"call":
					sway = sin(_clock * 18.0) * 0.12
		STRIKE:
			match move:
				"peck":
					lean = -0.7 * sin(PI * minf(1.0, k + 0.25))
				"slide":
					lean = -1.35
				"spin":
					turning = true
				"slam":
					lean = lerpf(0.4, -0.9, k)
		RECOVER:
			if dizzy:
				lean = 0.15
				sway = sin(_clock * 5.0) * 0.26
			elif move == "" and _safe <= 0.0: # struck in the back
				lean = -0.5 * maxf(0.0, 1.0 - _clock / REEL)
	_spin = _spin + dt * 16.0 if turning else lerp_angle(_spin, 0.0, minf(1.0, dt * 6.0))
	var soon := minf(1.0, dt * 16.0)
	_body.rotation = Vector3(lerpf(_body.rotation.x, lean, soon), _spin, lerpf(_body.rotation.z, sway, soon))
	var out := _coat * (1.0 if move == "spin" and state in [TELL, STRIKE] else 0.45)
	_arms.visible = out > 0.05
	_arms.scale = Vector3.ONE * maxf(0.01, lerpf(_arms.scale.x, out, soon))
	_lid.rotation.x = -0.12 + (sin(Time.get_ticks_msec() * 0.008) * 0.08 if phase == 3 and state != IDLE else 0.0)
	_show_beam()


## A thread of light while it aims, a bar of it when it strikes.
func _show_beam() -> void:
	_beam.visible = move == "beam" and state in [TELL, STRIKE]
	if not _beam.visible:
		return
	var from := Vector3(0, 2.05, -0.5)
	var way := Vector3(0, 0.3 - (global_position.y - _box.global_position.y), -float(moves.beam.r)) - from
	var thick := 0.03 if state == TELL else 0.09 + sin(_clock * 60.0) * 0.02
	_beam.transform = Transform3D(Basis(Quaternion(Vector3.UP, way.normalized())).scaled_local(Vector3(thick, way.length(), thick)), from + way * 0.5)


## What the coat hides: a brass spine with too many arms.
func _build_arms() -> void:
	_arms.position = Vector3(0, 1.15, 0)
	_body.add_child(_arms)
	for i in 4:
		var limb := Node3D.new()
		limb.rotation.y = i * TAU / 4 + 0.6
		_arms.add_child(limb)
		var up := (i % 2) * 0.35
		Kit.put(limb, Kit.box(Vector3(0.08, 0.08, 1.9)), Vector3(0, up, -1.2), Kit.GOLD)
		Kit.put(limb, Kit.tube(0.0, 0.13, 0.6, 5), Vector3(0, up, -2.4), Kit.BONE, Vector3(-PI / 2, 0, 0))
	_arms.scale = Vector3.ONE * 0.01
	_arms.hide()


func _build_box() -> void:
	_box.top_level = true
	_box.collision_layer = 1
	_box.collision_mask = 0
	add_child(_box)
	_box.global_position = _post + BEHIND
	var shape := CollisionShape3D.new()
	var c := CylinderShape3D.new()
	c.radius = BOX_R
	c.height = BOX_TOP
	shape.shape = c
	shape.position.y = BOX_TOP / 2
	_box.add_child(shape)
	var wine := Color("6b2c34")
	Kit.put(_box, Kit.tube(BOX_R, BOX_R + 0.15, BOX_TOP - 0.1, 8), Vector3(0, BOX_TOP / 2 - 0.05, 0), wine)
	Kit.put(_box, Kit.tube(BOX_R + 0.18, BOX_R + 0.18, 0.14, 8), Vector3(0, BOX_TOP - 0.08, 0), Kit.GOLD)
	Kit.put(_box, Kit.tube(BOX_R + 0.28, BOX_R + 0.28, 0.16, 8), Vector3(0, 0.08, 0), Kit.GOLD)
	for i in 8:
		var a := TAU * (i + 0.5) / 8
		Kit.put(_box, Kit.box(Vector3(0.12, 1.2, 0.06)), Vector3(sin(a), 0, cos(a)) * (BOX_R + 0.06) + Vector3(0, 1.05, 0), Kit.AMBER, Vector3(0, a, 0), 1.6)
	_lid.position = Vector3(0, BOX_TOP, -BOX_R - 0.1)
	_box.add_child(_lid)
	Kit.put(_lid, Kit.box(Vector3(1.9, 1.7, 0.12)), Vector3(0, 0.85, 0), wine)
	Kit.put(_lid, Kit.box(Vector3(1.5, 1.3, 0.04)), Vector3(0, 0.85, 0.08), Kit.GOLD)
