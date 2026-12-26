class_name CaveKit
## What the caves are dressed with, each thing drawn in one go however often it stands there.

static var _stone: StandardMaterial3D
static var _silk: StandardMaterial3D
static var _egg: StandardMaterial3D
static var _shapes: Dictionary[String, Mesh] = {}


## A loose boulder, a metre tall on its foot: the one the shrine and the Kingsbridge are built of.
static func boulder() -> Mesh:
	return Models.mesh("places/stone")


## One of the ten shapes of the kit, on its own foot.
static func shape(name: String) -> Mesh:
	if _shapes.is_empty():
		var kit := Models.open("res://art/caves/cave_kit.glb")
		for n in Models.meshes(kit):
			_shapes[n.name] = n.mesh
		kit.free()
	return _shapes[name]


static func stone() -> Material:
	if _stone == null:
		_stone = StandardMaterial3D.new()
		_stone.albedo_texture = load("res://art/places/stone_coat.webp")
		_stone.roughness = 0.92
	return _stone


static func silk() -> Material:
	if _silk == null:
		_silk = StandardMaterial3D.new()
		_silk.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		_silk.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		_silk.cull_mode = BaseMaterial3D.CULL_DISABLED
		_silk.albedo_texture = load("res://art/caves/web.webp")
		_silk.albedo_color = Color(Color("dfe4ea"), 0.5)
	return _silk


static func egg() -> Material:
	if _egg == null:
		_egg = StandardMaterial3D.new()
		_egg.albedo_color = Color("e4e0d4")
		_egg.roughness = 0.8
	return _egg


## One mesh in many places, one draw, seen from as far as `seen`.
static func many(mesh: Mesh, paint: Material, where: Array[Transform3D], seen: float) -> MultiMeshInstance3D:
	var copies := MultiMesh.new()
	copies.transform_format = MultiMesh.TRANSFORM_3D
	copies.mesh = mesh
	copies.instance_count = where.size()
	for i in where.size():
		copies.set_instance_transform(i, where[i])
	var n := MultiMeshInstance3D.new()
	n.multimesh = copies
	n.material_override = paint
	n.visibility_range_end = seen
	return n
