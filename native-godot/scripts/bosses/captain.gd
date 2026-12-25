class_name Captain
extends Duelist
## The captain's duel in three parts (web/src/game/play/bosses/finlay.ts). Finlay fights it; Stevie and the Grave King
## fight the same one with their own weapon, words and weight, as in the browser game.
##  1. Runs of two or three blows, and a guard that answers whoever swings into it from the front.
##  2. Faster: a lunge across the ring, a leap, a hop back out of your reach.
##  3. The rite: a circle under every hero. Leave it, and he is winded. It comes again every 45 seconds.

const WEAK := 2.5
const AGAIN := 45.0

var who := "finlay"
var rite_line := "Smell my fingers."
var rite_dmg := 42.0
var rite_wait := 5.0
var strength := 1.0
var _rite_in := 0.0
var _rite_down := false
var _hits: Array[float] = []


func _init() -> void:
	greeting = "You're late."
	phase_names = ["", "The captain", "Helm off", "The rite"]
	steps = [0.6, 0.25]
	speeds = [0.0, 2.6, 3.6, 4.1]
	runs = [0, 2, 3, 3]
	harder = [0, 0, 2, 4]
	rush_from = 2
	size = Vector2(0.6, 2.1)
	word_height = 3.1
	blows([16, 16, 22], 0.55, 0.45)
	table.rush = {"how": How.RUSH, "tell": 0.6, "lock": 0.65, "turn": 5.0, "speed": 23.8, "time": 0.42, "r": 1.6, "w": 1.1, "dmg": 24, "guard": "block", "knock": 3.0, "rest": 0.7}
	table.leap = {"how": How.LEAP, "tell": 0.5, "lock": 0.4, "r": 2.8, "time": 0.42, "high": 2.4, "dmg": 30, "guard": "block", "knock": 3.2, "open": 1.2, "open_word": ""}
	table.riposte = {"how": How.STRIKE, "tell": 0.3, "lock": 1.0, "turn": 9.0, "r": 3.4, "half": 1.0, "time": 0.22, "dmg": 22, "knock": 2.4, "rest": 0.5}


func might() -> float:
	return strength


func _next(far: float) -> String:
	if phase == 1 and far < 3.4 and randf() < 0.3:
		go("guard", 2.0)
		return ""
	var id := super(far)
	if id == "cut0":
		_run = 3 if phase == 3 or randf() < (0.45 if phase == 1 else 0.6) else 2
	return id


func _phase_due() -> bool:
	if super():
		return true
	if phase == 3 and _rite_in >= AGAIN:
		_rite()
		return true
	return false


func _on_phase(n: int) -> void:
	if n == 3:
		_rite()
	else:
		super(n)


func _rite() -> void:
	_rite_in = 0.0
	_rite_down = false
	word(phase_names[3], 1.6)
	Events.subtitle.emit(str(GameData.bosses[boss_id].name), rite_line, 3.0)
	go("rite", 1.3 + rite_wait + 0.2)


func _special(k: float, dt: float) -> void:
	match moment:
		"guard":
			turn_to(foe_now.global_position, 1.3, dt)
			var to := foe_now.global_position - global_position
			# getting round behind him breaks his guard
			if t <= 0.0 or absf(angle_difference(yaw, atan2(to.x, to.z))) > 1.9:
				recover(0.1)
		"rite":
			if not _rite_down and k * dur >= 1.3:
				_rite_down = true
				for f in fighters():
					drop_on(ground_at(f.global_position), 2.2, rite_wait, rite_dmg)
			if t <= 0.0:
				word("Weak!", 1.6)
				open_up(WEAK)
		_:
			super(k, dt)


func _fight(dt: float) -> void:
	super(dt)
	if phase == 3 and moment != "rite":
		_rite_in += dt


func _price(amount: float, how: String, behind: bool) -> float:
	return amount * 0.1 if moment == "guard" and not behind else super(amount, how, behind)


func _felt(n: int, how: String, behind: bool) -> void:
	if moment == "guard" and not behind:
		word("Guarded!", 1.0)
		use_move("riposte")
		return
	super(n, how, behind)
	# three quick hits and he hops back out of reach
	_hits.append(clock)
	while not _hits.is_empty() and clock - _hits[0] > 1.6:
		_hits.pop_front()
	if phase >= 2 and moment == "walk" and _hits.size() >= 3:
		_hits.clear()
		hop(_inside(global_position - forward() * 4.0, 1.4), 0.0, 0.45)


func _tidy() -> void:
	super()
	_rite_in = 0.0
	_hits.clear()


func _own_pose(k: float) -> Dictionary:
	match moment:
		"guard": return {"lean": Vector3(0.1, 0.45, 0), "up": -1.75, "off": -1.5}
		"rite": return {"lean": Vector3(-0.2, 0, 0), "up": -0.4, "off": -2.8 * minf(1.0, k * 5.0), "nod": -0.3}
	return {}


func _build() -> void:
	match who:
		"stevie": _stevie()
		"grave_king": _grave_king()
		_: _finlay()


func _finlay() -> void:
	body(2.1, 1.05, Color("3c3f4c"), Color("26262e"), Color("d9b08c"))
	for s: float in [-1.0, 1.0]:
		Kit.put(figure, Kit.ball(0.27), Vector3(s * 0.48, 1.68, 0), Color("565a68"))
	Kit.put(figure, Kit.box(Vector3(0.95, 1.45, 0.06)), Vector3(0, 0.95, -0.42), Color("5b2430"), Vector3(0.12, 0, 0))
	Kit.put(figure, Kit.tube(0.09, 0.09, 0.05, 8), Vector3(0, 1.45, 0.4), Kit.GOLD, Vector3(PI / 2, 0, 0))
	Kit.put(skull, Kit.ball(0.215), Vector3(0, 0.2, -0.05), Color("d8c078"))
	var helm := Node3D.new()
	helm.name = "Helm"
	skull.add_child(helm)
	Kit.put(helm, Kit.tube(0.16, 0.25, 0.42, 8), Vector3(0, 0.2, 0.0), Color("4c4f5a"))
	Kit.put(helm, Kit.box(Vector3(0.3, 0.05, 0.05)), Vector3(0, 0.2, 0.23), Kit.AMBER, Vector3.ZERO, 1.6)
	_blade(2.1, 1.5, Color("aeb2bd"))


func _stevie() -> void:
	body(2.3, 1.1, Color("9fb8cc"), Color("3d4d6b"), Color("d9a982"))
	Kit.put(figure, Kit.box(Vector3(0.62, 0.95, 0.06)), Vector3(0, 1.05, 0.46), Kit.BONE)
	Kit.put(figure, Kit.box(Vector3(0.2, 0.12, 0.02)), Vector3(0.12, 1.25, 0.5), Color("a03038"))
	Kit.put(skull, Kit.ball(0.22), Vector3(0, 0.22, -0.05), Color("5a4030"))
	Kit.put(skull, Kit.box(Vector3(0.42, 0.13, 0.5)), Vector3(0, 0.38, 0.03), Color("a03038"))
	var h := hand(2.3)
	Kit.put(h, Kit.tube(0.035, 0.045, 1.1, 6), Vector3(0, 0, 0.45), Kit.TIMBER, Vector3(PI / 2, 0, 0))
	Kit.put(h, Kit.box(Vector3(0.62, 0.05, 0.75)), Vector3(0, 0, 1.3), Color("9aa0a8"))
	Kit.put(h, Kit.tube(0.2, 0.22, 0.09, 10), Vector3(0, 0.07, 1.3), Color("5a3422"))


func _grave_king() -> void:
	body(2.35, 1.1, Color("5a6a58"), Color("3a4238"), Kit.BONE)
	for s: float in [-1.0, 1.0]:
		Kit.put(figure, Kit.box(Vector3(0.5, 0.2, 0.5)), Vector3(s * 0.55, 1.95, 0), Color("7a8672"), Vector3(0, 0, -s * 0.3))
	for i in 4:
		Kit.put(figure, Kit.box(Vector3(0.55 - i * 0.05, 0.05, 0.06)), Vector3(0, 1.75 - i * 0.13, 0.42 - i * 0.02), Kit.BONE)
	Kit.put(figure, Kit.box(Vector3(1.1, 1.7, 0.05)), Vector3(0, 1.05, -0.48), Color("2f3a34"), Vector3(0.12, 0, 0))
	# the spears of the war that killed him, still in his back
	for i in 3:
		Kit.put(figure, Kit.tube(0.025, 0.025, 1.6, 5), Vector3(-0.3 + i * 0.3, 2.2, -0.6), Kit.TIMBER, Vector3(-0.6, 0, 0.35 - i * 0.35))
	Kit.put(skull, Kit.tube(0.24, 0.22, 0.12, 7), Vector3(0, 0.33, 0), Kit.GOLD)
	for i in 6:
		var a := TAU * i / 6
		Kit.put(skull, Kit.tube(0.0, 0.05, 0.26, 4), Vector3(sin(a) * 0.2, 0.48, cos(a) * 0.2), Kit.GOLD)
	_blade(2.35, 1.8, Color("8fa08c"))


func _blade(tall: float, long: float, steel: Color) -> void:
	var h := hand(tall)
	Kit.put(h, Kit.tube(0.03, 0.03, 0.4, 6), Vector3.ZERO, Kit.TIMBER, Vector3(PI / 2, 0, 0))
	Kit.put(h, Kit.box(Vector3(0.5, 0.06, 0.08)), Vector3(0, 0, 0.2), Kit.GOLD)
	Kit.put(h, Kit.box(Vector3(0.05, 0.17, long)), Vector3(0, 0, 0.22 + long / 2), steel)


func _pose(k: float, dt: float) -> void:
	super(k, dt)
	if who == "finlay":
		skull.get_child(skull.get_child_count() - 1).visible = phase == 1
