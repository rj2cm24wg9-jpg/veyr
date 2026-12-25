class_name Shot
extends Node3D
## Something loosed that flies straight until it meets a foe, a wall or the end of its reach: an arrow or an Ember.
## Lent out by Pool, which keeps enough of them for any fight.

var fire := false
## called with the foe struck, or null for a wall; answers nothing
var on_hit: Callable
var _way := Vector3.BACK
var _speed := 42.0
var _left := 0.0
var _girth := 0.12
var _through := 1
var _rest := 0.0
var _struck: Array[Node3D] = []
var _ray := PhysicsRayQueryParameters3D.new()


static func arrow() -> Shot:
	var s := Shot.new()
	Kit.put(s, Kit.box(Vector3(0.022, 0.022, 0.8)), Vector3(0, 0, -0.4), Kit.TIMBER)
	Kit.put(s, Kit.tube(0.0, 0.035, 0.12, 5), Vector3(0, 0, 0.02), Kit.STONE, Vector3(PI / 2, 0, 0))
	for t: float in [0.0, PI / 2]:
		Kit.put(s, Kit.box(Vector3(0.09, 0.006, 0.14)), Vector3(0, 0, -0.74), Kit.BONE, Vector3(0, 0, t))
	return s


static func ember() -> Shot:
	var s := Shot.new()
	s.fire = true
	Kit.put(s, Kit.ball(0.16), Vector3.ZERO, Kit.AMBER, Vector3.ZERO, 6.0)
	Kit.put(s, Kit.tube(0.13, 0.0, 0.7, 8), Vector3(0, 0, -0.4), Kit.COPPER, Vector3(PI / 2, 0, 0), 3.5)
	var l := OmniLight3D.new()
	l.light_color = Kit.AMBER
	l.light_energy = 2.4
	l.omni_range = 7.0
	s.add_child(l)
	return s


func loose(from: Vector3, way: Vector3, speed: float, reach: float, girth: float, through: int, hit: Callable) -> void:
	_way = way
	_speed = speed
	_left = reach
	_girth = girth
	_through = through
	_rest = 0.0
	_struck.clear()
	on_hit = hit
	global_position = from
	look_at(from - way, Vector3.UP if absf(way.y) < 0.98 else Vector3.RIGHT)
	_ray.collision_mask = 3


func rest() -> void:
	on_hit = Callable()
	_struck.clear()


func _physics_process(dt: float) -> void:
	if _rest > 0.0:
		_rest -= dt
		if _rest <= 0.0:
			Pool.give(self)
		return
	var from := global_position
	var far := minf(_left, _speed * dt)
	var to := from + _way * far
	_ray.from = from
	_ray.to = to
	var wall := get_world_3d().direct_space_state.intersect_ray(_ray)
	if not wall.is_empty():
		to = wall.position
	while _through > 0:
		var f := _first(from, to)
		if f == null:
			break
		_struck.append(f)
		_through -= 1
		if on_hit.is_valid():
			on_hit.call(f)
		if _through == 0:
			to = Geometry3D.get_closest_point_to_segment(HeroAim.chest(f), from, to)
	global_position = to
	_left -= far
	if _through == 0 or not wall.is_empty() or _left <= 0.0:
		if _through > 0 and on_hit.is_valid():
			on_hit.call(null)
		if fire:
			Pool.give(self)
		else:
			_rest = 0.35


## The nearest foe this stretch of flight passes through.
func _first(from: Vector3, to: Vector3) -> Node3D:
	var best: Node3D
	var near := INF
	for f in Game.foes:
		if not HeroAim.fights(f) or _struck.has(f):
			continue
		var feet := f.global_position
		var r := HeroAim.girth(f) + _girth
		var flat := Geometry3D.get_closest_points_between_segments(from, to, feet + Vector3.UP * 0.2, feet + Vector3.UP * maxf(1.2, HeroAim.girth(f) * 2.6))
		if flat[0].distance_to(flat[1]) < r and from.distance_to(feet) < near:
			near = from.distance_to(feet)
			best = f
	return best
