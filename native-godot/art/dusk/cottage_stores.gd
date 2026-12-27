extends RefCounted
## One reusable set of split firewood, coopered oak and a braced crate.
## Still.join bakes the painted pieces into the existing village cells.

const BARK := Color("32212a")
const MOSS := Color("353e26")
const IRON := Color("211e2c")
const OAK := Color("603528")
const CUT := Color("bc905c")

var _parts: Dictionary = {}
var _logs: Dictionary
var _barrel: Dictionary
var _crate: Dictionary
var _low := Settings.preset_name() == "performance"


func _init() -> void:
	_woodpile()
	_logs = _finish()
	_cask()
	_barrel = _finish()
	_box()
	_crate = _finish()


func place(parent: Node3D, door: Transform3D, side: float, with_crate: bool) -> void:
	_put(parent, _logs, door.translated_local(Vector3(side * 1.68, 0, 0.08)))
	var cask := door.translated_local(Vector3(-side * 1.28, 0, 0.51))
	_put(parent, _barrel, cask)
	if with_crate:
		var box := door.translated_local(Vector3(-side * 2.12, 0, 0.43))
		_put(parent, _crate, box.rotated_local(Vector3.UP, 0.12 * side))


func _put(parent: Node3D, pieces: Dictionary, at: Transform3D) -> void:
	for tint: Color in pieces:
		Kit.put(parent, pieces[tint], at.origin, tint, at.basis.get_euler())


func _finish() -> Dictionary:
	var meshes := {}
	for tint: Color in _parts:
		meshes[tint] = Still.finish(_parts[tint])
	_parts.clear()
	return meshes


func _surface(tint: Color) -> SurfaceTool:
	if not _parts.has(tint):
		var s := SurfaceTool.new()
		s.begin(Mesh.PRIMITIVE_TRIANGLES)
		_parts[tint] = s
	return _parts[tint]


func _face(tint: Color, a: Vector3, b: Vector3, c: Vector3, d := Vector3.INF) -> void:
	var surface := _surface(tint)
	surface.set_normal((c - a).cross(b - a).normalized())
	for p: Vector3 in [a, b, c]:
		surface.add_vertex(p)
	if d != Vector3.INF:
		for p: Vector3 in [a, c, d]:
			surface.add_vertex(p)


func _board(tint: Color, size: Vector3, at: Vector3, tilt := 0.0) -> void:
	var surface := _surface(tint)
	# Keep boards and split faces non-indexed until the whole tint is complete.
	var shape := Kit.box(size).get_mesh_arrays()
	var basis := Basis(Vector3.BACK, tilt)
	for i: int in shape[Mesh.ARRAY_INDEX]:
		surface.set_normal(basis * shape[Mesh.ARRAY_NORMAL][i])
		surface.add_vertex(at + basis * shape[Mesh.ARRAY_VERTEX][i])


func _woodpile() -> void:
	# The two mossy sleepers keep the split faces clear of damp earth.
	for z: float in [0.16, 0.65]:
		_board(MOSS, Vector3(1.52, 0.12, 0.15), Vector3(0, 0.06, z))
	for row in (3 if _low else 4):
		for i in 4 - row:
			var x := (i - (3 - row) * 0.5) * 0.366
			var end := Vector3(x, 0.12 + row * 0.17, 0.79 + 0.065 * sin(i * 4.1 + row))
			var back := Vector3(x, end.y, 0)
			var wood := CUT if (row + i) % 2 == 0 else Color("986543")
			var sides := 4 if _low else 7
			for j in sides:
				var a := Vector3(cos(PI * j / sides), sin(PI * j / sides), 0) * 0.181
				var b := Vector3(cos(PI * (j + 1) / sides), sin(PI * (j + 1) / sides), 0) * 0.181
				var rind := BARK if (i + j) % 3 else Color("503227")
				if row == 0 and j == 1:
					rind = MOSS
				_face(rind, back + a, end + a, end + b, back + b)
				_face(rind, end + a, end + a * 0.85, end + b * 0.85, end + b)
				_face(wood, end, end + b * 0.85, end + a * 0.85)
			_face(BARK, back + Vector3.LEFT * 0.181, end + Vector3.LEFT * 0.181,
					end + Vector3.RIGHT * 0.181, back + Vector3.RIGHT * 0.181)
			if not _low or (row + i) % 2 == 0:
				_face(BARK, end + Vector3(-0.012, 0, 0.001), end + Vector3(0.036, 0.11, 0.001),
						end + Vector3(0.011, 0, 0.001))


func _cask() -> void:
	var sides := 10 if _low else 16
	# Each pair of rings describes the actual stave profile, including the
	# proud iron hoops and a recessed lid. The bottom stays dark and mossy.
	var profile := [Vector2(0.29, 0), Vector2(0.31, 0.09), Vector2(0.33, 0.10),
			Vector2(0.34, 0.17), Vector2(0.32, 0.18), Vector2(0.36, 0.46),
			Vector2(0.32, 0.74), Vector2(0.34, 0.75), Vector2(0.33, 0.82),
			Vector2(0.31, 0.83), Vector2(0.29, 0.92), Vector2(0.255, 0.92),
			Vector2(0.255, 0.89), Vector2(0, 0.89)]
	for i in sides:
		var a := Vector3.RIGHT.rotated(Vector3.DOWN, TAU * i / sides)
		var b := Vector3.RIGHT.rotated(Vector3.DOWN, TAU * (i + 1) / sides)
		var stave := OAK if i % 2 else Color("49262a")
		for j in profile.size() - 1:
			var p: Vector2 = profile[j]
			var q: Vector2 = profile[j + 1]
			var tint := stave
			if j == 0:
				tint = MOSS
			elif j in [1, 2, 3, 6, 7, 8, 11]:
				tint = IRON
			elif j == 12:
				_face(OAK, a * p.x + Vector3.UP * p.y, b * p.x + Vector3.UP * p.y, Vector3.UP * q.y)
				continue
			_face(tint, a * p.x + Vector3.UP * p.y, b * p.x + Vector3.UP * p.y,
					b * q.x + Vector3.UP * q.y, a * q.x + Vector3.UP * q.y)
	if not _low:
		for x: float in [-0.12, 0.0, 0.12]:
			_board(BARK, Vector3(0.012, 0.006, 0.43), Vector3(x, 0.89, 0))


func _box() -> void:
	for i in 4:
		var tint := OAK if i % 2 else Color("814932")
		_board(tint, Vector3(0.174, 0.59, 0.60), Vector3((i - 1.5) * 0.18, 0.32, 0))
	for y: float in [0.047, 0.585]:
		_board(MOSS if y < 0.1 else BARK, Vector3(0.77, 0.094, 0.69), Vector3(0, y, 0))
	for x: float in [-0.328, 0.328]:
		_board(BARK, Vector3(0.086, 0.46, 0.68), Vector3(x, 0.325, 0))
	# End rails lock the slatted sides to the corner uprights.
	for x: float in [-0.37, 0.37]:
		_board(OAK, Vector3(0.04, 0.46, 0.11), Vector3(x, 0.32, 0.255))
		if not _low:
			_board(IRON, Vector3(0.045, 0.075, 0.63), Vector3(x, 0.51, 0))
	_board(Color("89502f"), Vector3(0.69, 0.095, 0.052), Vector3(0, 0.325, 0.333), 0.61)
	if not _low:
		for x: float in [-0.27, 0.27]:
			_board(IRON, Vector3.ONE * 0.036, Vector3(x, 0.325 + x * 0.70, 0.354), PI / 4)
