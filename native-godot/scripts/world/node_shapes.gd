class_name NodeShapes
## What can be gathered, in greybox: one mesh for each kind, with a surface for each colour, so a whole land of a kind
## is one MultiMesh. Real models replace these by putting another mesh under the same name.

## what the wind bends
const GRASS: Array[String] = ["fibre", "wheat", "marigold", "widowsveil", "rotcap"]

static var _made: Dictionary = {}


static func mesh(kind: String) -> ArrayMesh:
	if not _made.has(kind):
		_made[kind] = _make(kind)
	return _made[kind]


static func _make(kind: String) -> ArrayMesh:
	var p: Array = []
	match kind:
		"tree", "oak":
			var leaf := Color("6d6a35") if kind == "oak" else Color("586139")
			p.append([Kit.tube(0.13, 0.24, 3.4, 7), Vector3(0, 1.7, 0), Color("4e3b38"), Vector3.ZERO])
			p.append([Kit.tube(0.05, 0.09, 1.3, 5), Vector3(0.45, 2.7, 0), Color("4e3b38"), Vector3(0, 0, -0.9)])
			for b: Array in [[0.0, 4.1, 0.0, 1.25], [0.8, 3.5, 0.3, 0.85], [-0.75, 3.6, -0.2, 0.9], [0.1, 3.4, -0.85, 0.8], [-0.1, 5.0, 0.2, 0.75]]:
				p.append([_lump(b[3]), Vector3(b[0], b[1], b[2]), leaf, Vector3(b[0], b[1], 0)])
		"stump":
			p.append([Kit.tube(0.24, 0.3, 0.42, 8), Vector3(0, 0.21, 0), Color("4e3b38"), Vector3.ZERO])
			p.append([Kit.tube(0.2, 0.2, 0.02, 8), Vector3(0, 0.43, 0), Color("c9a468"), Vector3.ZERO])
		"log":
			p.append([Kit.tube(0.24, 0.3, 3.0, 8), Vector3(0, 0.27, 0), Color("5a4334"), Vector3(PI / 2, 0.4, 0)])
			for i in 3:
				p.append([Kit.tube(0.05, 0.06, 1.2, 5), Vector3(0.5 + 0.2 * i, 0.07, 0.3 * i - 0.2), Color("6a5440"), Vector3(PI / 2, 0.8 * i, 0)])
		"fibre", "wheat":
			var c := Color("a59a4e") if kind == "fibre" else Color("cba54c")
			for i in 14:
				var a := i * 2.4
				var r := 0.09 * sqrt(i) * 1.5
				p.append([Kit.tube(0.0, 0.045, 1.0 + 0.12 * (i % 4), 3), Vector3(cos(a) * r, 0.5, sin(a) * r), c, Vector3(sin(a) * 0.22, 0, -cos(a) * 0.22)])
			p.append([Kit.tube(0.16, 0.13, 0.1, 6), Vector3(0, 0.5, 0), Kit.COPPER, Vector3.ZERO])
		"marigold", "widowsveil":
			var c := Color("e88a2a") if kind == "marigold" else Color("d8e0d4")
			for i in 5:
				var a := i * 2.5
				var at := Vector3(cos(a), 0, sin(a)) * (0.12 + 0.07 * i)
				p.append([Kit.tube(0.015, 0.03, 0.5, 3), at + Vector3(0, 0.25, 0), Kit.MOSS, Vector3.ZERO])
				p.append([Kit.tube(0.13, 0.03, 0.09, 6), at + Vector3(0, 0.52, 0), c, Vector3(0.2, a, 0)])
		"rotcap":
			for i in 4:
				var a := i * 2.2
				var at := Vector3(cos(a), 0, sin(a)) * (0.1 + 0.08 * i)
				p.append([Kit.tube(0.05, 0.07, 0.28, 5), at + Vector3(0, 0.14, 0), Kit.BONE, Vector3.ZERO])
				p.append([Kit.tube(0.02, 0.19, 0.14, 7), at + Vector3(0, 0.32, 0), Color("7a6a5a"), Vector3.ZERO])
		_:
			var rock: Color = {"flint": Color("3a3836"), "stone": Color("9a948a"), "copper": Color("7a6450"), "coal": Color("45403f"), "iron": Color("55575e"), "blackiron": Color("2c2b32")}.get(kind, Kit.STONE)
			var vein: Color = {"flint": Color("cfc6b2"), "stone": Color("b5ad9f"), "copper": Kit.COPPER, "coal": Color("17161a"), "iron": Color("a07a62"), "blackiron": Color("5b5a78")}.get(kind, Kit.BONE)
			var size: float = {"flint": 0.3, "stone": 0.75, "iron": 0.95, "blackiron": 0.9}.get(kind, 0.5)
			for i in 4:
				var a := i * 1.9 + 0.4
				var s := size * (1.0 - 0.16 * i)
				p.append([_rock(s), Vector3(cos(a), 0, sin(a)) * size * (0.0 if i == 0 else 0.95) + Vector3(0, s * 0.5, 0), rock, Vector3(a, a * 2.0, 0.3)])
				p.append([_rock(s * 0.42), Vector3(cos(a + 0.7), 0, sin(a + 0.7)) * size * (0.55 if i == 0 else 1.15) + Vector3(0, s * 0.85, 0), vein, Vector3(0, a, a)])
	var tools: Dictionary = {}
	for e: Array in p:
		if not tools.has(e[2]):
			tools[e[2]] = SurfaceTool.new()
		tools[e[2]].append_from(e[0], 0, Transform3D(Basis.from_euler(e[3]), e[1]))
	var out := ArrayMesh.new()
	for c: Color in tools:
		tools[c].commit(out)
		out.surface_set_material(out.get_surface_count() - 1, Sway.paint(c, 0.16) if kind in GRASS else (Sway.paint(c) if kind in ["tree", "oak"] else Kit.paint(c)))
	return out


static func _lump(radius: float) -> SphereMesh:
	var m := Kit.ball(radius)
	m.radial_segments = 8
	m.rings = 4
	return m


## A few flat faces: broken stone rather than a pebble.
static func _rock(radius: float) -> SphereMesh:
	var m := Kit.ball(radius)
	m.radial_segments = 5
	m.rings = 2
	return m
