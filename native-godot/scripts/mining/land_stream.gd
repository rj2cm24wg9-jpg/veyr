class_name LandStream
extends TerrainStream
## The land's own stream, over a land that can be opened: columns of its ground can be left out, for LandSite to draw what
## is there instead. A square that changes keeps its old look and its old collider until both new ones are ready.

## A square that `reshape` changed has its new look and its new collider.
signal redrawn(square: Vector3i)

## What else must be there before the land counts as settled: the rock round a hero who wakes in a cave.
var until := Callable()

const AGAIN := 2 ## squares drawn anew at once

class Again:
	extends TerrainStream.Job
	func run(shape: WildsShape) -> void:
		arrays = TerrainMesher.arrays(shape, key.x, key.y, key.z)
		heights = LandStream.with_holes(TerrainMesher.heights(shape, key.x, key.y), shape, key)

var _age := 0 ## goes up with every new shape
var _changed: Dictionary[Vector3i, int] = {} ## square -> the age from which it looks as it does now
var _old: Dictionary[Vector3i, bool] = {} ## squares that are there with an older look
var _again: Dictionary = {} ## square -> Again


func _init(land: CaveLand) -> void:
	super()
	shape = land


func _exit_tree() -> void:
	for j: Job in _again.values():
		WorkerThreadPool.wait_for_task_completion(j.task)
	_again.clear()
	super()


## Gives the land another shape, which differs from this one only in `squares` (as TerrainLod names them, LEAF wide).
func reshape(to: CaveLand, squares: Array[Vector3i]) -> void:
	shape = to
	_age += 1
	for k in squares:
		_changed[k] = _age
		if shown.has(k) or solid.has(k):
			_old[k] = true


## What the ground is painted with, for whoever draws a piece of it.
func paint() -> Material:
	return _paint


func _process(dt: float) -> void:
	super(dt)
	if not is_settled and _want.is_empty() and _from.is_finite():
		is_settled = not until.is_valid() or until.call()
	for k: Vector3i in _again.keys():
		var j: Again = _again[k]
		if WorkerThreadPool.is_task_completed(j.task):
			WorkerThreadPool.wait_for_task_completion(j.task)
			_again.erase(k)
			_renew(j)
	for k: Vector3i in _old.keys():
		if _again.size() >= AGAIN:
			break
		if _again.has(k):
			continue
		_old.erase(k)
		var j := Again.new()
		j.key = k
		j.set_meta(&"age", _age)
		j.task = WorkerThreadPool.add_task(j.run.bind(shape), false, "land again")
		_again[k] = j


func _renew(j: Again) -> void:
	var k := j.key
	if int(j.get_meta(&"age")) < _changed.get(k, 0): # it changed again meanwhile
		if shown.has(k) or solid.has(k):
			_old[k] = true
		return
	if shown.has(k):
		var n: MeshInstance3D = shown[k]
		n.mesh = null
		if _any(j.arrays):
			var m := ArrayMesh.new()
			m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, j.arrays)
			n.mesh = m
			n.material_override = _paint
	if solid.has(k):
		(((solid[k] as Node).get_child(0) as CollisionShape3D).shape as HeightMapShape3D).map_data = j.heights
	redrawn.emit(k)


## Left out altogether, a square has points but no faces.
static func _any(arrays: Array) -> bool:
	return not arrays.is_empty() and not (arrays[Mesh.ARRAY_INDEX] as PackedInt32Array).is_empty()


func _job(k: Vector3i, solid_: bool) -> Job:
	var j := super(k, solid_)
	j.set_meta(&"age", _age)
	return j


func _place(j: Job) -> Node3D:
	if not _any(j.arrays):
		j.arrays = []
	var n := super(j)
	n.set_meta(&"age", j.get_meta(&"age"))
	return n


func _show() -> void:
	for k: Vector3i in _made:
		if int((_made[k] as Node).get_meta(&"age")) < _changed.get(k, 0):
			_old[k] = true
	super()
	if until.is_valid() and not until.call():
		is_settled = false


## A collider is always of the land as it is now, however long ago its heights were worked out: only holes ever change.
## A pick takes the ground for rock (layer 2); the trees on it are none, so their trunks get a body of their own.
func _harden(j: Job) -> void:
	j.heights = with_holes(j.heights, shape, j.key)
	super(j)
	var ground: StaticBody3D = solid[j.key]
	ground.collision_layer = 3
	if ground.get_child_count() > 1:
		var trunks := StaticBody3D.new()
		trunks.collision_mask = 0
		for c in ground.get_children().slice(1):
			ground.remove_child(c)
			trunks.add_child(c)
		ground.add_child(trunks)


## The heights of a square with NAN, which is a hole, where the land has no ground.
static func with_holes(heights: PackedFloat32Array, land: CaveLand, k: Vector3i) -> PackedFloat32Array:
	if land.has_gap(k):
		var n := TerrainMesher.CELLS + 1
		for z in n:
			for x in n:
				if land.gone(k.x + x, k.y + z):
					heights[z * n + x] = NAN
	return heights
