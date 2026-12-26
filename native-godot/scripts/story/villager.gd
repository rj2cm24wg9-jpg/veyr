class_name Villager
extends CharacterBody3D
## Somebody of Hearthfen: goes from stop to stop by the live game's rules (web/src/game/play/npcs.ts), straight at the next
## one and along whatever is solid, and stands and turns to whoever speaks to them. As there, nobody bumps into them: they
## stop for a hero in their way, and would block a gate.
## Over the head: gold when there is work to offer, ember when it can be paid.

const PACE := 1.35 ## metres a second, for those who have no speed of their own
const RUN_FROM := 14.0 ## whoever can run does, while the next stop is further off than this
const THERE := 0.35 ## near enough to a stop
const IN_THE_WAY := 1.3 ## nobody walks on while the hero is this near
const IDLE_LOOKS := 3.2 ## whoever is idle turns to a hero this near
const BUSY_LOOKS := 2.6 ## and whoever is busy to one this near
const TURN := 5.0 ## radians a second
const FAR := 70.0 ## past this nobody sees them step
const GIRTH := 0.38 ## how near a wall they come
const BESIDE := 1.0 ## where something stands on the stop itself, this near to it will do
## Whoever walks so far without coming nearer turns back and tries the other way round, and after so far that way gives the
## stop up for the next one.
const HELD_UP: Array[float] = [6.0, 30.0]

## Whose body is whose, by its file in art/people. Where the live game gives somebody a sculpt of their own, it is that one.
const BODIES := {"v1": "harl", "v2": "edda", "v3": "mabry", "child1": "wren", "child2": "wren", "miners_wife": "wife"}
const COATS := {"child2": "bryn"}

enum { NOTHING, OFFER, PAY }

var id := ""
var hero: Node3D
var body: Folk
var talk := 0.0 ## seconds for which they are still being spoken with: they stand and face the hero
var gesture := false ## their hands are moving, whatever else they do where they stand

var _stops: Array = []
var _to := 0 ## the stop they stand at or walk to
var _wait := 0.0
var _ground: Callable ## a place on the web's map -> the point on the ground there
var _held := 0.0 ## how far they have walked without coming nearer
var _near := INF ## the nearest they have been to the stop
var _side := 0.0 ## which way they are going along something solid
var _back := 0 ## how often they have turned back on the way to this stop
var _pace := PACE
var _run := 0.0
var _rest := "Idle"
var _sign: MeshInstance3D
var _staff: Node3D ## what a hand keeps upright, however the arm hangs


static func make(id_: String, hero_: Node3D, ground: Callable) -> Villager:
	var v := Villager.new()
	v.id = id_
	v.hero = hero_
	v.name = id_
	var d := GameData.npc(id_)
	v._stops = d.stops
	v._ground = ground
	v._pace = float(d.get("speed", PACE))
	v._run = float(d.get("runSpeed", 0.0))
	v._rest = "Look" if d.get("meshyBody", {}).get("idle", "") == "Idle_11" else "Idle" # their own way of standing
	v.position = ground.call(Vector2(v._stops[0].x, v._stops[0].z))
	v._wait = randf() * float(v._stops[0].wait)
	v.collision_layer = 0
	v.collision_mask = 1
	v.axis_lock_linear_y = true
	# from the knee to the crown, so that no rise in the ground holds them up
	var shape := CollisionShape3D.new()
	var girth := CapsuleShape3D.new()
	girth.radius = GIRTH
	girth.height = 1.35
	shape.shape = girth
	shape.position.y = 1.0
	v.add_child(shape)
	return v


func _ready() -> void:
	var tall: float = GameData.table("npc_plans")[id].height
	body = Folk.make(BODIES.get(id, id), tall, COATS.get(id, ""))
	add_child(body)
	if GameData.npc(id).get("hold", "") == "hammer":
		body.hold("r", _hammer())
	if id == "sera":
		_staff = _spear() # Bramble's is part of the sculpt
		body.hold("r", _staff)
	_sign = Kit.put(self, Kit.gem(0.17), Vector3(0, tall + 0.55, 0), Kit.GOLD, Vector3.ZERO, 1.6)
	_sign.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_sign.visible = false
	rotation.y = float(_stops[0].get("face", 0.0))
	_put(global_position)


func show_sign(what: int) -> void:
	_sign.visible = what != NOTHING
	_sign.material_override = Kit.paint(Color("ff8a30") if what == PAY else Kit.GOLD, 2.4 if what == PAY else 1.6)


func _physics_process(dt: float) -> void:
	var to := (hero.global_position - global_position) * Vector3(1, 0, 1)
	var far := to.length()
	if _sign.visible:
		_sign.rotation.y += dt * 1.6
	body.awake(far < Folk.STILL)
	if far > FAR:
		return
	var stop: Dictionary = _stops[_to]
	var way := (GameData.from_web(stop.x, stop.z) - global_position) * Vector3(1, 0, 1)
	var turn := atan2(-to.x, -to.z)
	var pace := 0.0
	var does := _rest
	if talk > 0.0:
		talk -= dt
		does = "Talk"
	elif way.length() > (THERE if _held < 0.7 else BESIDE):
		turn = atan2(-way.x, -way.z)
		if far > IN_THE_WAY:
			pace = _run if _run and way.length() > RUN_FROM else _pace
			var went := _go(way, pace * dt, far > Folk.STILL)
			if went.length() > 0.2 * pace * dt:
				turn = atan2(-went.x, -went.z)
	else:
		_wait -= dt
		if _wait <= 0.0:
			_set_out(_to + 1)
			_wait = float(_stops[_to].wait) * randf_range(0.7, 1.3)
		var act: String = stop.get("act", "none")
		if far > (IDLE_LOOKS if act == "none" else BUSY_LOOKS):
			turn = float(stop.get("face", rotation.y))
			if act == "talk":
				does = "Talk"
	rotation.y = rotate_toward(rotation.y, turn, TURN * dt)
	body.live(pace, "Talk" if gesture else does)
	if _staff:
		_staff.global_basis = body.global_basis


func _set_out(stop: int) -> void:
	_to = stop % _stops.size()
	_near = INF
	_held = 0.0
	_side = 0.0
	_back = 0


## A step straight at the stop; along whatever is in the way, and round its corner. The live game's people walk against it and
## give the stop up. Where nobody sees, whoever finds no way is put down at the stop, as there. Tells which way they went.
func _go(way: Vector3, step: float, unseen: bool) -> Vector3:
	var was := global_position
	var left := way.length()
	_held = maxf(0.0, _held - step) if left < _near - 0.15 * step else _held + step
	_near = minf(_near, left)
	if _held > HELD_UP[_back]:
		_back += 1
		_side = -_side
		_held = 0.0
		if _back == HELD_UP.size():
			_set_out(_to if unseen else _to + 1)
			if unseen:
				_put(was + way)
			return Vector3.ZERO
	var on := way / left * minf(step, left)
	for i in 3: # into a corner, and along its other wall
		var met := move_and_collide(on)
		var wall := (met.get_normal() * Vector3(1, 0, 1)).normalized() if met else Vector3.ZERO
		if not wall:
			if i == 0:
				_side = 0.0
			break
		var along := wall.cross(Vector3.UP)
		if _side == 0.0:
			_side = 1.0 if along.dot(way) >= 0.0 else -1.0
		on = along * _side * met.get_remainder().length()
	var went := (global_position - was) * Vector3(1, 0, 1)
	if went.length() < 0.2 * step: # wedged in
		_held += 0.5
	global_position.y = (_ground.call(Vector2(-global_position.x, -global_position.z)) as Vector3).y
	return went


## Sets them down, beside what is solid there and not in it.
func _put(at: Vector3) -> void:
	global_position = at
	for i in 3:
		move_and_collide(Vector3.ZERO)


static func _hammer() -> Node3D:
	var h := Node3D.new()
	Kit.put(h, Kit.tube(0.016, 0.018, 0.42, 8), Vector3(0, 0.1, 0), Color("6a4c36"))
	Kit.put(h, Kit.box(Vector3(0.055, 0.06, 0.15)), Vector3(0, 0.3, 0), Color("7d7480"))
	return h


## A plain ash spear, its butt on the ground when it is held upright.
static func _spear() -> Node3D:
	var s := Node3D.new()
	Kit.put(s, Kit.tube(0.014, 0.016, 2.0, 6), Vector3(0, 0.2, 0), Color("6a4c36"))
	Kit.put(s, Kit.tube(0.0, 0.032, 0.24, 5), Vector3(0, 1.32, 0), Color("8a8490"))
	return s
