class_name HeroAim
extends RefCounted
## Whom the hero is fighting: the foe the view is held on, the one a swing turns to by itself, and the one an arrow
## leans toward. Game.foes is short, so this looks through it only when something is asked.

const RANGE := 16.0
const LET_GO := 20.0
const NEXT := 9.0
const SOFT := 4.8
const FLICK := 0.8
const CONE := 0.17
const APART := 0.04

var hero: Hero
var held: Node3D

var _flicked := false


func _init(p_hero: Hero) -> void:
	hero = p_hero


static func fights(f: Variant) -> bool:
	return is_instance_valid(f) and f is Node3D and f.is_inside_tree() and f.alive()


static func girth(f: Node3D) -> float:
	var r: Variant = f.get("radius")
	return float(r) if r != null else 0.5


static func chest(f: Node3D) -> Vector3:
	return f.global_position + Vector3.UP * maxf(0.75, girth(f) * 1.35)


func toggle() -> void:
	if held:
		held = null
		return
	held = _nearest_in_view(null, RANGE)
	if held == null:
		Game.say("Nothing to hold in view", "plain", 1.5)


## The next foe to the left or right of the one held, as they stand on the screen.
func step(way: int) -> bool:
	if not fights(held):
		return false
	var at := _across(held)
	var best: Node3D
	var gap := INF
	for f in Game.foes:
		if f == held or not _can_hold(f):
			continue
		var g := (_across(f) - at) * way
		if g >= APART and g < gap:
			gap = g
			best = f
	if best == null:
		return false
	held = best
	Pad.rumble(0.0, 0.25, 0.05)
	return true


## Every frame: keeps the view on the foe held, takes the next one near when it falls, lets go when it is left behind.
func follow(dt: float) -> void:
	var x := Input.get_axis(&"look_left", &"look_right")
	if absf(x) > FLICK:
		if not _flicked and held:
			step(1 if x > 0.0 else -1)
		_flicked = true
	elif absf(x) < 0.5:
		_flicked = false
	if held == null:
		return
	if not fights(held):
		held = _nearest_in_view(held, NEXT)
	elif held.global_position.distance_to(hero.global_position) > LET_GO:
		held = null
	if held == null:
		return
	var to := held.global_position - hero.global_position
	hero.heading = lerp_angle(hero.heading, atan2(to.x, to.z), 1.0 - exp(-10.0 * dt))
	var tilt := -0.2 if not hero.first_person else atan2(chest(held).y - hero.eye().y, maxf(0.4, Vector2(to.x, to.z).length()))
	hero.look(0.0, (tilt - hero.tilt()) * minf(1.0, dt * (5.0 if hero.first_person else 2.0)))


## Whom a swing turns to without being asked: near, and more or less where the hero is going.
func soft(from: float, reach := SOFT) -> Node3D:
	if fights(held):
		return held
	var best: Node3D
	var score := INF
	for f in Game.foes:
		if not fights(f):
			continue
		var to := f.global_position - hero.global_position
		var far := Vector2(to.x, to.z).length()
		if far > reach + girth(f) or absf(to.y) > 3.0:
			continue
		var off := absf(angle_difference(from, atan2(to.x, to.z)))
		if off > (atan2(girth(f), far) + 0.065 if hero.first_person else 1.9):
			continue
		if far + off * 1.5 < score:
			score = far + off * 1.5
			best = f
	return best


## Where an arrow or a bolt goes from `from`: at the foe held, at one already near the middle of the view (only with aim
## assistance on), or where the view points.
func line(from: Vector3, reach: float) -> Vector3:
	if fights(held):
		return from.direction_to(chest(held))
	var way := hero.aim()
	var best: Node3D = middle(reach) if Settings.on("aim_assist") else null
	if best:
		return from.direction_to(chest(best))
	# the view looks over a shoulder: what is under its middle is what the shot has to meet
	var eye := hero.camera.global_position
	var far := eye + way * (reach + eye.distance_to(from))
	var q := PhysicsRayQueryParameters3D.create(eye + way * eye.distance_to(from) * 0.8, far, 11, [hero.get_rid()])
	var hit := hero.get_world_3d().direct_space_state.intersect_ray(q)
	return from.direction_to(hit.position if not hit.is_empty() else far)


## The foe nearest the middle of the view, if one is inside the cone.
func middle(reach: float) -> Node3D:
	var best: Node3D
	var off := CONE
	var eye := hero.camera.global_position
	var way := hero.aim()
	for f in Game.foes:
		if fights(f) and f.global_position.distance_to(hero.global_position) < reach + girth(f):
			var a := way.angle_to(eye.direction_to(chest(f)))
			if a < off:
				off = a
				best = f
	return best


## While a shot is being drawn and the stick is still, the view leans toward a foe already near its middle.
func assist(dt: float) -> void:
	if held or not Settings.on("aim_assist"):
		return
	var f := middle(RANGE)
	if f == null:
		return
	var to := hero.camera.global_position.direction_to(chest(f))
	var k := minf(1.0, dt * 4.0)
	hero.look(angle_difference(hero.heading, atan2(to.x, to.z)) * k, (asin(to.y) - hero.tilt()) * k)


func _nearest_in_view(but: Variant, reach: float) -> Node3D:
	var best: Node3D
	var score := INF
	for f in Game.foes:
		if is_same(f, but) or not _can_hold(f):
			continue
		var far := f.global_position.distance_to(hero.global_position)
		var off := absf(_across(f))
		if far > reach or (off > 1.3 and far > 4.0):
			continue
		if far + off * 6.0 < score:
			score = far + off * 6.0
			best = f
	return best


func _can_hold(f: Node3D) -> bool:
	return fights(f) and f.global_position.distance_to(hero.global_position) <= RANGE and not (f.get("flees") == true)


## How far to the right of the middle of the view a foe stands, radians.
func _across(f: Node3D) -> float:
	var to := f.global_position - hero.global_position
	return -angle_difference(hero.heading, atan2(to.x, to.z))
