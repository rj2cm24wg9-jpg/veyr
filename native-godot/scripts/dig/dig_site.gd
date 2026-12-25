class_name DigSite
extends Node3D
## The field in the world: a mesh and a collider a chunk. Digging marks the chunks it touches. Worker threads work their
## new shape out from a still copy of the rock; the main thread only hands the results over, all the pictures at once so
## that no crack shows between chunks, and the colliders a few at a time.

## Tests run far faster than the clock, which a worker thread cannot: with this on, a job is waited for on the frame
## after it began, so that a hole takes as many frames to appear as it does in play.
static var lockstep := false

signal dug(result: Dictionary, where: Vector3)

const CHUNK := 16
const SHAPES_A_FRAME := 2

var field := DigField.new()
var last_remesh_ms := 0.0 ## what the last physics frame with something to hand over paid for it
var _dirty: Array[Vector3i] = []
var _task := -1 ## the worker threads' job, or -1
var _batch: Array[Vector3i] = []
var _built: Array = [] ## one {mesh, solid} for each of _batch, written by the workers
var _shapes: Array = [] ## [chunk, shape] still to hand over
var _chunks: Dictionary = {}
var _paint := StandardMaterial3D.new()


func _init() -> void:
	_paint.vertex_color_use_as_albedo = true
	_paint.vertex_color_is_srgb = true
	_paint.roughness = 0.95
	# the field's own ground level is this node's y = 0
	position.y = -field.ground * DigField.CELL


func _ready() -> void:
	rebuild_all()


## Half the field's width on the ground, for the hole the village floor leaves for it.
func half_width() -> Vector2:
	return Vector2(field.size.x - 1, field.size.z - 1) * DigField.CELL * 0.5


func rebuild_all() -> void:
	_finish()
	_dirty.clear()
	_shapes.clear()
	var n := (field.size + Vector3i.ONE * (CHUNK - 1)) / CHUNK
	for y in n.y:
		for z in n.z:
			for x in n.x:
				_dirty.append(Vector3i(x, y, z))
	_begin()
	_finish()
	while not _shapes.is_empty():
		_hand_shape()


func _exit_tree() -> void:
	_finish()


## True while a swing's hole is still being drawn.
func busy() -> bool:
	return _task != -1 or not _dirty.is_empty() or not _shapes.is_empty()


## One swing at a place in the world.
func dig_at(where: Vector3, radius: float, pick_tier: int) -> Dictionary:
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
		dug.emit(r, where)
	return r


func _physics_process(_dt: float) -> void:
	if not busy():
		return
	var t := Time.get_ticks_usec()
	if lockstep and _task != -1:
		WorkerThreadPool.wait_for_group_task_completion(_task)
		t = Time.get_ticks_usec()
		_take()
	elif _task != -1 and WorkerThreadPool.is_group_task_completed(_task):
		_finish()
	for i in SHAPES_A_FRAME:
		if not _shapes.is_empty():
			_hand_shape()
	if _task == -1 and not _dirty.is_empty():
		_begin()
	last_remesh_ms = (Time.get_ticks_usec() - t) / 1000.0


func load_data(d: Dictionary) -> bool:
	var ok := field.from_data(d)
	rebuild_all()
	return ok


func _begin() -> void:
	_batch = _dirty
	_dirty = []
	_built = []
	_built.resize(_batch.size())
	_task = WorkerThreadPool.add_group_task(_work.bind(field.still(), _batch, _built), _batch.size(), -1, false, "dug rock") # low priority: the physics step shares these threads


## On a worker thread: nothing in here may touch a node or the field itself.
static func _work(i: int, rock: DigField, batch: Array[Vector3i], out: Array) -> void:
	var m := DigMesher.build(rock, batch[i] * CHUNK, CHUNK)
	if m.indices.is_empty():
		out[i] = {}
		return
	var arrays: Array = []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = m.vertices
	arrays[Mesh.ARRAY_NORMAL] = m.normals
	arrays[Mesh.ARRAY_COLOR] = m.colors
	arrays[Mesh.ARRAY_INDEX] = m.indices
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	var faces := PackedVector3Array()
	faces.resize(m.indices.size())
	var at: PackedInt32Array = m.indices
	var points: PackedVector3Array = m.vertices
	for k in at.size():
		faces[k] = points[at[k]]
	out[i] = {"mesh": mesh, "faces": faces}


func _finish() -> void:
	if _task == -1:
		return
	WorkerThreadPool.wait_for_group_task_completion(_task)
	_take()


## The workers' answers, handed over.
func _take() -> void:
	_task = -1
	for i in _batch.size():
		var c := _batch[i]
		var r: Dictionary = _built[i]
		if not _chunks.has(c):
			if r.is_empty():
				continue
			_chunks[c] = _chunk(c)
		_chunks[c].view.mesh = r.get("mesh")
		# a chunk dug again before its last collider went over needs only the newest
		_shapes = _shapes.filter(func(s: Array) -> bool: return s[0] != c)
		_shapes.append([c, r.get("faces", PackedVector3Array())])
	_batch = []
	_built = []


func _hand_shape() -> void:
	var s: Array = _shapes.pop_front()
	var solid: ConcavePolygonShape3D
	if not s[1].is_empty():
		solid = ConcavePolygonShape3D.new()
		solid.backface_collision = true
		solid.set_faces(s[1])
	_chunks[s[0]].shape.shape = solid


func _chunk(c: Vector3i) -> Dictionary:
	var body := StaticBody3D.new()
	body.name = "Chunk_%d_%d_%d" % [c.x, c.y, c.z]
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
	return {"view": view, "shape": shape}
