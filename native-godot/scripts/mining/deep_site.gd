class_name DeepSite
extends Node3D
## The deep in the world. Rock near the hero is grown and drawn on threads, nearest first, and one finished chunk is put
## in the tree each physics frame. This node's origin is the shaft head.

signal swung(where: Vector3, radius: float, pick_tier: int)
signal laid(where: Vector3, material: int) ## our own fill set in the deep, for friends to be told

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
	if r.changed:
		swung.emit(where, radius, pick_tier)
	return r


## A friend's swing down the shaft: the rock goes, and what it yields is theirs (as DigSite.dig_for_friend).
func dig_for_friend(where: Vector3, radius: float, pick_tier: int) -> void:
	var ours := field.spare.duplicate()
	var r := field.dig(to_local(where), radius, pick_tier)
	_touched(r.cells)
	field.spare = ours


## `body` is a box in the world that must stay clear.
func lay_at(where: Vector3, body := AABB(), material := DeepRock.RUBBLE) -> Dictionary:
	var r := field.lay(to_local(where), AABB(to_local(body.position), body.size), material)
	_touched(r.cells)
	if r.changed:
		laid.emit(where, material)
	return r


## Points one unit of fill would set here, for the panel's preview. Nothing is laid.
func preview_at(where: Vector3, body := AABB(), material := DeepRock.RUBBLE) -> int:
	return field.preview_lay(to_local(where), AABB(to_local(body.position), body.size) if body.has_volume() else AABB(), material)


## A friend's stone down the shaft: it stands in our rock too, and is not told on as ours.
func lay_for_friend(where: Vector3, body := AABB(), material := DeepRock.RUBBLE) -> Dictionary:
	var r := field.lay(to_local(where), AABB(to_local(body.position), body.size) if body.has_volume() else AABB(), material)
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
	if not field.source.in_world(c):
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
	var source := field.source
	_tasks.append(WorkerThreadPool.add_task(func() -> void:
		var grown := {}
		for n in missing:
			grown[n] = source.grow(n)
		_hand_in({"era": era, "grown": grown}), false, "grow the deep"))
	return 1


## Sends a chunk to be drawn. False if there is nothing in it to draw.
func _start(c: Vector3i) -> bool:
	var around: Array = []
	for y in 3:
		for z in 3:
			for x in 3:
				around.append(field.chunk(c + Vector3i(x - 1, y - 1, z - 1)))
	if _plain(c, around):
		_show(c, {})
		return false
	# copies: the hero may dig while the thread reads
	around = around.map(func(n: Dictionary) -> Array: return [n.density.duplicate(), n.material.duplicate()])
	_busy[c] = true
	var era := _era
	var draw := _drawing(c, around)
	_tasks.append(WorkerThreadPool.add_task(func() -> void:
		_hand_in({"era": era, "chunk": c, "mesh": draw.call()}), false, "draw the deep"))
	return true


## Is there no surface at all in a chunk, from the 27 round it?
func _plain(_c: Vector3i, around: Array) -> bool:
	return around.all(func(n: Dictionary) -> bool: return n.solid)


## What a thread does to draw a chunk.
func _drawing(c: Vector3i, around: Array) -> Callable:
	return func() -> Dictionary: return DeepWindow.cut(c, around).draw()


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
	if not m.has("faces"):
		_remove(c)
		_shown[c] = null
		return
	var body: StaticBody3D = _shown.get(c)
	if body == null:
		body = StaticBody3D.new()
		body.collision_layer = 2
		body.collision_mask = 0
		body.position = Vector3(c * SPAN - Vector3i.ONE) * DeepRock.CELL
		var shape := CollisionShape3D.new()
		shape.name = "Shape"
		body.add_child(shape)
		add_child(body)
		_shown[c] = body
	_put(body, "View", m.get("arrays", []), _paint)
	var solid := ConcavePolygonShape3D.new()
	solid.backface_collision = true
	solid.set_faces(m.faces)
	(body.get_node("Shape") as CollisionShape3D).shape = solid


## Gives a chunk one of its surfaces, or takes it away.
func _put(body: Node3D, what: String, arrays: Array, look: Material) -> MeshInstance3D:
	var view: MeshInstance3D = body.get_node_or_null(what)
	if arrays.is_empty():
		if view:
			view.mesh = null
		return view
	if view == null:
		view = MeshInstance3D.new()
		view.name = what
		view.material_override = look
		view.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		body.add_child(view)
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	view.mesh = mesh
	return view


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
