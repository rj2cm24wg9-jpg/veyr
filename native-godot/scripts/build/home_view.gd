class_name HomeView
extends Node3D
## The homestead as it stands: the web game's own shapes (data/homestead_shapes.json), a draw a kind, and what is solid of
## them. Also the piece that is about to be placed.

const CAN := Color("70ed9a")
const CANNOT := Color("ff5c54")
const TAKE := Color("ffba54")
## A fence or a wall is not jumped over, whatever its height: the web game has no jump at all.
const TALL := 2.6

## (x, z) in Godot's positions -> how high the ground is.
var ground := Callable()

var _sets: Dictionary[String, MultiMeshInstance3D] = {}
var _solid := Node3D.new()
var _ghost := MeshInstance3D.new()
var _cell := MeshInstance3D.new()
var _paint := StandardMaterial3D.new()
var _line := StandardMaterial3D.new()
var _tops: Dictionary = {} ## a cell's floor -> its top

static var _meshes: Dictionary[String, ArrayMesh] = {}


func _init() -> void:
	name = "Home"
	add_child(_solid)
	_paint.vertex_color_use_as_albedo = true
	_paint.vertex_color_is_srgb = true
	_paint.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	_paint.emission_enabled = true
	_paint.emission_energy_multiplier = 0.32
	_line.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	_ghost.material_override = _paint
	_ghost.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_cell.material_override = _line
	_cell.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var rim: Array = []
	for s: float in [-1.0, 1.0]:
		rim.append([Kit.box(Vector3(2.04, 0.02, 0.04)), Transform3D(Basis(), Vector3(0, 0, s))])
		rim.append([Kit.box(Vector3(0.04, 0.02, 2.04)), Transform3D(Basis(), Vector3(s, 0, 0))])
	_cell.mesh = Kit.merge(rim)
	add_child(_ghost)
	add_child(_cell)
	preview({}, false)


static func mesh_of(kind: String) -> ArrayMesh:
	if not _meshes.has(kind):
		var d: Dictionary = GameData.table("homestead_shapes")[kind]
		var n: int = d.at.size() / 3
		var at := PackedVector3Array()
		var facing := PackedVector3Array()
		var tint := PackedColorArray()
		at.resize(n)
		facing.resize(n)
		var paint: Array[Color] = []
		for run: Array in d.paint:
			for i in int(run[1]):
				paint.append(Color(run[0]))
		tint.resize(n)
		for i in n:
			# three.js draws a triangle's other side
			var k := i + (0 if i % 3 == 0 else (1 if i % 3 == 1 else -1))
			at[i] = Vector3(d.at[k * 3], d.at[k * 3 + 1], d.at[k * 3 + 2])
			facing[i] = Vector3(d.facing[k * 3], d.facing[k * 3 + 1], d.facing[k * 3 + 2])
			tint[i] = paint[k]
		var arrays := []
		arrays.resize(Mesh.ARRAY_MAX)
		arrays[Mesh.ARRAY_VERTEX] = at
		arrays[Mesh.ARRAY_NORMAL] = facing
		arrays[Mesh.ARRAY_COLOR] = tint
		var m := ArrayMesh.new()
		m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
		_meshes[kind] = m
	return _meshes[kind]


static func numbers() -> Dictionary:
	return GameData.table("homestead").homestead


## A wooden floor on uneven ground: as high as the highest corner, its legs down to the lowest (homestead.ts woodDeckFit).
static func deck(samples: Array) -> Dictionary:
	var by: float = numbers().MAX_GROUND_VARIATION
	var up: float = numbers().WOOD_DECK_TOP
	var high := minf(samples.max(), samples[0] + by)
	var low := maxf(samples.min(), high - by)
	var stretch := 1.0 + (high - low) / (up - float(numbers().WOOD_DECK_BOTTOM))
	return {"top": high + up, "stretch": stretch, "at": high + up - up * stretch}


## The ground under a piece's middle and four corners.
func samples(p: Dictionary) -> Array:
	if Home.pieces()[p.kind].footprint == "roof":
		return []
	var out := []
	for c: Vector2 in [Vector2.ZERO, Vector2(-1, -1), Vector2(1, -1), Vector2(-1, 1), Vector2(1, 1)]:
		var w := local(p, c.x, c.y)
		out.append(snappedf(ground.call(-w.x, -w.y), 0.01))
	return out


## A place on a piece, in the web game's positions.
static func local(p: Dictionary, x: float, z: float) -> Vector2:
	var yaw := int(p.turn) * PI / 2
	return Vector2(p.x + x * cos(yaw) + z * sin(yaw), p.z - x * sin(yaw) + z * cos(yaw))


func where(p: Dictionary) -> Transform3D:
	var at := GameData.from_web(p.x, p.z)
	at.y = ground.call(at.x, at.z)
	var stretch := 1.0
	if p.kind == "floor":
		var fit := deck(samples(p))
		at.y = fit.at
		stretch = fit.stretch
	elif Home.pieces()[p.kind].footprint == "prop" and p.kind != "stairs":
		at.y = _tops.get(Vector2i(p.i, p.j), at.y)
	return Transform3D(Basis(Vector3.UP, int(p.turn) * PI / 2 + PI).scaled_local(Vector3(1, stretch, 1)), at)


func refresh(pieces: Array) -> void:
	_tops.clear()
	for p: Dictionary in pieces:
		if Home.pieces()[p.kind].footprint == "floor":
			var at := GameData.from_web(p.x, p.z)
			_tops[Vector2i(p.i, p.j)] = deck(samples(p)).top if p.kind == "floor" else ground.call(at.x, at.z) + float(numbers().WOOD_DECK_TOP)
	for c in _solid.get_children():
		_solid.remove_child(c)
		c.queue_free()
	var by := {}
	for p: Dictionary in pieces:
		if not by.has(p.kind):
			by[p.kind] = []
		var at := where(p)
		by[p.kind].append(at)
		_make_solid(p, at)
	for kind: String in _sets:
		if not by.has(kind):
			_sets[kind].multimesh.visible_instance_count = 0
	for kind: String in by:
		var set_: MultiMeshInstance3D = _sets.get(kind)
		if set_ == null:
			set_ = MultiMeshInstance3D.new()
			set_.multimesh = MultiMesh.new()
			set_.multimesh.transform_format = MultiMesh.TRANSFORM_3D
			set_.multimesh.mesh = mesh_of(kind)
			set_.material_override = Kit.brush()
			_sets[kind] = set_
			add_child(set_)
		var rows: Array = by[kind]
		if set_.multimesh.instance_count < rows.size():
			set_.multimesh.instance_count = rows.size() + 8
		set_.multimesh.visible_instance_count = rows.size()
		for i in rows.size():
			set_.multimesh.set_instance_transform(i, rows[i])


func count() -> int:
	var n := 0
	for kind in _sets:
		n += _sets[kind].multimesh.visible_instance_count
	return n


func bodies() -> Array[RID]:
	var out: Array[RID] = []
	for c: StaticBody3D in _solid.get_children():
		out.append(c.get_rid())
	return out


## The boxes a piece is made of to whoever walks into it: [middle, size]...
static func boxes(kind: String) -> Array:
	var def: Dictionary = Home.pieces()[kind]
	var high: float = numbers().PLOT.height
	var out := []
	if def.footprint == "floor":
		var top: float = numbers().WOOD_DECK_TOP
		out.append([Vector3(0, top - 0.13, 0), Vector3(2, 0.26, 2)])
	elif kind == "roof":
		out.append([Vector3(0, high, 0), Vector3(2, 0.2, 2)])
	elif kind == "stairs":
		for i in range(1, 9):
			var y := i * (high + 0.1) / 8
			var end := 1.0 if i == 8 else -1.0 + i * 0.2
			var start := -1.0 + (i - 1) * 0.2
			out.append([Vector3(0, y / 2, (start + end) / 2), Vector3(1.76, y, end - start)])
	for c: Array in def.get("collision", []):
		var tall := high - 0.15 if def.wall else (TALL if def.footprint == "edge" else mesh_of(kind).get_aabb().end.y)
		out.append([Vector3(c[0], tall / 2, c[1]), Vector3(c[2], tall, c[3])])
	return out


func _make_solid(p: Dictionary, at: Transform3D) -> void:
	var rows := boxes(p.kind)
	if rows.is_empty():
		return
	var body := StaticBody3D.new()
	body.transform = Transform3D(at.basis.orthonormalized(), at.origin)
	if p.kind == "floor":
		body.position.y = deck(samples(p)).top - float(numbers().WOOD_DECK_TOP)
	for r: Array in rows:
		var box := BoxShape3D.new()
		box.size = r[1]
		var shape := CollisionShape3D.new()
		shape.shape = box
		shape.position = r[0]
		body.add_child(shape)
	body.set_meta("piece", Home.rules().piece_key(p))
	_solid.add_child(body)


## The piece in hand, green where it may go and red where not; one to be salvaged is amber. {} takes it away.
func preview(p: Dictionary, may: bool, taking := false) -> void:
	_ghost.visible = not p.is_empty()
	_cell.visible = _ghost.visible
	if p.is_empty():
		return
	var at := where(p)
	_ghost.mesh = mesh_of(p.kind)
	_ghost.transform = at.translated(Vector3.UP * 0.022)
	if taking:
		_ghost.transform.basis = _ghost.transform.basis.scaled_local(Vector3.ONE * 1.02)
	var flat := GameData.from_web(p.x, p.z)
	flat.y = (deck(samples(p)).top if p.kind == "floor" else at.origin.y) + 0.03
	_cell.position = flat
	var tint := (TAKE if taking else CAN) if may else CANNOT
	_paint.albedo_color = Color(tint, 0.66)
	_paint.emission = tint
	_line.albedo_color = tint
