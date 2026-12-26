class_name EmberBolt
extends Node3D
## The ember Tanic gives: a warm coal thrown ahead. Speed, life, cost and hurt are the live game's.

const SPEED := 19.0
const LIFE := 0.9
const HURT := 14
const REACH := 0.5

var way := Vector3.FORWARD
var damage := HURT
var _left := LIFE


static func loose(parent: Node3D, from: Vector3, p_way: Vector3, p_damage: int) -> EmberBolt:
	var b := EmberBolt.new()
	b.way = p_way.normalized()
	b.damage = p_damage
	parent.add_child(b)
	b.global_position = from
	return b


func _ready() -> void:
	Kit.put(self, Kit.ball(0.14), Vector3.ZERO, Color("ff8a30"), Vector3.ZERO, 6.0)
	var glow := OmniLight3D.new()
	glow.light_color = Color("ff8a30")
	glow.light_energy = 2.0
	glow.omni_range = 5.0
	add_child(glow)


func _physics_process(dt: float) -> void:
	var from := global_position
	var to := from + way * SPEED * dt
	_left -= dt
	Fx.burst(2, from, 0.6, Color("ffc060"), 0.35, 0.3, 0.3, -1.0)
	for f: Target in Target.all:
		var mid := f.global_position + Vector3.UP * minf(1.2, f.height / 2.0)
		if f.open() and not f.calm and Geometry3D.get_closest_point_to_segment(mid, from, to).distance_to(mid) < f.radius + REACH:
			if f is Foe:
				Foes.engage(f)
			var dealt := f.take(Blow.of(damage, from, Fighter.mine.id if Fighter.mine else "", false, true))
			Fx.number("%d fire" % dealt, f.global_position + Vector3(0, 2.0, 0), "crit")
			_burst(to)
			return
	var q := PhysicsRayQueryParameters3D.create(from, to, 3)
	var wall := get_world_3d().direct_space_state.intersect_ray(q)
	if not wall.is_empty():
		_burst(wall.position)
	elif _left <= 0.0:
		queue_free()
	else:
		global_position = to


func _burst(at: Vector3) -> void:
	Fx.burst(24, at, 5.0, Color("ff8a30"), 0.5, 0.3, 1.0, 2.0)
	Sound.play(&"burn", at if self is FriendBolt else null) # our own is always near
	set_physics_process(false)
	queue_free()
