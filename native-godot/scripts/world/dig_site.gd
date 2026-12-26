class_name DigSite
extends Node3D
## The field in the world: a mesh and a collider a chunk. Digging marks the chunks it touches, and one is redrawn each
## physics frame, so a swing at a corner where eight meet is not one long frame.

signal dug(result: Dictionary, where: Vector3)
## Our own swing took something away: what a friend's world needs to do the same.
signal swung(where: Vector3, radius: float, pick_tier: int)

const CHUNK := 16

var field := DigField.new()
var last_remesh_ms := 0.0 ## one chunk: the most a physics frame pays for digging
var _dirty: Array[Vector3i] = []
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
	_dirty.clear()
	var n := (field.size + Vector3i.ONE * (CHUNK - 1)) / CHUNK
	for y in n.y:
		for z in n.z:
			for x in n.x:
				_rebuild(Vector3i(x, y, z))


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
		dug.emit(r, where)
	return r


func _physics_process(_dt: float) -> void:
	if _dirty.is_empty():
		return
	var t := Time.get_ticks_usec()
	_rebuild(_dirty.pop_front())
	last_remesh_ms = (Time.get_ticks_usec() - t) / 1000.0


func load_data(d: Dictionary) -> bool:
	var ok := field.from_data(d)
	rebuild_all()
	return ok


func _rebuild(c: Vector3i) -> void:
	var m := DigMesher.build(field, c * CHUNK, CHUNK)
	if not _chunks.has(c):
		if m.indices.is_empty():
			return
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
		_chunks[c] = body
	var body: StaticBody3D = _chunks[c]
	var view: MeshInstance3D = body.get_node("View")
	var shape: CollisionShape3D = body.get_node("Shape")
	if m.indices.is_empty():
		view.mesh = null
		shape.shape = null
		return
	var arrays: Array = []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = m.vertices
	arrays[Mesh.ARRAY_NORMAL] = m.normals
	arrays[Mesh.ARRAY_COLOR] = m.colors
	arrays[Mesh.ARRAY_INDEX] = m.indices
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	view.mesh = mesh
	var solid := ConcavePolygonShape3D.new()
	solid.backface_collision = true
	solid.set_faces(mesh.get_faces())
	shape.shape = solid
