class_name NpcPaths
extends RefCounted
## Simple ways round the houses: a grid over where people walk, shut where something solid stands. Built once when a zone
## is entered, so asking for a way in play only searches the grid.

const CELL := 0.5

var _grid := AStarGrid2D.new()


func build(world: Node3D, around: Rect2) -> void:
	_grid.region = Rect2i(Vector2i((around.position / CELL).floor()), Vector2i((around.size / CELL).ceil()))
	_grid.cell_size = Vector2(CELL, CELL)
	_grid.diagonal_mode = AStarGrid2D.DIAGONAL_MODE_ONLY_IF_NO_OBSTACLES
	_grid.update()
	var space := world.get_world_3d().direct_space_state
	var ball := SphereShape3D.new()
	ball.radius = 0.35
	var q := PhysicsShapeQueryParameters3D.new()
	q.shape = ball
	q.collision_mask = 1
	for x in range(_grid.region.position.x, _grid.region.end.x):
		for z in range(_grid.region.position.y, _grid.region.end.y):
			var p := Vector3(x * CELL, 0, z * CELL)
			p.y = world.height_at(p.x, p.z) + 0.9
			q.transform = Transform3D(Basis(), p)
			if not space.intersect_shape(q, 1).is_empty():
				_grid.set_point_solid(Vector2i(x, z))


## Whether a person could stand there.
func free_at(at: Vector3) -> bool:
	var c := _cell(at)
	return _grid.is_in_boundsv(c) and not _grid.is_point_solid(c)


## The corners of a walk from one place to another, the last one being `to`. Straight there if the grid knows no way.
func way(from: Vector3, to: Vector3) -> PackedVector2Array:
	var out := PackedVector2Array()
	var a := _open_near(_cell(from))
	var b := _open_near(_cell(to))
	if _grid.is_in_boundsv(a) and _grid.is_in_boundsv(b):
		var p := _grid.get_point_path(a, b, true)
		# only the corners: a straight run is one leg
		for i in range(1, p.size() - 1):
			if (p[i] - p[i - 1]).angle_to(p[i + 1] - p[i]) != 0.0:
				out.append(p[i])
		if not p.is_empty():
			out.append(p[p.size() - 1])
	out.append(Vector2(to.x, to.z))
	return out


func _cell(at: Vector3) -> Vector2i:
	return Vector2i(roundi(at.x / CELL), roundi(at.z / CELL))


## The cell itself, or the nearest open one: a counter or a bench may be where someone's work is.
func _open_near(c: Vector2i) -> Vector2i:
	for r in 6:
		for x in range(-r, r + 1):
			for z in range(-r, r + 1):
				var n := c + Vector2i(x, z)
				if _grid.is_in_boundsv(n) and not _grid.is_point_solid(n):
					return n
	return c
