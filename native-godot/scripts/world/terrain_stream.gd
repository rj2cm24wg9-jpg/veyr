class_name TerrainStream
extends Node3D
## Keeps the land round `focus` drawn and solid. Squares are worked out on worker threads and put into the scene a few at
## a time. A new set is shown only when all of it is ready, so there is never a hole. Colliders are apart from what is
## drawn: always at one metre, only near the focus, and made on the spot if somebody arrives before the thread does.

## Everything wanted is drawn.
signal settled

const MOVE := 8.0 ## how far the focus goes before the squares are picked again
const JOBS := 4
const PLACE_USEC := 1500 ## a frame's allowance for putting finished squares into the scene
const SOLID_NEAR := 24.0
const SOLID_KEEP := 64.0

class Job:
	extends RefCounted
	var key: Vector3i
	var solid := false
	var passed := false ## made on the spot meanwhile, so no thread need begin it
	var task := -1
	var usec := 0
	var arrays: Array = []
	var trees: Array[PackedFloat32Array] = []
	var heights: PackedFloat32Array
	var trunks: Array = []

	func run(shape: WildsShape) -> void:
		if passed:
			return
		var t := Time.get_ticks_usec()
		if solid:
			heights = TerrainMesher.heights(shape, key.x, key.y)
			trunks = shape.trees(Vector2i(key.x, key.y) / TerrainLod.LEAF)
		else:
			arrays = TerrainMesher.arrays(shape, key.x, key.y, key.z)
			trees = TerrainMesher.trees(shape, key.x, key.y, key.z)
		usec = Time.get_ticks_usec() - t

var shape := WildsShape.new()
var focus: Node3D
var also: Array[Node3D] = [] ## friends elsewhere in our world: the ground is solid round them too, for the foes they fight
var stays: Array[Vector3] = [] ## places with somebody to stand on them however far off the focus is
var governor := DetailGovernor.new()
## Off where there is no screen: frame times there say nothing.
var governed := DisplayServer.get_name() != "headless"
var shown: Dictionary = {} ## square -> node
var solid: Dictionary = {} ## square -> StaticBody3D
var is_settled := false
## For tests and the benchmark: what each step took, in microseconds.
var mesh_usec: Array[int] = []
var place_usec: Array[int] = []
var made_on_the_spot := 0

var _want: Dictionary = {}
var _made: Dictionary = {}
var _jobs: Dictionary = {} ## square -> Job
var _solid_jobs: Dictionary = {}
var _passed: Array[Job] = [] ## their threads still have to hand them back
var _queue: Array[Vector3i] = []
var _from := Vector2.INF
var _last := 0
var _paint := StandardMaterial3D.new()
var _trees: Dictionary[Vector3i, Array] = {} ## square -> where its broad crowns stand, and its firs
var _wood: Array[MultiMeshInstance3D] = [] ## near broad crowns, near firs, far broad crowns, far firs


func _init() -> void:
	name = "TerrainStream"
	# before whoever walks on it
	process_physics_priority = -10
	_paint.vertex_color_use_as_albedo = true
	_paint.vertex_color_is_srgb = true
	_paint.roughness = 0.95
	for i in 4:
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.mesh = TerrainMesher.tree(i < 2, i % 2 == 1)
		var n := MultiMeshInstance3D.new()
		n.multimesh = mm
		n.material_override = Still.plain()
		n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if i < 2 else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(n)
		_wood.append(n)


func _ready() -> void:
	Settings.changed.connect(_on_setting)


func _exit_tree() -> void:
	for jobs: Dictionary in [_jobs, _solid_jobs]:
		for j: Job in jobs.values():
			WorkerThreadPool.wait_for_task_completion(j.task)
		jobs.clear()
	for j in _passed:
		WorkerThreadPool.wait_for_task_completion(j.task)
	_passed.clear()
	for n: Node in _made.values():
		n.free()
	_made.clear()


func _on_setting(id: String) -> void:
	if id == "preset":
		governor = DetailGovernor.new()
		_from = Vector2.INF


## How finely the land is divided here: the preset's own, less whatever the governor has taken.
func reach() -> float:
	return 1.6 / sqrt(float(Settings.preset().lod)) * governor.detail()


func _process(_dt: float) -> void:
	if not focus:
		return
	var now := Time.get_ticks_usec()
	if governed and _last:
		var p := Settings.preset()
		var budget := 1000.0 / float(p.fps)
		var room: bool = Perf._gpu > budget * Perf.GPU_ROOM and Perf.scale_now > float(p.low) + 0.001
		if governor.feed((now - _last) / 1000.0, budget, room):
			_from = Vector2.INF
	_last = now
	var here := Vector2(focus.global_position.x, focus.global_position.z)
	if _want.is_empty() and here.distance_to(_from) > MOVE:
		_pick(here)
	_collect(now)
	_start()
	if not _want.is_empty() and _queue.is_empty() and _jobs.is_empty(): # everything wanted is made
		_show()


func _pick(here: Vector2) -> void:
	_from = here
	_want = TerrainLod.pick(shape, here, reach(), Settings.preset().far)
	_queue.assign(_want.keys().filter(func(k: Vector3i) -> bool: return not shown.has(k)))
	# nearest last, where it is taken from
	_queue.sort_custom(func(a: Vector3i, b: Vector3i) -> bool: return TerrainLod.distance(a, here) > TerrainLod.distance(b, here))
	is_settled = false


func _start() -> void:
	while _jobs.size() < JOBS and not _queue.is_empty():
		var k: Vector3i = _queue.pop_back()
		_jobs[k] = _job(k, false)


func _job(k: Vector3i, solid_: bool) -> Job:
	var j := Job.new()
	j.key = k
	j.solid = solid_
	j.task = WorkerThreadPool.add_task(j.run.bind(shape), false, "land")
	return j


func _collect(since: int) -> void:
	for k: Vector3i in _jobs.keys():
		var j: Job = _jobs[k]
		if not WorkerThreadPool.is_task_completed(j.task):
			continue
		WorkerThreadPool.wait_for_task_completion(j.task)
		_jobs.erase(k)
		var t := Time.get_ticks_usec()
		_made[k] = _place(j)
		var end := Time.get_ticks_usec()
		mesh_usec.append(j.usec)
		place_usec.append(end - t)
		if mesh_usec.size() > 4096:
			mesh_usec.clear()
			place_usec.clear()
		if end - since > PLACE_USEC:
			return


func _place(j: Job) -> Node3D:
	var n := MeshInstance3D.new()
	n.position = Vector3(j.key.x, 0, j.key.y)
	n.visible = false
	n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF # as in the live game: trees throw shadows, ground does not
	if not j.arrays.is_empty():
		var m := ArrayMesh.new()
		m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, j.arrays)
		n.mesh = m
		n.material_override = _paint
	_trees[j.key] = j.trees
	add_child(n)
	return n


func _show() -> void:
	for k: Vector3i in shown.keys():
		if not _want.has(k):
			(shown[k] as Node).queue_free()
			shown.erase(k)
			_trees.erase(k)
	for k: Vector3i in _made:
		var n: Node3D = _made[k]
		n.visible = true
		shown[k] = n
	_made.clear()
	_want.clear()
	_grow()
	is_settled = true
	settled.emit()


## The whole wood is four draws, however many squares it stands in.
func _grow() -> void:
	var places: Array[PackedFloat32Array] = [PackedFloat32Array(), PackedFloat32Array(), PackedFloat32Array(), PackedFloat32Array()]
	for k: Vector3i in shown:
		for i in 2:
			places[i if k.z == TerrainLod.LEAF else i + 2].append_array(_trees[k][i])
	for i in 4:
		var mm := _wood[i].multimesh
		mm.instance_count = places[i].size() / 12
		if mm.instance_count:
			mm.buffer = places[i]


func _physics_process(_dt: float) -> void:
	if focus:
		make_solid(focus.global_position)
		for n in also:
			make_solid(n.global_position)
		for at in stays:
			make_solid(at)


## Colliders for the ground round a point. The square under it is there when this returns.
func make_solid(at: Vector3) -> void:
	var here := Vector2(at.x, at.z)
	for k: Vector3i in _solid_jobs.keys():
		var j: Job = _solid_jobs[k]
		if WorkerThreadPool.is_task_completed(j.task):
			WorkerThreadPool.wait_for_task_completion(j.task)
			_solid_jobs.erase(k)
			_harden(j)
		elif TerrainLod.distance(k, here) <= 1.0:
			# below it is made on the spot: that is half a millisecond, and waiting is for all that stands in line before it
			j.passed = true
			_passed.append(j)
			_solid_jobs.erase(k)
	for i in range(_passed.size() - 1, -1, -1):
		if WorkerThreadPool.is_task_completed(_passed[i].task):
			WorkerThreadPool.wait_for_task_completion(_passed[i].task)
			_passed.remove_at(i)
	var size := TerrainLod.LEAF
	var lo := Vector2i(((here - Vector2.ONE * SOLID_NEAR) / size).floor())
	var hi := Vector2i(((here + Vector2.ONE * SOLID_NEAR) / size).floor())
	for z in range(lo.y, hi.y + 1):
		for x in range(lo.x, hi.x + 1):
			var k := Vector3i(x * size, z * size, size)
			if solid.has(k) or _solid_jobs.has(k) or shape.hidden(k.x, k.y, size):
				continue
			if TerrainLod.distance(k, here) <= 1.0:
				var j := Job.new()
				j.key = k
				j.solid = true
				j.run(shape)
				_harden(j)
				made_on_the_spot += 1
			else:
				_solid_jobs[k] = _job(k, true)
	var kept: Array[Vector2] = [here]
	for n: Node3D in also + ([focus] as Array[Node3D]):
		if n:
			kept.append(Vector2(n.global_position.x, n.global_position.z))
	for p in stays:
		kept.append(Vector2(p.x, p.z))
	for k: Vector3i in solid.keys():
		if kept.all(func(p: Vector2) -> bool: return TerrainLod.distance(k, p) > SOLID_KEEP):
			(solid[k] as Node).queue_free()
			solid.erase(k)


func _harden(j: Job) -> void:
	var body := StaticBody3D.new()
	body.collision_mask = 0
	body.position = Vector3(j.key.x, 0, j.key.y)
	var ground := HeightMapShape3D.new()
	ground.map_width = TerrainMesher.CELLS + 1
	ground.map_depth = TerrainMesher.CELLS + 1
	ground.map_data = j.heights
	var g := CollisionShape3D.new()
	g.shape = ground
	g.position = Vector3(0.5, 0, 0.5) * j.key.z
	body.add_child(g)
	for t: Vector4 in j.trunks:
		var box := BoxShape3D.new()
		box.size = Vector3(0.7 * t.w, 5, 0.7 * t.w)
		var c := CollisionShape3D.new()
		c.shape = box
		c.position = Vector3(t.x - j.key.x, t.y + 2.0, t.z - j.key.y)
		body.add_child(c)
	add_child(body)
	solid[j.key] = body
