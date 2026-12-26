class_name FoeMark
extends Node3D
## Where a blow will fall, painted on the ground while the foe winds up: a faint shape as far as the blow reaches, filled
## from the middle as the moment comes. Shapes and paints are shared by every foe.

enum { CIRCLE, FAN, LANE }

static var _shapes: Dictionary = {}
static var _paints: Dictionary = {}

var _edge := MeshInstance3D.new()
var _fill := MeshInstance3D.new()


func _init() -> void:
	top_level = true
	visible = false
	for m: MeshInstance3D in [_edge, _fill]:
		m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(m)
	_fill.position.y = 0.02


## Builds what an attack needs while loading, so nothing is made in the fight.
static func prepare(attack: Dictionary) -> void:
	_shape(attack)
	paint(_color(attack), 0.13)
	paint(_color(attack), 0.32)


## Takes the shape of an attack. Once for each blow; follow() then moves and fills it.
func begin(attack: Dictionary) -> void:
	_edge.mesh = _shape(attack)
	_fill.mesh = _edge.mesh
	_edge.material_override = paint(_color(attack), 0.13)
	_fill.material_override = paint(_color(attack), 0.32)
	_fill.scale = Vector3(0.01, 1.0, 0.01)
	visible = true


## `k` 0 to 1: how near the blow is.
func follow(at: Vector3, yaw: float, k: float, lane := false) -> void:
	global_position = at + Vector3(0, 0.07, 0)
	rotation.y = yaw
	_fill.scale = Vector3(1.0 if lane else maxf(k, 0.01), 1.0, maxf(k, 0.01))


static func paint(color: Color, strength: float) -> StandardMaterial3D:
	var id := color.to_rgba32() * 100 + int(strength * 100.0)
	if not _paints.has(id):
		var m := StandardMaterial3D.new()
		m.albedo_color = Color(color, strength)
		m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		m.cull_mode = BaseMaterial3D.CULL_DISABLED
		_paints[id] = m
	return _paints[id]


static func _color(attack: Dictionary) -> Color:
	return Color.hex(int(attack.color) * 256 + 255) if attack.has("color") else Color("d9663a")


static func _shape(attack: Dictionary) -> ArrayMesh:
	var kind := int(attack.get("shape", FAN))
	var size := float(attack.size)
	var side := float(attack.get("half", 0.6)) if kind == FAN else float(attack.get("width", 0.7))
	var id := Vector3(kind, size, 0.0 if kind == CIRCLE else side)
	if _shapes.has(id):
		return _shapes[id]
	var v := PackedVector3Array()
	if kind == LANE:
		var a := Vector3(-side, 0, 0)
		var b := Vector3(side, 0, 0)
		var far := Vector3(0, 0, size)
		v.append_array([a, b, a + far, b, b + far, a + far])
	else:
		var half := PI if kind == CIRCLE else side
		var n := 28 if kind == CIRCLE else 14
		for i in n:
			var a := lerpf(-half, half, i / float(n))
			var b := lerpf(-half, half, (i + 1) / float(n))
			v.append_array([Vector3.ZERO, Vector3(sin(a), 0, cos(a)) * size, Vector3(sin(b), 0, cos(b)) * size])
	var arrays: Array = []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = v
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	_shapes[id] = m
	return m
