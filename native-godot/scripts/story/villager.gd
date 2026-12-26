class_name Villager
extends AnimatableBody3D
## Somebody of Hearthfen: walks the round the live game gives them, and stops for whoever comes near. Over the head: gold when there is work to offer, ember when it can be paid.

const STOP := 3.4 ## nearer than this they stand and turn to the hero
const FAR := 70.0 ## past this nobody sees them step

## The live rounds (npcs.ts), stop for stop, with steps aside where something stands in the straight way: there people are
## pushed round it, here they walk round it. x, z, how long they stop, which way they look.
const ROUNDS := {
	"mara": [[9.4, 7.4, 18, 1.57], [9.0, 4.2, 4, 2.4], [9.4, 7.4, 12, 1.57], [8.4, 8.2, 0], [5.0, 9.2, 5, 1.6], [8.4, 8.2, 0]],
	"penn": [[18.2, -11.8, 12, 1.57], [18.0, -12.8, 0], [19.4, -16.6, 0], [20.2, -16.9, 0], [21.5, -16.5, 9, 0.0], [20.2, -16.9, 0], [16.2, -14.4, 0], [12.0, -10.4, 0], [11.4, -5.0, 8, -1.57], [7.2, -6.8, 0], [4.4, -6.8, 6, 1.2], [9.6, -8.0, 0], [12.4, -10.8, 0]],
	"bramble": [[2.4, 25.5, 7, 0.0], [2.5, -25.5, 6, 3.14], [2.8, -17.8, 0], [3.4, -11.4, 0], [11.6, -2.4, 0], [16.2, -1.8, 0], [25.0, -1.5, 6, 1.57], [8.5, 1.2, 3], [7.4, 3.2, 0], [4.6, 15.8, 0], [4.2, 22.4, 0]],
	"v2": [[15.5, 14.6, 9, 0.0], [10.8, 17.0, 5, 3.14], [-1.4, -3.2, 5, 2.0], [7.6, 7.8, 0], [14.6, 14.2, 0]],
	"v3": [[-5.6, 5.8, 22, 2.9], [-7.0, 2.0, 0], [-3.6, -3.6, 6, 0.6], [-7.0, 2.0, 0]],
}

## Whose body is whose.
const BODIES := {"v2": "edda", "v3": "mabry", "child1": "wren"}

enum { NOTHING, OFFER, PAY }

var id := ""
var hero: Node3D
var body: Folk

var _stops: Array = []
var _at := 0
var _wait := 0.0
var _pace := 1.0
var _sign: MeshInstance3D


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
			return stop)
	v._pace = float(d.get("speed", 1.2))
	v.position = GameData.from_web(v._stops[0].x, v._stops[0].z)
	v._wait = float(v._stops[0].get("wait", 1.0))
	return v


func _ready() -> void:
	sync_to_physics = false
	var tall: float = GameData.table("npc_plans")[id].height
	body = Folk.make(BODIES.get(id, id), tall)
	add_child(body)
	if GameData.npc(id).get("hold", "") == "hammer":
		body.hold("r", _hammer())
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
	rotation.y = PI + float(_stops[0].get("face", 0.0))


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
	body.live(dt, _go(to, far, dt), far < STOP)


## Goes on with the round. Returns how fast.
func _go(to: Vector3, far: float, dt: float) -> float:
	if far < STOP:
		_turn(to, dt)
		return 0.0
	if _wait > 0.0:
		_wait -= dt
		if _stops[_at].has("face"):
			rotation.y = lerp_angle(rotation.y, PI + float(_stops[_at].face), 1.0 - exp(-5.0 * dt))
		return 0.0
	var next := (_at + 1) % _stops.size()
	var way := (GameData.from_web(_stops[next].x, _stops[next].z) - global_position) * Vector3(1, 0, 1)
	if way.length() < 0.1:
		_at = next
		_wait = float(_stops[next].get("wait", 1.0))
		return 0.0
	_turn(way, dt)
	global_position += way.normalized() * minf(_pace * dt, way.length())
	return _pace


func _turn(way: Vector3, dt: float) -> void:
	rotation.y = lerp_angle(rotation.y, atan2(-way.x, -way.z), 1.0 - exp(-7.0 * dt))


static func _hammer() -> Node3D:
	var h := Node3D.new()
	Kit.put(h, Kit.tube(0.016, 0.018, 0.42, 8), Vector3(0, 0.1, 0), Color("6a4c36"))
	Kit.put(h, Kit.box(Vector3(0.055, 0.06, 0.15)), Vector3(0, 0.3, 0), Color("7d7480"))
	return h
