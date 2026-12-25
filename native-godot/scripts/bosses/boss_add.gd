class_name BossAdd
extends Foe
## Somebody a boss calls into the fight: a tin soldier, a mouse, a goblin. It is made with the boss and only woken in the
## fight, so nothing is built while blows are falling. It pays nothing: the boss pays.

## hp, run and the one blow, from web/src/game/play/mobs.ts
const KINDS := {
	"soldier": {"hp": 30, "run": 3.4, "radius": 0.45, "tall": 1.4, "range": 2.8, "tell": 0.55, "active": 0.22, "recover": 0.9, "len": 3.2, "w": 0.6, "dmg": 10, "cool": 1.4},
	"mouse": {"hp": 12, "run": 6.8, "radius": 0.3, "tall": 0.5, "range": 1.3, "tell": 0.4, "active": 0.15, "recover": 0.6, "len": 1.4, "w": 0.5, "dmg": 5, "cool": 0.9},
	"goblin": {"hp": 30, "run": 4.8, "radius": 0.45, "tall": 1.3, "range": 2.4, "tell": 0.42, "active": 0.2, "recover": 0.6, "len": 2.8, "w": 0.6, "dmg": 9, "cool": 1.0},
	"pan": {"hp": 60, "radius": 0.8, "tall": 1.6, "still": true}, # a pan of the Keeper's scales: it only hangs there
}

var boss: Node3D
var up := false
var figure: Node3D

var _is: Dictionary
var _t := 0.0
var _wait := 0.0
var _way := 0.0
var _sign: FloorMark


func _ready() -> void:
	_is = KINDS[kind]
	max_hp = _is.hp
	radius = _is.radius
	height = _is.tall
	top_level = true
	collision_layer = 0
	collision_mask = 1
	var shape := CollisionShape3D.new()
	var c := CapsuleShape3D.new()
	c.radius = radius
	c.height = maxf(_is.tall, radius * 2.0)
	shape.shape = c
	shape.position.y = c.height / 2.0
	add_child(shape)
	figure = Node3D.new()
	add_child(figure)
	call("_build_" + kind)
	tree_exiting.connect(leave)
	park()


func leave() -> void:
	park()


func alive() -> bool:
	return up


func rise(at: Vector3) -> void:
	up = true
	hp = max_hp
	state = CHASE
	_wait = 1.4
	_t = 0.0
	global_position = at
	figure.rotation = Vector3.ZERO
	collision_layer = 8
	show()
	set_physics_process(true)
	add_to_group("foes")
	if not Game.foes.has(self):
		Game.foes.append(self)


func park() -> void:
	up = false
	state = IDLE
	_unmark()
	collision_layer = 0
	hide()
	set_physics_process(false)
	remove_from_group("foes")
	Game.foes.erase(self)


func take_hit(amount: float, from: Vector3, how := "cut") -> int:
	if not up or state == DEAD:
		return 0
	var n := maxi(1, roundi(amount * (1.5 if how in ["fire", "ember"] and kind != "goblin" else 1.0)))
	Events.foe_struck.emit(self, n, "hit", global_position + Vector3.UP + (from - global_position).normalized() * radius)
	hp = maxf(0.0, hp - n)
	if hp <= 0.0:
		up = false
		state = DEAD
		_t = 0.0
		_unmark()
		collision_layer = 0
		Game.foes.erase(self)
		remove_from_group("foes")
		fell.emit(self) # not on the bus: the realm pays nothing for it
	return n


func _physics_process(dt: float) -> void:
	_t += dt
	if state == DEAD:
		figure.rotation.x = -PI / 2 * minf(1.0, _t / 0.4)
		if _t > 2.0:
			park()
		return
	if _is.has("still"):
		figure.rotation.z = sin(_t * 2.0) * 0.06
		return
	var f: Node3D = boss.foe_now
	if f == null or not is_instance_valid(f):
		return
	_wait -= dt
	var to := f.global_position - global_position
	var far := Boss.span(to)
	velocity = Vector3.ZERO
	match state:
		CHASE:
			_way = rotate_toward(_way, atan2(to.x, to.z), 7.0 * dt)
			if far > float(_is.range) * 0.8:
				velocity = Vector3(sin(_way), 0, cos(_way)) * float(_is.run)
				figure.position.y = absf(sin(_t * 9.0)) * 0.08
			elif _wait <= 0.0:
				state = TELL
				_t = 0.0
				_sign = FloorMark.lend()
		TELL:
			if _t < float(_is.tell) * 0.5:
				_way = rotate_toward(_way, atan2(to.x, to.z), 5.0 * dt)
			_sign.lane(boss.ground_at(global_position), _way, _is.len, _is.w, _t / float(_is.tell))
			figure.rotation.x = -0.3 * _t / float(_is.tell)
			if _t >= float(_is.tell):
				_unmark()
				state = STRIKE
				_t = 0.0
				var ahead := Vector3(sin(_way), 0, cos(_way))
				var along := to.dot(ahead)
				if along > -0.3 and along < float(_is.len) and absf(to.x * ahead.z - to.z * ahead.x) < float(_is.w) + 0.2 and f.take_hit(int(_is.dmg), global_position) == "parry":
					_wait = 2.0
		STRIKE:
			velocity = Vector3(sin(_way), 0, cos(_way)) * (4.0 if far > 1.2 else 0.0)
			figure.rotation.x = 0.35
			if _t > float(_is.active):
				state = RECOVER
				_t = 0.0
		RECOVER:
			figure.rotation.x = move_toward(figure.rotation.x, 0.0, dt * 2.0)
			if _t > float(_is.recover):
				state = CHASE
				_wait = maxf(_wait, float(_is.cool))
	move_and_slide()
	global_position.y = Game.world.height_at(global_position.x, global_position.z)
	rotation.y = _way


func _unmark() -> void:
	if _sign:
		Pool.give(_sign)
		_sign = null


func _build_soldier() -> void:
	var coat := Color("8e2f35")
	Kit.put(figure, Kit.tube(0.2, 0.26, 0.6, 8), Vector3(0, 0.75, 0), coat)
	Kit.put(figure, Kit.box(Vector3(0.3, 0.45, 0.2)), Vector3(0, 0.23, 0), Kit.BONE)
	Kit.put(figure, Kit.ball(0.17), Vector3(0, 1.18, 0), Color("d8b090"))
	Kit.put(figure, Kit.tube(0.17, 0.16, 0.36, 8), Vector3(0, 1.45, 0), Kit.SOOT)
	Kit.put(figure, Kit.box(Vector3(0.05, 0.05, 1.3)), Vector3(0.24, 0.9, 0.45), Kit.TIMBER)
	Kit.put(figure, Kit.tube(0.0, 0.04, 0.4, 5), Vector3(0.24, 0.92, 1.25), Kit.BONE, Vector3(PI / 2, 0, 0))
	Kit.put(figure, Kit.box(Vector3(0.3, 0.12, 0.04)), Vector3(0, 0.8, -0.3), Kit.GOLD)


func _build_mouse() -> void:
	Kit.put(figure, Kit.tube(0.0, 0.2, 0.6, 8), Vector3(0, 0.2, 0.05), Color("8a8580"), Vector3(PI / 2, 0, 0))
	for s: float in [-1.0, 1.0]:
		Kit.put(figure, Kit.ball(0.09), Vector3(s * 0.12, 0.36, 0.02), Color("c8a8a0"))
	Kit.put(figure, Kit.box(Vector3(0.22, 0.1, 0.04)), Vector3(0, 0.34, -0.25), Kit.GOLD)


func _build_goblin() -> void:
	var skin := Color("7c8a4e")
	Kit.put(figure, Kit.tube(0.17, 0.3, 0.7, 8), Vector3(0, 0.6, 0), Color("6a4a38"))
	Kit.put(figure, Kit.ball(0.2), Vector3(0, 1.1, 0.03), skin)
	for s: float in [-1.0, 1.0]:
		Kit.put(figure, Kit.tube(0.0, 0.07, 0.3, 5), Vector3(s * 0.27, 1.16, 0), skin, Vector3(0, 0, -s * 1.3))
		Kit.put(figure, Kit.ball(0.035), Vector3(s * 0.08, 1.13, 0.2), Kit.AMBER, Vector3.ZERO, 3.0)
	Kit.put(figure, Kit.box(Vector3(0.05, 0.06, 0.6)), Vector3(0.3, 0.72, 0.4), Kit.BONE)


func _build_pan() -> void:
	Kit.put(figure, Kit.tube(0.85, 0.35, 0.35, 10), Vector3(0, 0.6, 0), Kit.COPPER)
	Kit.put(figure, Kit.tube(0.9, 0.9, 0.08, 10), Vector3(0, 0.8, 0), Kit.GOLD)
	for i in 5:
		var a := TAU * i / 5
		Kit.put(figure, Kit.tube(0.2, 0.2, 0.09, 8), Vector3(sin(a) * 0.4, 0.88 + (i % 3) * 0.08, cos(a) * 0.4), Kit.GOLD, Vector3(0.2, 0, 0.1), 0.5)
	for i in 3:
		var a := TAU * i / 3
		Kit.put(figure, Kit.box(Vector3(0.05, 1.7, 0.05)), Vector3(sin(a) * 0.4, 1.6, cos(a) * 0.4), Kit.SOOT, Vector3(-cos(a) * 0.45, 0, sin(a) * 0.45))
