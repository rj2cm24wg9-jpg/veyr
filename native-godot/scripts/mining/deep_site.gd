class_name DeepSite
extends Node3D
## The deep in the world. Rock near the hero is grown and drawn on threads, nearest first, and one finished chunk is put
## in the tree each physics frame. This node's origin is the shaft head.

const SPAN := DeepRock.SPAN
## How far rock is drawn, in chunks of 8 m (sideways, up and down), and how many jobs may be out at once, for each preset.
## Series S takes "performance" by itself.
const VIEW := {"performance": [3, 2, 2], "balanced": [4, 2, 3], "quality": [5, 3, 3]}

var field: DeepField
var last_apply_ms := 0.0 ## what the last finished chunk cost the main thread
var worst_apply_ms := 0.0
var apply_ms_sum := 0.0
var applied := 0
var _shown: Dictionary = {} ## chunk -> StaticBody3D, or null where there is only rock or only air
var _busy: Dictionary = {} ## chunk -> true, while a thread grows or draws it
var _dirty: Dictionary = {} ## drawn, and dug since
var _done: Array = []
var _lock := Mutex.new()
var _tasks: Array[int] = []
var _order: Array[Vector3i] = [] ## offsets from the hero's chunk, nearest first
var _order_for := ""
var _centre := Vector3i(0, 1 << 20, 0)
var _era := 0 ## goes up when the field is replaced, so late jobs for the old one are ignored
var _paint := ShaderMaterial.new()


func _init(p_field: DeepField = null) -> void:
	field = p_field if p_field else DeepField.new()
	_paint.shader = load("res://shaders/deep_rock.gdshader")


func _exit_tree() -> void:
	for t in _tasks:
		WorkerThreadPool.wait_for_task_completion(t)
	_tasks.clear()


## Replaces every rock of it, for a loaded save or a new journey.
func use(p_field: DeepField) -> void:
	_era += 1
	field = p_field
	for c: Vector3i in _shown.keys():
		_remove(c)
	_busy.clear()
	_dirty.clear()


## Where the shaft lets you down, standing on the first chamber's floor.
func landing() -> Vector3:
	var p := DeepRock.LANDING
	while p.y > -DeepRock.DEPTH and field.density_at(p) < DeepRock.SURFACE:
		p.y -= 1
	return to_global(Vector3(p) * DeepRock.CELL + Vector3.UP * (DeepRock.CELL + 0.1))


func depth_of(where: Vector3) -> float:
	return maxf(0.0, -to_local(where).y)


func layer_at(where: Vector3) -> int:
	return DeepRock.layer_of(floori(to_local(where).y / DeepRock.CELL))


## Is the rock round a body there, so it can be let move?
func ready_at(where: Vector3) -> bool:
	var at := to_local(where)
	for y: float in [-2.0, 2.0]:
		for s: Vector2 in [Vector2(-1, -1), Vector2(1, -1), Vector2(-1, 1), Vector2(1, 1)]:
			if not _shown.has(DeepRock.chunk_of(Vector3i(((at + Vector3(s.x, y, s.y)) / DeepRock.CELL).floor()))):
				return false
	return true


func dig_at(where: Vector3, radius: float, pick_tier: int) -> Dictionary:
	var r := field.dig(to_local(where), radius, pick_tier)
	_touched(r.cells)
	return r


## `body` is a box in the world that must stay clear.
func lay_at(where: Vector3, body := AABB()) -> Dictionary:
	var r := field.lay(to_local(where), AABB(to_local(body.position), body.size))
	_touched(r.cells)
	return r


## What another player dug or laid.
func apply(cells: Dictionary) -> bool:
	if not field.apply(cells):
		return false
	_touched(cells)
	return true


## Keeps the rock round a place drawn. Call every physics frame.
func follow(where: Vector3) -> void:
	_harvest()
	var c := DeepRock.chunk_of(Vector3i((to_local(where) / DeepRock.CELL).floor()))
	var preset: String = Settings.preset_name()
	if preset != _order_for:
		_order_for = preset
		_order = _offsets(VIEW[preset][0], VIEW[preset][1])
		_centre.y = 1 << 20
	if c != _centre:
		_centre = c
		_let_go()
	var free: int = VIEW[preset][2] - _tasks.size()
	# what was just struck comes first
	for d: Vector3i in _dirty.keys():
		if free > 0 and not _busy.has(d):
			_dirty.erase(d)
			if _start(d):
				free -= 1
	for o in _order:
		if free <= 0:
			return
		if not _shown.has(c + o) and not _busy.has(c + o):
			free -= _want(c + o)


## How many jobs it started toward drawing a chunk.
func _want(c: Vector3i) -> int:
	if not DeepRock.in_world(c):
		_shown[c] = null
		return 0
	var missing: Array[Vector3i] = []
	for y in 3:
		for z in 3:
			for x in 3:
				var n := c + Vector3i(x - 1, y - 1, z - 1)
				if not field.chunks.has(n):
					missing.append(n)
	if missing.is_empty():
		return 1 if _start(c) else 0
	missing = missing.filter(func(n: Vector3i) -> bool: return not _busy.has(n))
	if missing.is_empty():
		return 0
	for n in missing:
		_busy[n] = true
	var era := _era
	var noise := field.noise
	var world_seed := field.world_seed
	_tasks.append(WorkerThreadPool.add_task(func() -> void:
		var grown := {}
		for n in missing:
			grown[n] = DeepRock.grow(world_seed, noise, n)
		_hand_in({"era": era, "grown": grown}), false, "grow the deep"))
	return 1


## Sends a chunk to be drawn. False if there is nothing in it to draw.
func _start(c: Vector3i) -> bool:
	var around: Array = []
	var solid := true
	for y in 3:
		for z in 3:
			for x in 3:
				var n := field.chunk(c + Vector3i(x - 1, y - 1, z - 1))
				solid = solid and n.solid
				around.append(n)
	if solid:
		_shown[c] = null
		return false
	# copies: the hero may dig while the thread reads
	around = around.map(func(n: Dictionary) -> Array: return [n.density.duplicate(), n.material.duplicate()])
	_busy[c] = true
	var era := _era
	_tasks.append(WorkerThreadPool.add_task(func() -> void:
		_hand_in({"era": era, "chunk": c, "mesh": DeepWindow.cut(c, around).draw()}), false, "draw the deep"))
	return true


func _hand_in(r: Dictionary) -> void:
	_lock.lock()
	_done.append(r)
	_lock.unlock()


func _harvest() -> void:
	_tasks = _tasks.filter(func(t: int) -> bool:
		if not WorkerThreadPool.is_task_completed(t):
			return true
		WorkerThreadPool.wait_for_task_completion(t)
		return false)
	while true:
		_lock.lock()
		var r: Dictionary = _done.pop_front() if not _done.is_empty() else {}
		_lock.unlock()
		if r.is_empty():
			return
		if r.era != _era:
			continue
		if r.has("grown"):
			for c: Vector3i in r.grown:
				_busy.erase(c)
				if not field.chunks.has(c): # it may have been dug into while the thread grew it
					field.take(c, r.grown[c])
			continue
		_busy.erase(r.chunk)
		var t := Time.get_ticks_usec()
		_show(r.chunk, r.mesh)
		last_apply_ms = (Time.get_ticks_usec() - t) / 1000.0
		worst_apply_ms = maxf(worst_apply_ms, last_apply_ms)
		apply_ms_sum += last_apply_ms
		applied += 1
		return


func _show(c: Vector3i, m: Dictionary) -> void:
	if m.is_empty():
		_remove(c)
		_shown[c] = null
		return
	var body: StaticBody3D = _shown.get(c)
	if body == null:
		body = StaticBody3D.new()
		body.collision_layer = 2
		body.collision_mask = 0
		body.position = Vector3(c * SPAN - Vector3i.ONE) * DeepRock.CELL
		var view := MeshInstance3D.new()
		view.name = "View"
		view.material_override = _paint
		view.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		var shape := CollisionShape3D.new()
		shape.name = "Shape"
		body.add_child(view)
		body.add_child(shape)
		add_child(body)
		_shown[c] = body
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, m.arrays)
	(body.get_node("View") as MeshInstance3D).mesh = mesh
	var solid := ConcavePolygonShape3D.new()
	solid.backface_collision = true
	solid.set_faces(m.faces)
	(body.get_node("Shape") as CollisionShape3D).shape = solid


func _remove(c: Vector3i) -> void:
	var body: StaticBody3D = _shown.get(c)
	if body:
		body.queue_free()
	_shown.erase(c)


## Forgets what is well out of sight. A chunk's width of slack, so walking to and fro over a line costs nothing.
func _let_go() -> void:
	var r: Array = VIEW[_order_for]
	for c: Vector3i in _shown.keys():
		var o := (c - _centre).abs()
		if maxi(o.x, o.z) > r[0] + 1 or o.y > r[1] + 1:
			_remove(c)
			_dirty.erase(c)
	for c: Vector3i in field.chunks.keys():
		var o := (c - _centre).abs()
		if maxi(o.x, o.z) > r[0] + 3 or o.y > r[1] + 3:
			field.forget(c)


## A changed point is read by its own chunk, and by a neighbour if it is at the side they share.
func _touched(cells: Dictionary) -> void:
	for c: Vector3i in cells:
		var lo := Vector3i.ZERO
		var hi := Vector3i.ZERO
		for i: int in cells[c]:
			var p := Vector3i(i & 15, i >> 8, (i >> 4) & 15)
			for a in 3:
				if p[a] == 0:
					lo[a] = -1
				elif p[a] == SPAN - 1:
					hi[a] = 1
		for y in range(lo.y, hi.y + 1):
			for z in range(lo.z, hi.z + 1):
				for x in range(lo.x, hi.x + 1):
					var n := c + Vector3i(x, y, z)
					if _shown.has(n) or _busy.has(n):
						_dirty[n] = true


static func _offsets(wide: int, high: int) -> Array[Vector3i]:
	var all: Array = []
	for y in range(-high, high + 1):
		for z in range(-wide, wide + 1):
			for x in range(-wide, wide + 1):
				# a flattened ball, for the fog hides its corners: 89 chunks at most on "performance"
				if x * x + z * z + 2.25 * y * y <= wide * wide + 1:
					all.append([x * x + y * y + z * z, y, z, x])
	all.sort()
	var out: Array[Vector3i] = []
	for o: Array in all:
		out.append(Vector3i(o[3], o[1], o[2]))
	return out
