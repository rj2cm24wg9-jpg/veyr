class_name NpcBody
## A readable shape for one person, from the shipping game's look: coat, skin, hair, apron, hat, what they carry. The
## upper body is one mesh in one material, so a person costs three draws.

static var _cloth: StandardMaterial3D
static var _legs: Dictionary = {}


## The whole person, feet at 0, facing +Z, with "LegL" and "LegR" to swing.
static func make(look: Dictionary, hold: String) -> Node3D:
	if _cloth == null:
		_cloth = StandardMaterial3D.new()
		_cloth.vertex_color_use_as_albedo = true
		_cloth.roughness = 0.92
	var parts: Array = []
	var coat := _rgb(look.get("coat", 0x6a5a48))
	var skin := _rgb(look.get("skin", 0xd8b8a0))
	var hair := _rgb(look.get("hair", 0x4a3020))
	var wide := float(look.get("frame", 1.0))
	var long: bool = look.get("coatLong", false)
	parts.append([Kit.tube(0.2 * wide, (0.4 if long else 0.29) * wide, 1.05 if long else 0.72, 9), Vector3(0, 0.88 if long else 1.06, 0), coat])
	parts.append([Kit.tube(0.09 * wide, 0.22 * wide, 0.16, 9), Vector3(0, 1.45, 0), _rgb(look.get("shirt", 0xcdbba6))])
	for s: float in [-1.0, 1.0]:
		parts.append([Kit.box(Vector3(0.11, 0.62, 0.13)), Vector3(s * 0.29 * wide, 1.08, 0), coat.darkened(0.12)])
		parts.append([Kit.ball(0.06), Vector3(s * 0.29 * wide, 0.74, 0), skin])
	parts.append([Kit.ball(0.17), Vector3(0, 1.66, 0), skin])
	for s: float in [-0.06, 0.06]:
		parts.append([Kit.box(Vector3(0.035, 0.03, 0.02)), Vector3(s, 1.69, 0.163), Kit.SOOT])
	match str(look.get("hairStyle", "short")):
		"hood": parts.append([Kit.tube(0.05, 0.23, 0.34, 9), Vector3(0, 1.84, -0.05), hair])
		"bald": pass
		var style:
			parts.append([Kit.ball(0.165), Vector3(0, 1.73, -0.05), hair])
			if style == "long":
				parts.append([Kit.box(Vector3(0.3, 0.36, 0.09)), Vector3(0, 1.52, -0.15), hair])
			elif style == "tied":
				parts.append([Kit.ball(0.08), Vector3(0, 1.7, -0.2), hair])
	if look.get("beard", false):
		parts.append([Kit.tube(0.11, 0.02, 0.2, 7), Vector3(0, 1.52, 0.12), hair])
	if look.has("apron"):
		parts.append([Kit.box(Vector3(0.34 * wide, 0.7, 0.05)), Vector3(0, 0.82, 0.29 * wide), _rgb(look.apron)])
	if look.has("belt"):
		parts.append([Kit.tube(0.28 * wide, 0.29 * wide, 0.08, 9), Vector3(0, 0.82, 0), _rgb(look.belt).lightened(0.2)])
	if look.has("cape"):
		parts.append([Kit.box(Vector3(0.5 * wide, 1.0, 0.05)), Vector3(0, 0.95, -0.27 * wide), _rgb(look.cape)])
	if look.get("hat", "") == "straw":
		parts.append([Kit.tube(0.34, 0.36, 0.04, 12), Vector3(0, 1.8, 0), Kit.THATCH])
		parts.append([Kit.tube(0.11, 0.16, 0.14, 10), Vector3(0, 1.87, 0), Kit.THATCH])
	if look.get("armour", {}).has("head"):
		parts.append([Kit.tube(0.04, 0.2, 0.18, 9), Vector3(0, 1.84, 0), Kit.STONE])
	if hold == "spear":
		parts.append([Kit.tube(0.025, 0.025, 2.2, 6), Vector3(0.38 * wide, 1.1, 0.04), Kit.TIMBER])
		parts.append([Kit.tube(0.0, 0.06, 0.26, 6), Vector3(0.38 * wide, 2.3, 0.04), Kit.STONE])
	elif hold == "hammer":
		parts.append([Kit.tube(0.025, 0.025, 0.4, 6), Vector3(0.31 * wide, 0.72, 0.14), Kit.TIMBER])
		parts.append([Kit.box(Vector3(0.1, 0.11, 0.24)), Vector3(0.31 * wide, 0.54, 0.14), Kit.STONE])

	var root := Node3D.new()
	var upper := MeshInstance3D.new()
	upper.mesh = _merge(parts)
	upper.material_override = _cloth
	root.add_child(upper)
	var leg := _leg(_rgb(look.get("trousers", 0x3a3026)), _rgb(look.get("boots", 0x2a2018)))
	for s: float in [-1.0, 1.0]:
		var hip := Node3D.new()
		hip.name = "LegL" if s < 0 else "LegR"
		hip.position = Vector3(s * 0.12, 0.72, 0)
		var m := MeshInstance3D.new()
		m.mesh = leg
		m.material_override = _cloth
		hip.add_child(m)
		root.add_child(hip)
	var tall := float(look.get("height", 1.75)) / 1.75
	root.scale = Vector3.ONE * tall
	return root


static func _leg(trousers: Color, boots: Color) -> ArrayMesh:
	var key := [trousers, boots]
	if not _legs.has(key):
		_legs[key] = _merge([[Kit.box(Vector3(0.15, 0.56, 0.17)), Vector3(0, -0.28, 0), trousers], [Kit.box(Vector3(0.17, 0.18, 0.27)), Vector3(0, -0.63, 0.04), boots]])
	return _legs[key]


## Primitives, each [mesh, place, colour], as one mesh with the colours in its corners.
static func _merge(parts: Array) -> ArrayMesh:
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var c := PackedColorArray()
	var idx := PackedInt32Array()
	for p: Array in parts:
		var a: Array = (p[0] as PrimitiveMesh).get_mesh_arrays()
		var base := v.size()
		for q: Vector3 in a[Mesh.ARRAY_VERTEX]:
			v.append(q + p[1])
			c.append(p[2])
		n.append_array(a[Mesh.ARRAY_NORMAL])
		for i: int in a[Mesh.ARRAY_INDEX]:
			idx.append(base + i)
	var out: Array = []
	out.resize(Mesh.ARRAY_MAX)
	out[Mesh.ARRAY_VERTEX] = v
	out[Mesh.ARRAY_NORMAL] = n
	out[Mesh.ARRAY_COLOR] = c
	out[Mesh.ARRAY_INDEX] = idx
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, out)
	return mesh


static func _rgb(c: Variant) -> Color:
	return Color.hex((int(c) << 8) | 0xff)
