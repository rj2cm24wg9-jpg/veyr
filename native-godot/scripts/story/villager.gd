class_name Villager
extends AnimatableBody3D
## Somebody of Hearthfen: walks their round by the live game's rules (web/src/game/play/npcs.ts), and stands and turns to
## whoever speaks to them. Over the head: gold when there is work to offer, ember when it can be paid.

const PACE := 1.35 ## metres a second, for those who have no speed of their own
const RUN_FROM := 14.0 ## whoever can run does, while the next stop is further off than this
const THERE := 0.35 ## near enough to a stop
const IN_THE_WAY := 1.3 ## nobody walks on while the hero is this near
const IDLE_LOOKS := 3.2 ## whoever is idle turns to a hero this near
const BUSY_LOOKS := 2.6 ## and whoever is busy to one this near
const TURN := 5.0 ## radians a second
const FAR := 70.0 ## past this nobody sees them step

## The live game's own stops. There they walk straight at the next one and slide along what is in the way; here nothing stops
## them, so a corner (no wait) takes them round it, and five stops are up to 0.7 m off, out of the forge, a wall or the well.
## x, z, how long they stay, which way they look.
const ROUNDS := {
	"mara": [[9.1, 7.4, 18, 1.57], [8.3, 4.2, 4, 2.4], [9.1, 7.4, 12, 1.57], [5.0, 9.2, 5, 1.6]],
	"penn": [[18.2, -11.8, 12, 1.57], [17.6, -16.6, 0], [21.5, -16.8, 9, 0.0], [17.6, -16.6, 0], [17.6, -11.6, 0], [11.0, -11.6, 0], [11.5, -5.0, 8, -1.57], [4.4, -6.8, 6, 1.2], [11.0, -11.6, 0]],
	"bramble": [[2.4, 25.5, 7, 0.0], [2.5, -25.5, 6, 3.14], [7.5, -1.0, 0], [25.0, -1.5, 6, 1.57], [8.5, 1.2, 3]],
	"v1": [[-2.2, -6.2, 6, 1.2], [-2.2, -4.0, 0], [-16.5, 4.6, 10, -1.6], [-10.0, 0.5, 3], [-2.2, -4.0, 0]],
	"v2": [[15.5, 14.6, 9, 0.0], [10.8, 16.5, 5, 3.14], [4.0, 11.0, 0], [-1.4, -3.2, 5, 2.0], [4.0, 11.0, 0]],
	"v3": [[-5.6, 5.8, 22, 2.9], [-7.0, 2.0, 0], [-3.6, -3.6, 6, 0.6], [-7.0, 2.0, 0]],
}

## Whose body is whose, by its file in art/people. Where the live game gives somebody a sculpt of their own, it is that one.
const BODIES := {"v1": "harl", "v2": "edda", "v3": "mabry", "child1": "wren", "child2": "wren"}
const COATS := {"child2": "bryn"}

enum { NOTHING, OFFER, PAY }

var id := ""
var hero: Node3D
var body: Folk
var talk := 0.0 ## seconds for which they are still being spoken with: they stand and face the hero

var _stops: Array = []
var _to := 0 ## the stop they stand at or walk to
var _wait := 0.0
var _pace := PACE
var _run := 0.0
var _rest := "Idle"
var _sign: MeshInstance3D
var _staff: Node3D ## what a hand keeps upright, however the arm hangs


static func make(id_: String, hero_: Node3D) -> Villager:
	var v := Villager.new()
	v.id = id_
	v.hero = hero_
	v.name = id_
	var d := GameData.npc(id_)
	v._stops = d.stops
	if ROUNDS.has(id_):
		v._stops = ROUNDS[id_].map(func(r: Array) -> Dictionary:
			var stop := {"x": r[0], "z": r[1], "wait": r[2]}
			if r.size() > 3:
				stop.face = r[3]
				for theirs: Dictionary in d.stops: # what they do there is as the live game has it
					if Vector2(theirs.x - r[0], theirs.z - r[1]).length() < 0.75:
						stop.act = theirs.get("act", "none")
			return stop)
	v._pace = float(d.get("speed", PACE))
	v._run = float(d.get("runSpeed", 0.0))
	v._rest = "Look" if d.get("meshyBody", {}).get("idle", "") == "Idle_11" else "Idle" # their own way of standing
	v.position = GameData.from_web(v._stops[0].x, v._stops[0].z)
	v._wait = randf() * float(v._stops[0].wait)
	return v


func _ready() -> void:
	sync_to_physics = false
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
	var shape := CollisionShape3D.new()
	var c := CapsuleShape3D.new()
	c.radius = 0.3
	c.height = tall
	shape.shape = c
	shape.position.y = tall / 2.0
	add_child(shape)
	rotation.y = float(_stops[0].get("face", 0.0))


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
	elif way.length() > THERE:
		turn = atan2(-way.x, -way.z)
		if far > IN_THE_WAY:
			pace = _run if _run and _to_go() > RUN_FROM else _pace
			global_position += way.normalized() * minf(pace * dt, way.length())
	else:
		_wait -= dt
		if _wait <= 0.0:
			_to = (_to + 1) % _stops.size()
			_wait = float(_stops[_to].wait) * randf_range(0.7, 1.3)
		var act: String = stop.get("act", "none")
		if far > (IDLE_LOOKS if act == "none" else BUSY_LOOKS):
			turn = float(stop.get("face", rotation.y))
			if act == "talk":
				does = "Talk"
	rotation.y = rotate_toward(rotation.y, turn, TURN * dt)
	body.live(pace, does)
	if _staff:
		_staff.global_basis = body.global_basis


## How far off the next stop is at which they stay. The live game measures straight to it, having no corners.
func _to_go() -> float:
	var i := _to
	while float(_stops[i].wait) == 0.0:
		i = (i + 1) % _stops.size()
	return Vector2(global_position.x, global_position.z).distance_to(Vector2(-_stops[i].x, -_stops[i].z))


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
