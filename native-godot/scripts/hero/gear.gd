class_name HeroGear
extends Node3D
## What is in one hand: a plain shape for each weapon family, all made once, one shown. The grip is at the origin and the
## blade points up (+Y), edge toward +Z. Real models replace these when they land.

const STEEL := Color("a9a7b4")
const BY_TIER := [Color("8f8794"), Color("8f8794"), Color("8f8794"), Color("b8774a"), Color("9fa0ab"), Color("b9bcc9"), Color("5b5666"), Color("7f8fa0")]

var _shapes: Dictionary = {}
var _heads: Dictionary = {}


func _init() -> void:
	_add("dagger", func(n: Node3D) -> void:
		_grip(n, 0.16, 0.0)
		_head(n, _blade(0.05, 0.34, 0.016), Vector3(0, 0.26, 0)))
	_add("sword", func(n: Node3D) -> void:
		_grip(n, 0.2, 0.0)
		Kit.put(n, Kit.box(Vector3(0.04, 0.035, 0.2)), Vector3(0, 0.11, 0), Kit.GOLD)
		_head(n, _blade(0.065, 0.78, 0.02), Vector3(0, 0.51, 0)))
	_add("greatsword", func(n: Node3D) -> void:
		_grip(n, 0.36, -0.08)
		Kit.put(n, Kit.box(Vector3(0.05, 0.045, 0.32)), Vector3(0, 0.12, 0), Kit.GOLD)
		_head(n, _blade(0.11, 1.18, 0.026), Vector3(0, 0.72, 0)))
	_add("axe", func(n: Node3D) -> void:
		_haft(n, 0.8, 0.26)
		_head(n, Kit.box(Vector3(0.03, 0.26, 0.2)), Vector3(0, 0.58, 0.13))
		_head(n, Kit.box(Vector3(0.05, 0.1, 0.1)), Vector3(0, 0.58, 0)))
	_add("mace", func(n: Node3D) -> void:
		_haft(n, 0.7, 0.22)
		_head(n, Kit.tube(0.1, 0.12, 0.22, 6), Vector3(0, 0.62, 0))
		_head(n, Kit.tube(0.0, 0.05, 0.1, 5), Vector3(0, 0.78, 0)))
	_add("spear", func(n: Node3D) -> void:
		_haft(n, 1.9, 0.25)
		_head(n, _blade(0.08, 0.32, 0.03), Vector3(0, 1.34, 0)))
	_add("staff", func(n: Node3D) -> void:
		_haft(n, 1.6, 0.2)
		Kit.put(n, Kit.ball(0.085), Vector3(0, 1.08, 0), Kit.AMBER, Vector3.ZERO, 3.0)
		_head(n, Kit.tube(0.03, 0.07, 0.16, 6), Vector3(0, 0.94, 0)))
	_add("pick", func(n: Node3D) -> void:
		_haft(n, 0.85, 0.28)
		_head(n, Kit.box(Vector3(0.05, 0.07, 0.3)), Vector3(0, 0.68, 0.14), Vector3(0.22, 0, 0))
		_head(n, Kit.box(Vector3(0.05, 0.07, 0.3)), Vector3(0, 0.68, -0.14), Vector3(-0.22, 0, 0)))
	_add("bow", func(n: Node3D) -> void:
		for s: float in [-1.0, 1.0]:
			Kit.put(n, Kit.box(Vector3(0.035, 0.36, 0.045)), Vector3(0, s * 0.2, -0.03), Kit.TIMBER, Vector3(-s * 0.18, 0, 0))
			Kit.put(n, Kit.box(Vector3(0.028, 0.34, 0.035)), Vector3(0, s * 0.51, -0.13), Kit.TIMBER, Vector3(-s * 0.42, 0, 0))
			_head(n, Kit.box(Vector3(0.034, 0.05, 0.04)), Vector3(0, s * 0.67, -0.2)))
	_add("shield", func(n: Node3D) -> void:
		Kit.put(n, Kit.tube(0.36, 0.36, 0.05, 12), Vector3.ZERO, Kit.TIMBER, Vector3(PI / 2, 0, 0))
		Kit.put(n, Kit.tube(0.38, 0.38, 0.03, 12), Vector3(0, 0, -0.01), Kit.SOOT, Vector3(PI / 2, 0, 0))
		_head(n, Kit.ball(0.1), Vector3(0, 0, 0.03)))


## Shows the item, or nothing.
func hold(item: Dictionary) -> void:
	var family := str(item.get("family", ""))
	if item.get("slot", "") == "off":
		family = "shield"
	for f: String in _shapes:
		_shapes[f].visible = f == family
	if _heads.has(family):
		var hot: bool = item.get("element", "none") == "fire"
		var paint := Kit.paint(Kit.COPPER, 0.8) if hot else Kit.paint(BY_TIER[clampi(int(item.get("tier", 0)), 0, 7)])
		for h: MeshInstance3D in _heads[family]:
			h.material_override = paint


func _add(family: String, build: Callable) -> void:
	var n := Node3D.new()
	n.name = family
	_shapes[family] = n
	_heads[family] = []
	add_child(n)
	build.call(n)
	n.hide()


func _head(n: Node3D, mesh: Mesh, at: Vector3, turn := Vector3.ZERO) -> void:
	_heads[str(n.name)].append(Kit.put(n, mesh, at, STEEL, turn))


func _grip(n: Node3D, long: float, at: float) -> void:
	Kit.put(n, Kit.tube(0.02, 0.024, long, 6), Vector3(0, at, 0), Kit.TIMBER)
	Kit.put(n, Kit.ball(0.032), Vector3(0, at - long * 0.55, 0), Kit.GOLD)


func _haft(n: Node3D, long: float, at: float) -> void:
	Kit.put(n, Kit.tube(0.02, 0.026, long, 6), Vector3(0, at, 0), Kit.TIMBER)


## A blade that comes to a point.
static func _blade(wide: float, long: float, thick: float) -> Mesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	# flat sides, a shoulder two thirds up, then the point
	var w := wide * 0.5
	var t := thick * 0.5
	var rows := [[-long / 2, 1.0], [long * 0.32, 0.86], [long / 2, 0.0]]
	for i in 2:
		var a: Array = rows[i]
		var b: Array = rows[i + 1]
		var lo := [Vector3(t * a[1], a[0], 0), Vector3(0, a[0], w * a[1]), Vector3(-t * a[1], a[0], 0), Vector3(0, a[0], -w * a[1])]
		var hi := [Vector3(t * b[1], b[0], 0), Vector3(0, b[0], w * b[1]), Vector3(-t * b[1], b[0], 0), Vector3(0, b[0], -w * b[1])]
		for k in 4:
			var j := (k + 1) % 4
			for v: Vector3 in [lo[k], lo[j], hi[j], lo[k], hi[j], hi[k]]:
				st.add_vertex(v)
	st.generate_normals()
	return st.commit()
