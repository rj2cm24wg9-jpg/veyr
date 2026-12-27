extends RefCounted
## Open shutters and a planted oak box. Offsets follow Kit.house's pane
## centre so the same pieces work on all eight cottage orientations.

const IRON := Color("29222d")
const OAK := Color("523025")
const SAGE := Color("637239")
const MOSS := Color("354c31")
const GOLD := Color("eaa031")
const BONE := Color("ffe4b3")

var _low := Settings.preset_name() == "performance"
var _parts: Dictionary = {}
var _panels: Dictionary
var _box: Dictionary


func _init() -> void:
	_shutters()
	_panels = _finish()
	_planter()
	_box = _finish()


func place(house: Node3D, pane: Vector3) -> void:
	# The smallest frontage leaves only 30 cm before the corner post.
	var width := minf(0.35, absf(pane.x) * 2.0 / 3.0 - 0.57)
	for side: float in [-1.0, 1.0]:
		var centre := pane + Vector3(side * (0.385 + width / 2), 0, -0.03)
		for tint: Color in _panels:
			var panel := Kit.put(house, _panels[tint], centre, tint)
			panel.scale.x = width / 0.35
	# Stay clear of the taller cask on the other side of the entrance.
	if pane.x * house.position.x > 0:
		for tint: Color in _box:
			Kit.put(house, _box[tint], pane, tint)


func _surface(tint: Color) -> SurfaceTool:
	if not _parts.has(tint):
		var surface := SurfaceTool.new()
		surface.begin(Mesh.PRIMITIVE_TRIANGLES)
		_parts[tint] = surface
	return _parts[tint]


func _finish() -> Dictionary:
	var meshes := {}
	for tint: Color in _parts:
		meshes[tint] = Still.finish(_parts[tint])
	_parts.clear()
	return meshes


func _board(tint: Color, centre: Vector3, size: Vector3) -> void:
	Still.add(_surface(tint), Kit.box(size), Transform3D(Basis.IDENTITY, centre), tint)


func _shutters() -> void:
	# Recessed seams, raised battens and a pair of forged strap hinges.
	if _low:
		_board(OAK, Vector3.ZERO, Vector3(0.35, 0.7, 0.064))
	else:
		for i in 3:
			_board([OAK, Color("794831"), Color("603626")][i], Vector3((i - 1) * 0.117, 0, 0), Vector3(0.113, 0.7, 0.064))
	for y: float in [-0.226, 0.226]:
		if not _low:
			_board(Color("895037"), Vector3(0, y, 0.042), Vector3(0.35, 0.08, 0.024))
		_board(IRON, Vector3(0, y, 0.039 if _low else 0.061), Vector3(0.315, 0.035, 0.016))


func _planter() -> void:
	_board(OAK, Vector3(0, -0.456, 0.084), Vector3(0.87, 0.168, 0.296))
	_board(Color("35232a"), Vector3(0, -0.367, 0.1), Vector3(0.81, 0.014, 0.2))
	_board(Color("976143"), Vector3(0, -0.383, 0.232), Vector3(0.9, 0.044, 0.04))
	for side: float in [-1.0, 1.0]:
		_board(IRON, Vector3(0.333 * side, -0.461, 0.239), Vector3(0.035, 0.157, 0.018))
		if not _low:
			_board(OAK, Vector3(0.333 * side, -0.567, 0.03), Vector3(0.059, 0.065, 0.21))
	for i in 5:
		var root := Vector3((i - 2) * 0.163, -0.362, 0.14)
		for j in (3 if _low else 5):
			var angle := i * 2.4 + j * 2.1
			var reach := Vector3(0.125 * sin(angle), 0.13 + 0.055 * cos(angle * 3), 0.08 + 0.048 * cos(angle))
			_leaf(MOSS if j % 2 else SAGE, root, reach, 0.044)
		if i % 2 == 0:
			var bloom := root + Vector3(0, 0.17 + 0.05 * sin(i), 0.09)
			_leaf(MOSS, root, bloom - root, 0.012)
			_board(Color("a45726"), bloom + Vector3.BACK * 0.006, Vector3(0.028, 0.028, 0.018))
			for j in 5:
				var a := TAU * j / 5 + i
				_leaf(GOLD if i != 2 else BONE, bloom, Vector3(cos(a), sin(a), 0.25) * 0.057, 0.023)


# Fold each tapered leaf along its midrib. Reverse faces keep the foliage
# visible at oblique angles without a transparent or two-sided material.
func _leaf(tint: Color, base: Vector3, reach: Vector3, width: float) -> void:
	var s := _surface(tint)
	var mid := base + reach * 0.49
	var across := Vector3(-reach.y, reach.x, 0).normalized() * width
	for side: float in [-1.0, 1.0]:
		var edge := mid + across * side - Vector3.BACK * (width * 0.35)
		var normal := reach.cross(edge - base).normalized()
		s.set_normal(normal)
		for point: Vector3 in [base, edge, base + reach]:
			s.add_vertex(point)
		s.set_normal(-normal)
		for point: Vector3 in [base, base + reach, edge]:
			s.add_vertex(point)
