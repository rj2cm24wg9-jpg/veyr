class_name DigSite
extends Node3D
## The field in the world: a mesh and a collider a chunk. Digging marks the chunks it touches. Worker threads work their
## new shape out from a still copy of the rock, and the main thread only hands it over: the pictures of one swing all at
## once, so that no crack shows between chunks, everything else a few a step. It never waits for a thread: a console that is
## loading may have none to spare for a second.

signal dug(result: Dictionary, where: Vector3)
## Our own swing took something away: what a friend's world needs to do the same.
signal swung(where: Vector3, radius: float, pick_tier: int)

const CHUNK := 16
const BATCH := 8 ## chunks worked out together: as many as one swing can touch
const LATE := 8 ## physics steps without a chunk finished after which we shape one a step ourselves, so that the rock is never far behind the pick
const OVERDUE := 16 ## the same if threads are at a swing for so long, however slowly they get on. Not sooner: a shape makes a late frame
const SHOWN_A_STEP := 2 ## pictures of a whole new hill handed over in one physics step
const SOLID_A_STEP := 1500 ## triangles of colliders the same, which cost far more than pictures; or one, if it has more
const REACH := 2.0 ## metres round somebody where the rock is there at once when the whole hill changes

## One chunk, worked out by whoever comes to it first: a worker thread, or the main one. Arrays only: one thread alone may
## give the graphics card work.
class Job:
	extends RefCounted
	var chunk: Vector3i
	var rock: DigField
	var task := -1
	var arrays: Array = []
	var faces := PackedVector3Array()
	var _taken := false
	var _done := false
	var _lock := Mutex.new()

	## False if somebody has it already. Whoever takes it and does nothing has called it off.
	func take() -> bool:
		_lock.lock()
		var mine := not _taken
		_taken = true
		_lock.unlock()
		return mine

	func done() -> bool:
		_lock.lock()
		var is_so := _done
		_lock.unlock()
		return is_so

	func triangles() -> int:
		return faces.size() / 3

	func run() -> void:
		if take():
			shape_here()

	## For whoever has taken it.
	func shape_here() -> void:
		_shape()
		_lock.lock()
		_done = true
		_lock.unlock()

	func _shape() -> void:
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
var helped := 0 ## chunks we had to shape ourselves in play, because no thread had a moment for them
var last_remesh_ms := 0.0 ## what the last physics step with something to hand over paid for it
var _struck: Array[Vector3i] = [] ## to be worked out: what swings have touched, before anything else
var _dirty: Array[Vector3i] = [] ## the same: the rest of a hill that has changed as a whole, nearest first
var _jobs: Array[Job] = [] ## the batch that is being worked out
var _by_swing := false ## it is what swings have touched
var _ready_jobs := 0 ## how many of it are done
var _idle := 0 ## physics steps since another one was
var _age := 0 ## and since it began
var _spent: Array[Job] = [] ## done with, but the worker threads have yet to see that
var _pictures: Array[Job] = [] ## still to hand over
var _solid: Array[Job] = [] ## colliders the same
var _chunks: Dictionary = {}
var _paint := ShaderMaterial.new()


func _init() -> void:
	_paint.shader = load("res://shaders/deep_rock.gdshader") # strokes of stone, or a tunnel is one blur
	_paint.set_shader_parameter("cut", 1.0)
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
	_call_off()
	for j in _spent:
		WorkerThreadPool.wait_for_task_completion(j.task)
	_spent.clear()


## True while something is still to be drawn.
func busy() -> bool:
	return not (_struck.is_empty() and _dirty.is_empty() and _jobs.is_empty() and _pictures.is_empty() and _solid.is_empty())


## Draws the whole hill anew. All of it is there when this returns, unless somebody stands at `near`: then the rock round
## them is, and the rest follows while the game goes on, nearest first.
func rebuild_all(near := Vector3.INF) -> void:
	_call_off()
	_struck.clear()
	_dirty.clear()
	_pictures.clear()
	_solid.clear()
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
	_nearest_first(_dirty, here)
	var jobs := _send(now, true)
	for j in jobs:
		j.run()
	for j in jobs:
		WorkerThreadPool.wait_for_task_completion(j.task)
		_show(j)
		_harden(j)


static func _nearest_first(chunks: Array[Vector3i], here: Vector3) -> void:
	var at := here / (CHUNK * DigField.CELL) - Vector3.ONE * 0.5
	chunks.sort_custom(func(a: Vector3i, b: Vector3i) -> bool: return Vector3(a).distance_squared_to(at) < Vector3(b).distance_squared_to(at))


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
		var hit: Array[Vector3i] = []
		for y in range(lo.y, hi.y + 1):
			for z in range(lo.z, hi.z + 1):
				for x in range(lo.x, hi.x + 1):
					var c := Vector3i(x, y, z)
					_dirty.erase(c)
					if not _struck.has(c):
						hit.append(c)
		_nearest_first(hit, to_local(where)) # what is under the pick, and mostly under the feet, has its ground first
		_struck.append_array(hit)
		_begin.call_deferred() # still in this step, but with every swing of it
		dug.emit(r, where)
	return r


func _physics_process(_dt: float) -> void:
	if not busy() and _spent.is_empty():
		return
	var t := Time.get_ticks_usec()
	_spent = _spent.filter(_still_known)
	if not _jobs.is_empty():
		_follow()
	for i in mini(SHOWN_A_STEP, _pictures.size()):
		var j: Job = _pictures.pop_front()
		_show(j)
		_solid.append(j)
	var room := SOLID_A_STEP
	while not _solid.is_empty() and (room == SOLID_A_STEP or _solid[0].triangles() <= room):
		var j: Job = _solid.pop_front()
		room -= maxi(1, j.triangles())
		_harden(j)
	_begin()
	last_remesh_ms = (Time.get_ticks_usec() - t) / 1000.0


## Lays saved digging over a fresh field, and draws it as `rebuild_all` does.
func load_data(d: Dictionary, near := Vector3.INF) -> bool:
	var ok := field.from_data(d)
	rebuild_all(near)
	return ok


func _begin() -> void:
	if not _jobs.is_empty() or not is_inside_tree():
		return
	_by_swing = not _struck.is_empty()
	var next := _struck if _by_swing else _dirty
	if next.is_empty():
		return
	_jobs = _send(next.slice(0, BATCH), false) # behind the physics step and the drawing, which share these threads
	if _by_swing:
		_struck = _struck.slice(BATCH)
	else:
		_dirty = _dirty.slice(BATCH)
	_ready_jobs = 0
	_idle = 0
	_age = 0


func _send(chunks: Array[Vector3i], at_once: bool) -> Array[Job]:
	var jobs: Array[Job] = []
	for c in chunks:
		var j := Job.new()
		j.chunk = c
		j.rock = field.still() # one each, or the threads wait for each other; the rock itself is not copied
		j.task = WorkerThreadPool.add_task(j.run, at_once, "dug rock")
		jobs.append(j)
	return jobs


## Sees how far the batch is, and helps if no thread has a moment for it.
func _follow() -> void:
	var now := _jobs.reduce(func(n: int, j: Job) -> int: return n + int(j.done()), 0) as int
	_idle = _idle + 1 if now == _ready_jobs else 0
	_age += 1
	_ready_jobs = now
	if _idle >= LATE or _by_swing and _age >= OVERDUE:
		for j in _jobs:
			if not j.done() and j.take():
				j.shape_here()
				helped += 1
				_ready_jobs += 1
				_idle = LATE # and another in the next step, unless a thread has come to it
				break
	if _ready_jobs == _jobs.size():
		_finish()


func _finish() -> void:
	for j in _jobs:
		# of a chunk that was dug again before the last of it went over only the newest counts
		var other := func(old: Job) -> bool: return old.chunk != j.chunk
		_pictures = _pictures.filter(other)
		_solid = _solid.filter(other)
		if _by_swing:
			_show(j)
			_solid.append(j)
		else:
			_pictures.append(j)
	_spent.append_array(_jobs)
	_jobs.clear()


## What the worker threads have not begun they need not begin any more.
func _call_off() -> void:
	for j in _jobs:
		j.take()
	_spent.append_array(_jobs)
	_jobs.clear()


## The thread pool wants to be asked once more about every task it was given.
static func _still_known(j: Job) -> bool:
	if not WorkerThreadPool.is_task_completed(j.task):
		return true
	WorkerThreadPool.wait_for_task_completion(j.task)
	return false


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
