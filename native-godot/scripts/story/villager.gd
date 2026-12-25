class_name Villager
extends AnimatableBody3D
## Somebody of Hearthfen, a stand-in until the drawn people come: walks the round the live game gives them, and stops for
## whoever comes near. Over the head: gold when there is work to offer, ember when it can be paid.

const STOP := 3.4 ## nearer than this they stand and turn to the hero
const FAR := 70.0 ## past this nobody sees them step

## Rounds that differ from the live ones, whose houses stand elsewhere: x, z, how long they stop, which way they look.
const ROUNDS := {
	"mara": [[8.4, 7.6, 18, 1.57], [8.3, 4.2, 4, 2.4], [8.4, 7.6, 12, 1.57], [5.0, 9.2, 5, 1.6]],
	"penn": [[18.2, -11.8, 12, 1.57], [18.4, -16.5, 9, 0.0], [10.5, -12.8, 0], [4.4, -6.8, 6, 1.2], [10.5, -12.8, 0]],
	"bramble": [[2.4, 25.5, 7, 0.0], [2.5, -25.5, 6, 3.14], [7.5, -1.0, 0], [25.0, -1.5, 6, 1.57], [8.5, 1.2, 3]],
	"v2": [[15.5, 14.6, 9, 0.0], [11.6, 16.4, 5, 3.14], [4.0, 11.0, 0], [-1.4, -3.2, 5, 2.0], [4.0, 11.0, 0]],
	"v3": [[-5.6, 5.8, 22, 2.9], [-7.0, 2.0, 0], [-3.6, -3.6, 6, 0.6], [-7.0, 2.0, 0]],
}

enum { NOTHING, OFFER, PAY }

var id := ""
var hero: Node3D

var _stops: Array = []
var _at := 0
var _wait := 0.0
var _pace := 1.0
var _step := 0.0
var _body: MeshInstance3D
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
	var plan: Dictionary = GameData.table("npc_plans")[id]
	var tall: float = plan.height
	var wide: float = plan.width
	var look: Dictionary = GameData.npc(id).look
	var parts: Array = [
		[Kit.tube(0.2, 0.4, 0.78, 9), Vector3(0, 0.45, 0), look.coat], [Kit.tube(0.19, 0.22, 0.42, 9), Vector3(0, 0.98, 0), look.shirt],
		[Kit.tube(0.225, 0.235, 0.08, 9), Vector3(0, 0.82, 0), look.boots], [Kit.ball(0.16), Vector3(0, 1.36, 0), look.skin], [Kit.ball(0.17), Vector3(0, 1.42, 0.05), look.hair],
	]
	for s: float in [-1.0, 1.0]:
		parts.append([Kit.tube(0.06, 0.05, 0.6, 6), Vector3(s * 0.27, 0.9, -0.03), look.shirt])
	match GameData.npc(id).get("hold", ""):
		"hammer":
			parts.append([Kit.box(Vector3(0.05, 0.5, 0.05)), Vector3(0.3, 0.75, -0.16), 0x5a4334])
			parts.append([Kit.box(Vector3(0.12, 0.12, 0.24)), Vector3(0.3, 1.0, -0.16), 0x7d7480])
		"spear":
			parts.append([Kit.tube(0.02, 0.025, 2.1, 5), Vector3(0.36, 1.05, -0.12), 0x5a4334])
			parts.append([Kit.tube(0.0, 0.06, 0.28, 5), Vector3(0.36, 2.2, -0.12), 0x9a94a4])
	_body = MeshInstance3D.new()
	_body.mesh = Kit.painted(parts)
	_body.material_override = Kit.brush()
	_body.scale = Vector3(wide, tall / 1.6, wide)
	_body.visibility_range_end = 95.0
	add_child(_body)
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
	if far > FAR:
		return
	_body.position.y = absf(sin(_step * 5.0)) * 0.05
	if far < STOP:
		_turn(to, dt)
		_step = 0.0
		return
	if _wait > 0.0:
		_wait -= dt
		_step = 0.0
		if _stops[_at].has("face"):
			rotation.y = lerp_angle(rotation.y, PI + float(_stops[_at].face), 1.0 - exp(-5.0 * dt))
		return
	var next := (_at + 1) % _stops.size()
	var way := (GameData.from_web(_stops[next].x, _stops[next].z) - global_position) * Vector3(1, 0, 1)
	if way.length() < 0.1:
		_at = next
		_wait = float(_stops[next].get("wait", 1.0))
		return
	_step += dt
	_turn(way, dt)
	global_position += way.normalized() * minf(_pace * dt, way.length())


func _turn(way: Vector3, dt: float) -> void:
	rotation.y = lerp_angle(rotation.y, atan2(-way.x, -way.z), 1.0 - exp(-7.0 * dt))
