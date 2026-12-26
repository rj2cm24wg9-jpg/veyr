class_name DigSite
extends Node3D
## The field in the world: a mesh and a collider a chunk. Digging marks the chunks it touches. Worker threads work their
## new shape out from a still copy of the rock, and the main thread only hands it over: the pictures of one swing all at
## once, so that no crack shows between chunks, and the colliders a few a step.

signal dug(result: Dictionary, where: Vector3)
## Our own swing took something away: what a friend's world needs to do the same.
signal swung(where: Vector3, radius: float, pick_tier: int)

const CHUNK := 16
const BATCH := 8 ## chunks worked out together: as many as one swing can touch
const LATE := 8 ## physics steps after which a batch is waited for, so that the rock is never far behind the pick
const SOLID_A_STEP := 2 ## colliders handed over in one physics step
const REACH := 2.0 ## metres round somebody where the rock is there at once when the whole hill changes

## One chunk, worked out on a worker thread. Arrays only: one thread alone may give the graphics card work.
class Job:
	extends RefCounted
	var chunk: Vector3i
	var task := -1
	var arrays: Array = []
	var faces := PackedVector3Array()

	func run(rock: DigField) -> void:
		var m := DigMesher.build(rock, chunk * CHUNK, CHUNK)
		if m.indices.is_empty():
			return
		arrays.resize(Mesh.ARRAY_MAX)
		arrays[Mesh.ARRAY_VERTEX] = m.vertices
		arrays[Mesh.ARRAY_NORMAL] = m.normals
		arrays[Mesh.ARRAY_COLOR] = m.colors
		arrays[Mesh.ARRAY_INDEX] = m.indices
		var at: PackedInt32Array = m.indices
		var points: PackedVector3Array = m.vertices
		faces.resize(at.size())
		for i in at.size():
			faces[i] = points[at[i]]

var field := DigField.new()
var last_remesh_ms := 0.0 ## what the last physics step with something to hand over paid for it
var _dirty: Array[Vector3i] = [] ## to be worked out, what was struck first in front
var _jobs: Array[Job] = [] ## the batch the worker threads have
var _steps := 0 ## how long they have had it
var _stale := false ## the whole hill has changed since they were given it
var _solid: Array[Job] = [] ## colliders still to hand over
var _chunks: Dictionary = {}
var _paint := StandardMaterial3D.new()


func _init() -> void:
	_paint.vertex_color_use_as_albedo = true
	_paint.vertex_color_is_srgb = true
	_paint.roughness = 0.95
	# the field's own ground level is this node's y = 0
	position.y = -field.ground * DigField.CELL
	# a menu that stops the world must not leave half a hill behind it
	process_mode = Node.PROCESS_MODE_ALWAYS


func _ready() -> void:
	rebuild_all()


## Half the field's width on the ground, for the hole the village floor leaves for it.
func half_width() -> Vector2:
	return Vector2(field.size.x - 1, field.size.z - 1) * DigField.CELL * 0.5


func _exit_tree() -> void:
	for j in _jobs:
		WorkerThreadPool.wait_for_task_completion(j.task)
	_jobs.clear()


## True while something is still to be drawn.
func busy() -> bool:
	return not (_dirty.is_empty() and _solid.is_empty() and (_jobs.is_empty() or _stale))


## Draws the whole hill anew. All of it is there when this returns, unless somebody stands at `near`: then the rock round
## them is, and the rest follows while the game goes on, nearest first.
func rebuild_all(near := Vector3.INF) -> void:
	_stale = true
	_solid.clear()
	_dirty.clear()
	var here := to_local(near) if near.is_finite() else near
	var now: Array[Vector3i] = []
	var n := (field.size + Vector3i.ONE * (CHUNK - 1)) / CHUNK
	var side := CHUNK * DigField.CELL
	for y in n.y:
		for z in n.z:
			for x in n.x:
				var c := Vector3i(x, y, z)
				if not here.is_finite() or AABB(Vector3(c) * side, Vector3.ONE * side).grow(REACH).has_point(here):
					now.append(c)
				else:
					_dirty.append(c)
	_dirty.sort_custom(func(a: Vector3i, b: Vector3i) -> bool:
		return ((Vector3(a) + Vector3.ONE * 0.5) * side).distance_squared_to(here) < ((Vector3(b) + Vector3.ONE * 0.5) * side).distance_squared_to(here))
	for j in _send(now, true):
		WorkerThreadPool.wait_for_task_completion(j.task)
		_show(j)
		_harden(j)


## One swing at a place in the world.
func dig_at(where: Vector3, radius: float, pick_tier: int) -> Dictionary:
	var r := _dig(where, radius, pick_tier)
	if r.changed:
		swung.emit(where, radius, pick_tier)
	return r


## A friend's swing: the rock goes, and what it yields is theirs. Swings only ever take away, so two consoles that heard
## the same ones in another order still end with the same rock.
func dig_for_friend(where: Vector3, radius: float, pick_tier: int) -> void:
	var ours := field.spare.duplicate()
	_dig(where, radius, pick_tier)
	field.spare = ours


func _dig(where: Vector3, radius: float, pick_tier: int) -> Dictionary:
	var r := field.dig(to_local(where), radius, pick_tier)
	if r.changed:
		# a cell reads the points one further on, and a chunk draws cells one further back
		var lo: Vector3i = (r.lo - Vector3i.ONE).clamp(Vector3i.ZERO, field.size) / CHUNK
		var hi: Vector3i = (r.hi + Vector3i.ONE).clamp(Vector3i.ZERO, field.size - Vector3i.ONE) / CHUNK
		for y in range(lo.y, hi.y + 1):
			for z in range(lo.z, hi.z + 1):
				for x in range(lo.x, hi.x + 1):
					var c := Vector3i(x, y, z)
					if not _dirty.has(c):
						_dirty.append(c)
		# the chunk that was struck first
		var struck := Vector3i((to_local(where) / DigField.CELL).floor()) / CHUNK
		if _dirty.has(struck):
			_dirty.erase(struck)
			_dirty.push_front(struck)
		if _jobs.is_empty():
			_begin()
		dug.emit(r, where)
	return r


func _physics_process(_dt: float) -> void:
	if not busy() and _jobs.is_empty():
		return
	var t := Time.get_ticks_usec()
	_steps += 1
	if _steps >= LATE or _jobs.all(func(j: Job) -> bool: return WorkerThreadPool.is_task_completed(j.task)):
		_finish()
	for i in mini(SOLID_A_STEP, _solid.size()):
		_harden(_solid.pop_front())
	if _jobs.is_empty() and not _dirty.is_empty():
		_begin()
	last_remesh_ms = (Time.get_ticks_usec() - t) / 1000.0


## Lays saved digging over a fresh field, and draws it as `rebuild_all` does.
func load_data(d: Dictionary, near := Vector3.INF) -> bool:
	var ok := field.from_data(d)
	rebuild_all(near)
	return ok


func _begin() -> void:
	_jobs = _send(_dirty.slice(0, BATCH), false) # behind the physics step and the drawing, which share these threads
	_dirty = _dirty.slice(BATCH)
	_steps = 0
	_stale = false


func _send(chunks: Array[Vector3i], at_once: bool) -> Array[Job]:
	var rock := field.still()
	var jobs: Array[Job] = []
	for c in chunks:
		var j := Job.new()
		j.chunk = c
		j.task = WorkerThreadPool.add_task(j.run.bind(rock), at_once, "dug rock")
		jobs.append(j)
	return jobs


func _finish() -> void:
	for j in _jobs:
		WorkerThreadPool.wait_for_task_completion(j.task)
		if _stale:
			continue
		_show(j)
		# a chunk dug again before its last collider went over needs only the newest
		_solid = _solid.filter(func(old: Job) -> bool: return old.chunk != j.chunk)
		_solid.append(j)
	_jobs.clear()


func _show(j: Job) -> void:
	var body: StaticBody3D = _chunks.get(j.chunk)
	if body == null:
		if j.arrays.is_empty():
			return
		body = StaticBody3D.new()
		body.name = "Chunk_%d_%d_%d" % [j.chunk.x, j.chunk.y, j.chunk.z]
		body.collision_layer = 2
		body.collision_mask = 0
		var view := MeshInstance3D.new()
		view.name = "View"
		view.material_override = _paint
		var shape := CollisionShape3D.new()
		shape.name = "Shape"
		body.add_child(view)
		body.add_child(shape)
		add_child(body)
		_chunks[j.chunk] = body
	var mesh: ArrayMesh
	if not j.arrays.is_empty():
		mesh = ArrayMesh.new()
		mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, j.arrays)
	(body.get_node("View") as MeshInstance3D).mesh = mesh


func _harden(j: Job) -> void:
	if not _chunks.has(j.chunk):
		return
	var solid: ConcavePolygonShape3D
	if not j.faces.is_empty():
		solid = ConcavePolygonShape3D.new()
		solid.backface_collision = true
		solid.set_faces(j.faces)
	(_chunks[j.chunk].get_node("Shape") as CollisionShape3D).shape = solid
