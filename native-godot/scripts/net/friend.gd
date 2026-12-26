class_name Friend
extends AnimatableBody3D
## A friend's hero, as they last told us: drawn here, played on their console. The host's foes see and strike it like our
## own hero, and the blow is sent to its owner, who alone decides whether it was dodged, parried or taken.

signal struck(friend: Friend, foe: SliceFoe, damage: int)

## What a hero's report holds: place, facing, health, the most it can be, flags, the swing under way.
const REPORT := 8
enum { BLOCKING = 1, DODGING = 2, AWAY = 4 }
const CLOAKS := [Color("5a3438"), Color("3f5a3c"), Color("38496a"), Color("7a5a2a")]

var id := 0
var who := ""
var seat := 0
## 0 until the first report: foes leave alone whoever is not in the world yet.
var hp := 0.0
var max_hp := 100.0
var flags := 0
var held := ""
## Their last report as it came, for the host to pass on.
var heard := PackedFloat32Array()
var trail := NetTrail.new()

var _body := Node3D.new()
var _hand: Node3D
var _item: Node3D
var _name := Label3D.new()
var _swing := 0.0


func _init() -> void:
	collision_layer = 4 # the hero's: foes walk round it, and nothing else does
	collision_mask = 0
	sync_to_physics = false
	visible = false


func _ready() -> void:
	var shape := CollisionShape3D.new()
	var c := CapsuleShape3D.new()
	c.radius = 0.38
	c.height = 1.8
	shape.shape = c
	shape.position.y = 0.9
	add_child(shape)
	add_child(_body)
	_hand = Player.build(_body, CLOAKS[seat % CLOAKS.size()])
	_name.position.y = 2.35
	_name.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	_name.no_depth_test = true
	_name.fixed_size = true
	_name.pixel_size = 0.0011
	_name.font_size = 44
	_name.outline_size = 14
	_name.modulate = Color("e8e0d0")
	_name.outline_modulate = Color("1c1720")
	add_child(_name)
	_name.text = who
	hold(held)


func alive() -> bool:
	return hp > 0.0


static func report(p: Player, away: bool) -> PackedFloat32Array:
	var f := (BLOCKING if p.blocking else 0) | (DODGING if p.dodging() else 0) | (AWAY if away else 0)
	var at := p.global_position
	return PackedFloat32Array([at.x, at.y, at.z, p.body.rotation.y, p.hp, p.progress.max_hp(), f, p.swing_left()])


func hear(r: PackedFloat32Array) -> void:
	trail.add(Time.get_ticks_msec() / 1000.0, Vector3(r[0], r[1], r[2]), r[3])
	max_hp = maxf(1.0, r[5])
	hp = clampf(r[4], 0.0, max_hp)
	flags = int(r[6])
	# a swing runs on by itself between reports
	if r[7] > _swing + 0.05:
		_swing = minf(r[7], Player.SWING_TIME)
	if not visible:
		visible = true
		global_position = trail.last
	_name.text = who + ("  (in a menu)" if flags & AWAY else "")


func hold(item: String) -> void:
	held = item
	if _hand:
		_item = Player.put_in_hand(_hand, _item, GameData.item(item) if item else {})


func _physics_process(dt: float) -> void:
	if trail.is_empty():
		return
	var at := trail.where(Time.get_ticks_msec() / 1000.0)
	global_position = at.pos
	_body.rotation.y = at.yaw
	_body.rotation.x = move_toward(_body.rotation.x, 0.0 if alive() else -PI / 2, dt * 4.0)
	_swing = maxf(0.0, _swing - dt)
	_hand.rotation.x = -1.9 * sin(PI * clampf(_swing / Player.SWING_TIME, 0.0, 1.0))
