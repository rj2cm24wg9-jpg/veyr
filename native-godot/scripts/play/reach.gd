class_name Reach
extends RefCounted
## Which of the things at hand X is for, by the live game's rule (Game.ts nearestInteract, perspective.ts aimScore). From behind
## the hero: the nearest, and what is in front before what is behind. Through their own eyes: only what they look at.

const TURNED := 0.6 ## how many metres further off a thing counts for each radian the hero is turned from it


## The lowest wins, INF is out of sight. `tall` is how high the thing stands, `wide` half of how broad it is.
static func score(p: VillageHero, at: Vector3, tall := 1.6, wide := 0.78) -> float:
	var to := (at - p.global_position) * Vector3(1, 0, 1)
	if not p.first_person:
		return to.length() + TURNED * absf(angle_difference(p.yaw, atan2(to.x, to.z)))
	var ahead := to.dot(p.forward())
	var aside := to.cross(p.forward()).length()
	var off := aim(ahead, aside, -asin(clampf(p.aim().y, -1.0, 1.0)), p.camera.global_position.y - at.y, tall, wide)
	if off < INF and to.length() > wide:
		# a wall between hides it. The thing may be solid itself, so the look ends at its near side
		var chest := p.global_position + Vector3.UP
		var ray := PhysicsRayQueryParameters3D.create(chest, chest + to - to.normalized() * wide + Vector3(0, at.y - p.global_position.y, 0), 3)
		if not p.get_world_3d().direct_space_state.intersect_ray(ray).is_empty():
			return INF
	return off


## How far a look misses an upright thing `ahead` metres before the eye and `aside` metres beside that line. `down` is how far the
## eye looks down, in radians, and `eye` how high it is over the thing's foot.
static func aim(ahead: float, aside: float, down: float, eye: float, tall: float, wide: float) -> float:
	if ahead < 0.0 and Vector2(ahead, aside).length() > wide:
		return INF
	var depth := maxf(0.01, ahead)
	var head := atan2(eye - tall, depth)
	var foot := atan2(eye + 0.12, depth)
	var over_or_under := maxf(0.0, maxf(head - down, down - foot))
	var past := atan2(maxf(0.0, aside - wide), depth)
	if past > 0.10 or over_or_under > 0.14:
		return INF
	return 5.0 * (past + over_or_under) + aside + depth * 0.12 + absf(down - (head + foot) / 2.0) * 0.18
