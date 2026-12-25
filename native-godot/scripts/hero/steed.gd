class_name Steed
extends Node3D
## The steed: from level 5 a whistle brings a horse under the open sky. It is for travel, not for fighting: a blow throws
## the rider, and swinging, rolling, guarding or casting gets down first (web/src/game/data/steed.ts).

const COAT := Color("7a5a42")

var _t: Dictionary
var _call := 0.0
var _legs: Array[Node3D] = []
var _neck: Node3D
var _tail: Node3D
var _phase := 0.0


func _ready() -> void:
	_t = Moves.table().steed
	_build()
	hide()
	Game.hero.steed = self
	Pad.action.connect(_on_action)
	Events.hero_struck.connect(func(n: int, _how: String, _from: Vector3) -> void:
		if n > 0 and Game.hero.riding:
			get_down(true))
	Events.zone_left.connect(func(_z: String) -> void: get_down())
	Events.hero_fell.connect(func() -> void: get_down())


## Why it will not come now; "" if it will, " " if there is nothing to say about it.
func refusal() -> String:
	var h := Game.hero
	if Game.level() < int(_t.level):
		return "No steed answers yet. One is yours at level %d." % int(_t.level)
	if Game.online:
		return "Steeds are single-player only for now: the shared realm does not carry riders yet."
	if h.hp <= 0.0:
		return " "
	if _t.indoor.has(Game.zone):
		return "No horse will come in here. Whistle under the open sky."
	if h.fighting > 0.0:
		return "Your steed will not come into a fight."
	return " " if h.arms.action not in ["", "charge"] else ""


func whistle() -> bool:
	if Game.hero.riding or _call > 0.0:
		get_down()
		return false
	var why := refusal()
	if why:
		if why != " ":
			Game.say(why)
		return false
	_call = float(_t.call)
	Game.hero.arms.drop()
	Game.say("You whistle. Hooves on the road.")
	return true


func get_down(thrown := false) -> void:
	_call = 0.0
	if not Game.hero or not Game.hero.riding:
		return
	Game.hero.riding = false
	hide()
	Pad.rumble(0.6 if thrown else 0.2, 0.2, 0.15)
	if thrown:
		Game.say("You are thrown from the saddle!", "bad")


## Ground speed for a lean of the stick, 0 to 1.
func pace(lean: float, gallop: bool) -> float:
	return 0.0 if lean <= 0.08 else (float(_t.gallop) if gallop else float(_t.trot) * minf(1.0, lean * 1.25))


func turn_rate() -> float:
	return float(_t.turn)


func tires() -> float:
	return float(_t.stamina)


func seat() -> float:
	return float(_t.saddle) - float(_t.hip) + sin(_phase * 2.0) * 0.05 * minf(1.0, Game.hero.speed() / 6.0)


func _on_action(a: String, down: bool) -> void:
	if not down or not Game.playing or not Game.hero.controls:
		return
	if a == "steed":
		whistle()
	elif Game.hero.riding and a in ["attack", "dodge", "block"]:
		get_down()


func _physics_process(dt: float) -> void:
	var h := Game.hero
	if h == null:
		return
	if _call > 0.0:
		_call -= dt
		if _call <= 0.0 and refusal() == "":
			h.riding = true
			h.arms.drop()
			show()
			Pad.rumble(0.3, 0.2, 0.12)
	if not h.riding:
		return
	var v := h.speed()
	global_position = h.global_position
	rotation.y = h.facing
	_phase += v * dt * 1.25
	var stride := minf(1.0, v / 8.0)
	var gallop := v > float(_t.trot) * 1.05
	for i in 4:
		# at a trot the diagonal pairs move together, at a gallop the front pair follows the hind
		var off := (0.6 if i % 2 else 0.0) + (PI if i >= 2 else 0.0) if gallop else (PI if i in [0, 3] else 0.0)
		_legs[i].rotation.x = sin(_phase + off) * 0.75 * stride
	_neck.rotation.x = 0.55 + sin(_phase * 2.0) * 0.08 * stride + 0.25 * stride
	_tail.rotation.x = 0.35 + 0.6 * stride


func _build() -> void:
	var dark := COAT.darkened(0.45)
	Kit.put(self, Kit.tube(0.27, 0.3, 1.25, 10), Vector3(0, 1.02, -0.05), COAT, Vector3(PI / 2, 0, 0))
	Kit.put(self, Kit.ball(0.31), Vector3(0, 1.04, -0.62), COAT)
	Kit.put(self, Kit.ball(0.29), Vector3(0, 1.02, 0.55), COAT)
	_neck = Node3D.new()
	_neck.position = Vector3(0, 1.15, 0.65)
	add_child(_neck)
	Kit.put(_neck, Kit.tube(0.12, 0.2, 0.75, 8), Vector3(0, 0.3, 0), COAT)
	Kit.put(_neck, Kit.box(Vector3(0.05, 0.72, 0.12)), Vector3(0, 0.36, -0.17), dark)
	Kit.put(_neck, Kit.tube(0.075, 0.13, 0.5, 8), Vector3(0, 0.66, 0.2), COAT, Vector3(1.75, 0, 0))
	for s: float in [-0.07, 0.07]:
		Kit.put(_neck, Kit.tube(0.0, 0.035, 0.14, 5), Vector3(s, 0.82, 0.0), COAT)
	for i in 4:
		var leg := Node3D.new()
		leg.position = Vector3(0.17 if i % 2 else -0.17, 0.95, 0.52 if i < 2 else -0.62)
		add_child(leg)
		Kit.put(leg, Kit.tube(0.1, 0.055, 0.5, 7), Vector3(0, -0.22, 0), COAT)
		Kit.put(leg, Kit.tube(0.05, 0.045, 0.42, 7), Vector3(0, -0.66, 0), dark)
		Kit.put(leg, Kit.tube(0.05, 0.075, 0.09, 7), Vector3(0, -0.9, 0), Kit.SOOT)
		_legs.append(leg)
	_tail = Node3D.new()
	_tail.position = Vector3(0, 1.15, -0.88)
	add_child(_tail)
	Kit.put(_tail, Kit.tube(0.05, 0.1, 0.7, 6), Vector3(0, -0.32, 0), dark)
	Kit.put(self, Kit.box(Vector3(0.62, 0.05, 0.72)), Vector3(0, 1.3, -0.02), Color("6a2f30"))
	Kit.put(self, Kit.box(Vector3(0.36, 0.09, 0.5)), Vector3(0, 1.36, -0.02), Kit.TIMBER)
	Kit.put(self, Kit.box(Vector3(0.34, 0.16, 0.06)), Vector3(0, 1.42, -0.27), Kit.TIMBER)
	for s: float in [-0.32, 0.32]:
		Kit.put(self, Kit.box(Vector3(0.03, 0.5, 0.05)), Vector3(s, 1.02, 0.0), Kit.TIMBER)
