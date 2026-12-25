class_name KeeperOfTolls
extends Boss
## The Keeper of Tolls: the price of a second crossing. What he does is from the story's own page for him:
##  1. He weighs the weapon you last showed him and strikes with its like: a sweep for a blade, a fall for a blunt one, a
##     thrust for one with reach. Then the beam of the scales falls on your side: swap sides.
##  2. The pans are loaded, one and then the other. While one hangs full he is held up by it. Break it, and he stoops.
##  3. The final charge: stand on the empty passenger square to tip the platform, or pay.
## The page gives no numbers. Every number here was chosen for this game, between the Shift Below and Boe.

const BEAM_WARN := 2.2
const BEAM_DMG := 26.0
const CHARGE_WARN := 5.5
const CHARGE_DMG := 34.0
const SQUARE := 1.5
const TIP := 0.8 ## seconds on the square

## which of his blows answers which weapon
const LIKE := {"mace": "fall", "pick": "fall", "axe": "fall", "spear": "thrust", "bow": "thrust", "staff": "thrust"}

var _beam_yaw := 0.0
var _beam_mark: FloorMark
var _square: FloorMark
var _square_at := Vector3.ZERO
var _tipping := 0.0
var _beam_in := 5.0
var _pan_in := 0.0
var _charge_in := 1.0
var _next_pan := 0
var _yoke: Node3D
var _trunk: Node3D
var _staff_arm: Node3D
var _staffs: Dictionary = {}
var _hung: Array[Node3D] = []


func _init() -> void:
	own_hp = 690.0
	greeting = "You have crossed once. The second crossing has a price."
	phase_names = ["", "The scales", "The pans are loaded.", "The final charge"]
	speeds = [0.0, 2.0, 2.3, 2.5]
	size = Vector2(0.85, 3.0)
	word_height = 4.2
	table = {
		"sweep": {"how": How.STRIKE, "tell": 0.85, "lock": 0.6, "turn": 4.0, "r": 3.6, "half": 1.1, "time": 0.3, "dmg": 20, "knock": 2.0, "rest": 0.7},
		"fall": {"how": How.RAY, "tell": 1.0, "lock": 0.6, "turn": 3.5, "len": 4.6, "w": 1.3, "time": 0.2, "dmg": 25, "guard": "block", "knock": 2.4, "rest": 1.0},
		"thrust": {"how": How.RAY, "tell": 0.8, "lock": 0.6, "turn": 4.0, "len": 9.0, "w": 0.7, "time": 0.25, "dmg": 18, "guard": "block", "knock": 2.0, "rest": 0.8},
	}


## The blow that is like the weapon in the hero's hand.
func mirrored() -> String:
	return LIKE.get(str(Play.equipped("main").get("family", "")), "sweep")


func _next(far: float) -> String:
	if phase == 3 and _charge_in <= 0.0:
		_final_charge()
		return ""
	if _beam_in <= 0.0:
		_weigh()
		return ""
	var id := mirrored()
	if far < float(table[id].get("len", table[id].get("r", 3.0))) - 0.6:
		return id
	pause = 0.15
	return ""


func _weigh() -> void:
	_beam_in = 9.0 if phase == 1 else 11.0
	var to := foe_now.global_position - centre
	_beam_yaw = atan2(to.x, to.z)
	_beam_mark = FloorMark.lend()
	word("Swap sides!", 1.8)
	go("weigh", BEAM_WARN)
	state = TELL


func _final_charge() -> void:
	_charge_in = 16.0
	_tipping = 0.0
	# across the ring from the hero, so it has to be walked to
	var to := foe_now.global_position - centre
	var way := atan2(to.x, to.z) + (1.7 if randf() < 0.5 else -1.7)
	_square_at = ground_at(centre + Vector3(sin(way), 0, cos(way)) * 6.0)
	_square = FloorMark.lend()
	_square.tone(FloorMark.HELP)
	word("The final charge!", 2.0)
	Events.subtitle.emit(str(def.name), "One place is empty. Somebody has not paid for it.", 3.5)
	go("charge", CHARGE_WARN)


func _special(k: float, dt: float) -> void:
	match moment:
		"weigh":
			_beam_mark.fan(ground_at(centre), _beam_yaw, ring_r, PI / 2, k)
			if t <= 0.0:
				_put_down()
				Events.impact.emit(0.8, centre)
				for f in fighters():
					var to := f.global_position - centre
					if absf(angle_difference(_beam_yaw, atan2(to.x, to.z))) < PI / 2 and span(to) < ring_r:
						_give(f, BEAM_DMG, "none", 2.4, centre)
				recover(0.9)
		"charge":
			_square.circle(_square_at, SQUARE, _tipping / TIP)
			var on := false
			for f in fighters():
				on = on or span(f.global_position - _square_at) < SQUARE
			_tipping = _tipping + dt if on else 0.0
			if _tipping >= TIP:
				_put_down()
				word("The platform tips!", 2.0)
				Events.impact.emit(0.9, global_position)
				open_up(4.5)
			elif t <= 0.0:
				_put_down()
				word("Paid.", 1.4)
				Events.impact.emit(1.0, centre)
				for f in fighters():
					_give(f, CHARGE_DMG, "none", 3.0, centre)
				recover(1.2)
		_:
			recover(0.0)


func _fight(dt: float) -> void:
	_beam_in -= dt
	_charge_in -= dt if phase == 3 else 0.0
	if phase >= 2 and standing() == 0 and moment != "open":
		_pan_in -= dt
		if _pan_in <= 0.0:
			_pan_in = 9.0
			_load_pan()


func _load_pan() -> void:
	var s := -1.0 if _next_pan == 0 else 1.0
	adds[_next_pan].rise(ground_at(centre + Vector3(s * 5.5, 0, -1.0)))
	_next_pan = 1 - _next_pan
	word("A pan is loaded. Break it!", 1.8)


func _pan_broken(_f: Brawler) -> void:
	if state == DEAD:
		return
	_put_down()
	word("The scales swing!", 1.6)
	open_up(3.0)


## The loaded pan nearest to being the hero's business, or null.
func in_the_way() -> Brawler:
	for a in adds:
		if a.up:
			return a
	return null


## Which way is out of the falling beam, or onto the empty square. Nothing to fear: zero.
func safe_way(at: Vector3) -> Vector3:
	if moment == "weigh":
		var to := at - centre
		if absf(angle_difference(_beam_yaw, atan2(to.x, to.z))) < PI / 2 + 0.15 or span(to) < 0.8:
			return -Vector3(sin(_beam_yaw), 0, cos(_beam_yaw))
	elif moment == "charge":
		var to := _square_at - at
		to.y = 0.0
		return to.normalized() if to.length() > 0.5 else to.normalized() * 0.01
	return Vector3.ZERO


func _price(amount: float, how: String, behind: bool) -> float:
	return super(amount, how, behind) * (0.4 if standing() > 0 and moment != "open" else 1.0)


func _put_down() -> void:
	if _beam_mark:
		Spare.give(_beam_mark)
		_beam_mark = null
	if _square:
		Spare.give(_square)
		_square = null


func _tidy() -> void:
	_put_down()
	_beam_in = 5.0
	_pan_in = 0.0
	_charge_in = 1.0
	_next_pan = 0


# ------------------------------------------------------------------ the shape of it

func _build() -> void:
	company("pan", 2)
	for a in adds:
		a.fell.connect(_pan_broken)
	var robe := Color("3d3548")
	_trunk = Node3D.new()
	figure.add_child(_trunk)
	Kit.put(_trunk, Kit.tube(0.42, 0.95, 2.1, 9), Vector3(0, 1.05, 0), robe)
	Kit.put(_trunk, Kit.tube(0.5, 0.42, 0.5, 9), Vector3(0, 2.2, 0), robe.lightened(0.08))
	Kit.put(_trunk, Kit.box(Vector3(0.34, 1.7, 0.08)), Vector3(0, 1.2, 0.72), Kit.BONE.darkened(0.2), Vector3(-0.24, 0, 0))
	for i in 4:
		Kit.put(_trunk, Kit.tube(0.11, 0.11, 0.04, 8), Vector3(0, 1.75 - i * 0.32, 0.66 + i * 0.08), Kit.GOLD, Vector3(PI / 2 - 0.24, 0, 0))
	# a face that is one great coin, with a slot for a mouth
	Kit.put(_trunk, Kit.ball(0.36), Vector3(0, 2.75, -0.08), robe.darkened(0.3))
	Kit.put(_trunk, Kit.tube(0.33, 0.33, 0.1, 12), Vector3(0, 2.75, 0.24), Kit.GOLD, Vector3(PI / 2, 0, 0))
	Kit.put(_trunk, Kit.box(Vector3(0.06, 0.3, 0.03)), Vector3(0, 2.7, 0.3), Kit.SOOT)
	for s: float in [-1.0, 1.0]:
		Kit.put(_trunk, Kit.ball(0.045), Vector3(s * 0.15, 2.83, 0.3), Kit.AMBER, Vector3.ZERO, 2.4)
	# the beam of the scales, borne across his shoulders
	_yoke = Node3D.new()
	_yoke.position = Vector3(0, 2.4, -0.15)
	_trunk.add_child(_yoke)
	Kit.put(_yoke, Kit.box(Vector3(4.2, 0.16, 0.2)), Vector3.ZERO, Kit.TIMBER)
	Kit.put(_yoke, Kit.box(Vector3(0.5, 0.26, 0.28)), Vector3.ZERO, Kit.COPPER)
	for s: float in [-1.0, 1.0]:
		var hung := Node3D.new()
		hung.position = Vector3(s * 2.0, 0, 0)
		_yoke.add_child(hung)
		for x: float in [-1.0, 1.0]:
			Kit.put(hung, Kit.box(Vector3(0.04, 0.95, 0.04)), Vector3(x * 0.18, -0.48, 0), Kit.SOOT, Vector3(0, 0, x * 0.36))
		Kit.put(hung, Kit.tube(0.46, 0.2, 0.18, 10), Vector3(0, -1.0, 0), Kit.COPPER)
		_hung.append(hung)
	# the arm, and the three likenesses it can carry
	_staff_arm = Node3D.new()
	_staff_arm.position = Vector3(-0.55, 2.1, 0.1)
	_trunk.add_child(_staff_arm)
	Kit.put(_staff_arm, Kit.tube(0.16, 0.11, 0.9, 7), Vector3(0, 0, 0.42), robe.lightened(0.05), Vector3(PI / 2, 0, 0))
	Kit.put(_staff_arm, Kit.ball(0.12), Vector3(0, 0, 0.9), Kit.BONE)
	for id: String in table:
		var w := Node3D.new()
		w.position = Vector3(0, 0, 0.9)
		_staff_arm.add_child(w)
		_staffs[id] = w
		w.visible = id == "sweep"
	Kit.put(_staffs.sweep, Kit.box(Vector3(0.06, 0.24, 2.0)), Vector3(0, 0, 1.2), Kit.BONE)
	Kit.put(_staffs.sweep, Kit.box(Vector3(0.6, 0.08, 0.1)), Vector3(0, 0, 0.18), Kit.GOLD)
	Kit.put(_staffs.fall, Kit.tube(0.05, 0.05, 2.0, 6), Vector3(0, 0, 0.9), Kit.TIMBER, Vector3(PI / 2, 0, 0))
	Kit.put(_staffs.fall, Kit.box(Vector3(0.5, 1.0, 0.5)), Vector3(0, 0, 1.9), Kit.COPPER)
	Kit.put(_staffs.thrust, Kit.tube(0.04, 0.04, 3.2, 6), Vector3(0, 0, 1.4), Kit.TIMBER, Vector3(PI / 2, 0, 0))
	Kit.put(_staffs.thrust, Kit.tube(0.0, 0.14, 0.7, 5), Vector3(0, 0, 3.3), Kit.BONE, Vector3(PI / 2, 0, 0))


func _pose(k: float, dt: float) -> void:
	var step := sin(clock * 4.0) if _speed_now > 0.0 else 0.0
	var lean := Vector3(0.04, 0, step * 0.04)
	var arm := Vector3(0.5, 0, 0)
	var yoke := sin(clock * 1.4) * 0.05
	var drop := 0.0
	match moment:
		"asleep":
			lean.x = 0.2
			arm.x = 1.2
		"tell":
			lean = Vector3(-0.15 * k, 0.8 * k if move_id == "sweep" else 0.0, 0)
			arm = Vector3(-1.9 * k, 0, 0) if move_id == "fall" else Vector3(0.0, -0.9 * k if move_id == "sweep" else 0.0, 0)
		"blow":
			lean = Vector3(0.3, lerpf(0.8, -0.7, minf(1.0, k * 2.5)) if move_id == "sweep" else 0.0, 0)
			arm = Vector3(0.45, lerpf(-0.9, 0.9, minf(1.0, k * 2.5)) if move_id == "sweep" else 0.0, 0)
		"weigh": # the end of the beam on the hero's side goes down
			arm.x = -1.2
			var side := sin(angle_difference(yaw, _beam_yaw))
			yoke = (-0.55 if side >= 0.0 else 0.55) * (1.0 - k) if k < 0.85 else (0.75 if side >= 0.0 else -0.75)
			lean.x = -0.2
		"charge":
			arm.x = -1.8
			lean.x = -0.25
			yoke = sin(clock * (6.0 + k * 20.0)) * 0.12
		"change":
			yoke = sin(clock * 10.0) * 0.3
			lean.x = -0.2
		"open":
			lean.x = 0.6
			drop = -0.35
			yoke = 0.55
			arm.x = 0.9
		"fallen":
			lean.x = 1.1 * minf(1.0, k * 2.0)
			drop = -0.7 * minf(1.0, k * 2.0)
			yoke = 0.8 * k
	var e := minf(1.0, dt * (22.0 if moment == "blow" else 9.0))
	_trunk.rotation = _trunk.rotation.lerp(lean, e)
	_staff_arm.rotation = _staff_arm.rotation.lerp(arm, e)
	_yoke.rotation.z = lerpf(_yoke.rotation.z, yoke, e)
	figure.position.y = lerpf(figure.position.y, drop, e)
	for h in _hung:
		h.rotation.z = -_yoke.rotation.z
	if moment == "walk":
		var id := mirrored()
		for w: String in _staffs:
			_staffs[w].visible = w == id
