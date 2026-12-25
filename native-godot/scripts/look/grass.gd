class_name Grass
extends Node3D
## Grass round the eye, in squares worked out on worker threads and kept in a pool. How far and how thick follows the
## preset; past the middle of the reach a square shows half its tufts. None on roads, cobbles, floors and rock.

const CELL := 8.0
const JOBS := 3
## metres, and tufts a square metre
const REACH := {"performance": [20.0, 7.0], "balanced": [30.0, 12.0], "quality": [40.0, 15.0]}

class Job:
	extends RefCounted
	var cell: Vector2i
	var tufts := 0
	var task := -1
	var buffer: PackedFloat32Array

	func run(on: Grass) -> void:
		buffer = on.square(cell, tufts)

var plan: FloorPlan
var shape: WildsShape
## Places to keep clear so that they are seen: things to pick up, things to read. x, z, radius.
var clear: Array[Vector3] = []
## Hole in the floor where digging is: no grass over it.
var hole := Rect2()

var _shown: Dictionary[Vector2i, MultiMeshInstance3D] = {}
var _jobs: Dictionary[Vector2i, Job] = {}
var _pool: Array[MultiMeshInstance3D] = []
var _from := Vector2.INF
var _tuft: ArrayMesh
var _reach := 30.0
var _tufts := 768


func _init() -> void:
	name = "Grass"
	_tuft = tuft()


func _ready() -> void:
	# without a screen nobody looks, and tests take the steps themselves
	set_process(DisplayServer.get_name() != "headless")
	_fit()
	Settings.changed.connect(func(id: String) -> void:
		if id == "preset":
			_fit())


func _exit_tree() -> void:
	for j: Job in _jobs.values():
		WorkerThreadPool.wait_for_task_completion(j.task)
	_jobs.clear()


func _fit() -> void:
	var r: Array = REACH[Settings.preset_name()]
	_reach = r[0]
	_tufts = int(r[1] * CELL * CELL)
	Look.material("grass").set_shader_parameter("reach", _reach)
	for c in _shown.keys():
		_put_by(c)
	_from = Vector2.INF


func _process(_dt: float) -> void:
	var eye := get_viewport().get_camera_3d()
	if eye:
		step(Vector2(eye.global_position.x, eye.global_position.z))


## Square -> what is drawn there.
func shown() -> Dictionary[Vector2i, MultiMeshInstance3D]:
	return _shown


func is_settled() -> bool:
	return _jobs.is_empty() and _from != Vector2.INF


## Takes in what the worker threads have finished and asks for what is missing round `here`.
func step(here: Vector2) -> void:
	for c: Vector2i in _jobs.keys():
		var j := _jobs[c]
		if WorkerThreadPool.is_task_completed(j.task):
			WorkerThreadPool.wait_for_task_completion(j.task)
			_jobs.erase(c)
			if j.tufts == _tufts:
				_put(j)
			_from = Vector2.INF
			break # one a frame
	if here.distance_to(_from) < 1.5:
		return
	_from = here
	for c: Vector2i in _shown.keys():
		var far := _far(c, here)
		if far > _reach + CELL * 1.5:
			_put_by(c)
		elif _shown[c].multimesh:
			var all := _shown[c].multimesh.instance_count
			_shown[c].multimesh.visible_instance_count = all if far < _reach * 0.5 else all / 2
	# the nearest missing squares first
	var lack: Array[Vector2i] = []
	var span := ceili(_reach / CELL)
	var mid := Vector2i((here / CELL).floor())
	for y in range(mid.y - span, mid.y + span + 1):
		for x in range(mid.x - span, mid.x + span + 1):
			var c := Vector2i(x, y)
			if not _shown.has(c) and not _jobs.has(c) and _far(c, here) < _reach:
				lack.append(c)
	lack.sort_custom(func(a: Vector2i, b: Vector2i) -> bool: return _far(a, here) < _far(b, here))
	for c in lack:
		if _jobs.size() >= JOBS:
			break
		var j := Job.new()
		j.cell = c
		j.tufts = _tufts
		j.task = WorkerThreadPool.add_task(j.run.bind(self), false, "grass")
		_jobs[c] = j


## From the eye to the nearest edge of a square.
func _far(c: Vector2i, here: Vector2) -> float:
	var lo := Vector2(c) * CELL
	return here.distance_to(here.clamp(lo, lo + Vector2.ONE * CELL))


func _put(j: Job) -> void:
	var n: MultiMeshInstance3D = _pool.pop_back() if not _pool.is_empty() else null
	if n == null:
		n = MultiMeshInstance3D.new()
		n.material_override = Look.material("grass")
		n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(n)
	if j.buffer.is_empty():
		n.multimesh = null
	else:
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.use_colors = true
		mm.mesh = _tuft
		mm.instance_count = j.buffer.size() / 16
		mm.buffer = j.buffer
		n.multimesh = mm
	n.visible = true
	_shown[j.cell] = n


func _put_by(c: Vector2i) -> void:
	var n := _shown[c]
	n.visible = false
	n.multimesh = null
	_shown.erase(c)
	_pool.append(n)


## The MultiMesh buffer of a square: where each tuft stands, how it is turned, and its colour. Runs on a worker thread.
func square(cell: Vector2i, n: int) -> PackedFloat32Array:
	var r := RandomNumberGenerator.new()
	r.seed = hash(cell)
	var out := PackedFloat32Array()
	out.resize(n * 16)
	var near: Array[Vector3] = []
	var mid := (Vector2(cell) + Vector2(0.5, 0.5)) * CELL
	for c in clear:
		if mid.distance_to(Vector2(c.x, c.y)) < CELL + c.z:
			near.append(c)
	var k := 0
	for i in n:
		var x := (cell.x + r.randf()) * CELL
		var z := (cell.y + r.randf()) * CELL
		var turn := r.randf() * TAU
		var size := r.randf_range(0.75, 1.3)
		var luck := r.randf()
		var y := 0.0
		var tint := Color(0.170, 0.205, 0.062)
		if maxf(absf(x), absf(z)) < WildsShape.INNER:
			if hole.has_point(Vector2(x, z)) or luck > plan.grass(x, z):
				continue
		else:
			y = shape.height(x, z)
			var c := shape.color(x, z, y, 1.0)
			# heather for grass where the land says so, and nothing on bare rock
			if c.b > c.g and luck > 0.15:
				continue
			var heath := smoothstep(0.0, 0.05, c.r - c.g)
			if luck > 1.0 - 0.45 * heath:
				continue
			tint = tint.lerp(Color(0.215, 0.125, 0.105), heath)
			size *= lerpf(1.0, 0.75, heath)
		if near.any(func(c: Vector3) -> bool: return Vector2(c.x, c.y).distance_squared_to(Vector2(x, z)) < c.z * c.z):
			continue
		var a := cos(turn) * size
		var b := sin(turn) * size
		for v: float in [a, 0.0, b, x, 0.0, size * (0.8 + 0.5 * luck), 0.0, y, -b, 0.0, a, z, tint.r, tint.g, tint.b, 1.0]:
			out[k] = v
			k += 1
	out.resize(k)
	return out


## One tuft: six blades of three triangles, leaning out from the middle.
static func tuft() -> ArrayMesh:
	var r := RandomNumberGenerator.new()
	r.seed = 9
	var s := SurfaceTool.new()
	s.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in 6:
		var a := TAU * i / 6.0 + r.randf() * 0.8
		var out_ := Vector3(cos(a), 0, sin(a))
		var side := Vector3(-sin(a + 0.5), 0, cos(a + 0.5)) * r.randf_range(0.016, 0.026)
		var root := out_ * r.randf_range(0.02, 0.16)
		var tall := r.randf_range(0.24, 0.46)
		var lean := out_ * tall * r.randf_range(0.18, 0.55)
		var mid := root + Vector3(0, tall * 0.55, 0) + lean * 0.35
		var tip := root + Vector3(0, tall, 0) + lean
		var first := i * 5
		for v: Array in [[root - side, 0.0], [root + side, 0.0], [mid - side * 0.8, 0.55], [mid + side * 0.8, 0.55], [tip, 1.0]]:
			s.set_normal((out_ + Vector3.UP * 0.6).normalized())
			s.set_uv(Vector2(0.5, v[1]))
			s.add_vertex(v[0])
		for k: int in [0, 1, 2, 1, 3, 2, 2, 3, 4]:
			s.add_index(first + k)
	return s.commit()
