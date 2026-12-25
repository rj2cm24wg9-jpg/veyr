class_name Still
extends RefCounted
## Joins pieces that never move, so a village of small boxes costs a few draw calls instead of one each. The look is the
## same: a piece's colour goes into its corners. Shining and metal pieces keep their own material and are joined with
## their own kind.

const CELL := 32.0

static var _plain: StandardMaterial3D


## Joins the pieces that are children of `root`, and those of any child marked with `mark()`, by square of the ground.
## Everything else is left alone: a person, a foe, anything with a script, and whatever is larger than a square.
static func join(root: Node3D) -> void:
	var sets := {} # [square, material] -> SurfaceTool
	var gone: Array[MeshInstance3D] = []
	for c in root.get_children():
		if c is MeshInstance3D:
			_take(c, c.transform, sets, gone)
		elif c is Node3D and c.has_meta("still"):
			for d in c.get_children():
				if d is MeshInstance3D:
					_take(d, (c as Node3D).transform * (d as MeshInstance3D).transform, sets, gone)
	for key: Array in sets:
		var n := MeshInstance3D.new()
		n.mesh = finish(sets[key])
		n.material_override = key[1]
		n.position = _corner(key[0])
		if (key[1] as StandardMaterial3D).emission_enabled:
			n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		root.add_child(n)
	for n in gone:
		n.get_parent().remove_child(n)
		n.free()


## Its pieces will never move on their own.
static func mark(n: Node3D) -> void:
	n.set_meta("still", true)


static func plain() -> StandardMaterial3D:
	if _plain == null:
		_plain = StandardMaterial3D.new()
		_plain.vertex_color_use_as_albedo = true
		_plain.vertex_color_is_srgb = true
		_plain.roughness = 0.92
	return _plain


static func square(at: Vector3) -> Vector2i:
	return Vector2i(floori(at.x / CELL), floori(at.z / CELL))


static func _corner(k: Vector2i) -> Vector3:
	return Vector3(k.x, 0, k.y) * CELL


static func _take(n: MeshInstance3D, at: Transform3D, sets: Dictionary, gone: Array[MeshInstance3D]) -> void:
	var m := n.material_override as StandardMaterial3D
	var size := n.mesh.get_aabb().size * at.basis.get_scale()
	if n.get_script() or n.get_child_count() or m == null or maxf(size.x, size.z) > CELL:
		return
	var own := m.emission_enabled or m.metallic > 0.0
	var k := square(at.origin)
	var key := [k, m if own else plain()]
	if not sets.has(key):
		var fresh := SurfaceTool.new()
		fresh.begin(Mesh.PRIMITIVE_TRIANGLES)
		sets[key] = fresh
	add(sets[key], n.mesh, Transform3D(at.basis, at.origin - _corner(k)), m.albedo_color)
	gone.append(n)


static func finish(s: SurfaceTool) -> ArrayMesh:
	s.index()
	return s.commit()


## Adds one simple shape in one colour.
static func add(to: SurfaceTool, mesh: Mesh, at: Transform3D, color: Color) -> void:
	var a := mesh.surface_get_arrays(0)
	var points: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
	var ways: PackedVector3Array = a[Mesh.ARRAY_NORMAL]
	var order: PackedInt32Array = a[Mesh.ARRAY_INDEX]
	var turn := at.basis.inverse().transposed()
	for i in order:
		to.set_color(color)
		to.set_normal((turn * ways[i]).normalized())
		to.add_vertex(at * points[i])
