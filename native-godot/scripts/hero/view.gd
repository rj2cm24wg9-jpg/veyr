class_name HeroView
extends RefCounted
## The camera. It follows the hero softly, stays out of walls and ground, swings round behind a run, comes to the
## shoulder to aim, and in first person sits at the eyes with the hands in front of it.

const EYE := 1.6
const FAR := 4.4
const BOSS_FAR := 5.8
const AIM_FAR := 1.7
const SIDE := 0.7
const AIM_SIDE := 0.62
const AIM_FOV := 16.0
const LAG := 0.55
const QUIET := 1.6 ## seconds without the look stick before the view starts to help
const QUIET_RUN := 0.45

var hero: Hero
## seconds since the player last turned the view
var idle := 0.0

var _far := FAR
var _side := SIDE
var _fov := 73.0
var _bob := 0.0
var _ray := PhysicsRayQueryParameters3D.new()


func _init(p_hero: Hero) -> void:
	hero = p_hero
	hero.yaw.top_level = true
	_ray.collision_mask = 3
	_ray.exclude = [hero.get_rid()]
	snap()


## Straight to where it belongs: the hero was put somewhere else, or the view was changed.
func snap() -> void:
	_far = 0.0 if hero.first_person else _goal()
	_side = SIDE
	hero.arm.spring_length = _far
	hero.yaw.global_position = _pivot()
	hero.arm.position = Vector3.ZERO if hero.first_person else Vector3(_side, 0.3, 0)
	_fov = Settings.num("fov")
	hero.camera.fov = _fov


func step(dt: float) -> void:
	idle += dt
	var aiming := hero.aiming
	var first := hero.first_person
	var to := _pivot()
	var at := hero.yaw.global_position
	if at.distance_to(to) > 3.0:
		snap()
		at = to
	if first:
		_bob = lerpf(_bob, minf(1.0, hero.speed() / GameData.walk_speed) if hero.is_on_floor() else 0.0, 1.0 - exp(-10.0 * dt))
		at = to + Vector3(0, sin(hero.figure.phase * 2.0) * 0.02 * _bob, 0)
	else:
		var flat := Vector3(to.x, at.y, to.z)
		at = at.lerp(flat, 1.0 - exp(-16.0 * dt))
		at.y = lerpf(at.y, to.y, 1.0 - exp(-11.0 * dt))
		if at.distance_to(to) > LAG:
			at = to + (at - to).normalized() * LAG
	hero.yaw.global_position = at + Vector3.DOWN * hero.feel.dip
	if not first:
		_help(dt)
		_side = lerpf(_side, _clear_side(AIM_SIDE if aiming else SIDE), 1.0 - exp(-14.0 * dt))
		hero.arm.position = Vector3(_side, 0.12 if aiming else 0.3, 0)
		# in at once when something is in the way, out again without a jump
		var goal := AIM_FAR if aiming else _goal()
		var free := hero.arm.get_hit_length()
		if free < hero.arm.spring_length - 0.05:
			_far = minf(_far, free + 0.25)
		_far = lerpf(_far, goal, 1.0 - exp(-(12.0 if aiming else 5.0) * dt))
		hero.arm.spring_length = _far
	var fov := Settings.num("fov") - (AIM_FOV * (0.6 + 0.4 * hero.arms.charge()) if aiming else 0.0) + (4.0 if hero.running or hero.riding else 0.0)
	_fov = lerpf(_fov, fov, 1.0 - exp(-10.0 * dt))
	if absf(hero.camera.fov - _fov) > 0.02:
		hero.camera.fov = _fov
	hero.camera.h_offset = hero.feel.offset.x
	hero.camera.v_offset = hero.feel.offset.y


## Left alone, the view drifts round behind the way the hero is going: slowly at a walk, sooner and faster in a run.
func _help(dt: float) -> void:
	if hero.sight.held or hero.aiming or hero.arms.action != "" or hero.speed() < 0.8:
		return
	var fast := hero.running or hero.riding
	if idle < (QUIET_RUN if fast else QUIET):
		return
	var v := hero.velocity
	var off := angle_difference(hero.heading, atan2(v.x, v.z))
	if absf(off) < 2.6:
		hero.look(off * minf(1.0, dt * (1.7 if fast else 0.9)), (-0.2 - hero.tilt()) * minf(1.0, dt * 1.2) if fast else 0.0)


func _goal() -> float:
	return BOSS_FAR if hero.sight != null and hero.sight.held and str(hero.sight.held.get("boss_id")) not in ["", "<null>"] else (FAR + 1.6 if hero.riding else FAR)


func _pivot() -> Vector3:
	return hero.global_position + Vector3.UP * (EYE + hero.lift())


## How far to the side the camera may stand before it would be inside a wall.
func _clear_side(want: float) -> float:
	var from := hero.yaw.global_position + Vector3.UP * 0.3
	var way := hero.yaw.global_basis.x
	_ray.from = from
	_ray.to = from + way * (want + 0.25)
	var hit := hero.get_world_3d().direct_space_state.intersect_ray(_ray)
	return want if hit.is_empty() else clampf(from.distance_to(hit.position) - 0.25, 0.0, want)
