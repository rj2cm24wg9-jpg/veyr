class_name Look
## What the world is drawn with: the shapes and scans in art/ (made by tools/look/) and the few materials they share.
## One material for each kind of thing, so that whatever stands together can be one draw. Loaded once, before play.

static var _meshes: Dictionary = {} ## file -> name -> Mesh
static var _materials: Dictionary = {}


## A shape out of art/world/<file>.glb.
static func mesh(file: String, name_: String) -> Mesh:
	return shapes(file)[name_]


## All the shapes of a file by name.
static func shapes(file: String) -> Dictionary:
	if not _meshes.has(file):
		var out := {}
		var scene := (load("res://art/world/%s.glb" % file) as PackedScene).instantiate()
		for n in scene.find_children("*", "MeshInstance3D", true, false):
			out[String(n.name)] = (n as MeshInstance3D).mesh
		scene.free()
		_meshes[file] = out
	return _meshes[file]


## Trees, bushes, stumps and boulders.
static func grown() -> ShaderMaterial:
	return material("grown", {"wood_color": "wood_color.webp", "wood_relief": "wood_relief.jpg", "leaves": "leaves.webp", "fern": "fern.webp"})


## Whatever was built.
static func fabric() -> ShaderMaterial:
	return material("fabric", {"fabric_color": "fabric_color.webp", "fabric_relief": "fabric_relief.jpg"})


## The village's painted boards and papers.
static func signs() -> ShaderMaterial:
	return material("signs", {"signs": "signs.png"})


const GROUND := {"ground_color": "ground_color.webp", "ground_relief": "ground_relief.jpg"}


## The land round Hearthfen: the village's floor and the hills.
static func land() -> ShaderMaterial:
	var made := _materials.has("land")
	var m := material("land", GROUND)
	if not made:
		m.set_shader_parameter("over_ground", Over.ground())
		m.set_shader_parameter("over_way", Over.way())
		var plan := FloorPlan.image().duplicate() as Image
		plan.generate_mipmaps()
		m.set_shader_parameter("plan", ImageTexture.create_from_image(plan))
	return m


## Ground that can be dug: painted by DigField.paint.
static func dug() -> ShaderMaterial:
	return material("dug", GROUND)


static func material(shader: String, pictures := {}) -> ShaderMaterial:
	if not _materials.has(shader):
		var m := ShaderMaterial.new()
		m.shader = load("res://shaders/look/%s.gdshader" % shader)
		for k: String in pictures:
			m.set_shader_parameter(k, load("res://art/look/" + pictures[k]))
		_materials[shader] = m
	return _materials[shader]


## A shape at a place, in the material of its kind.
static func put(parent: Node3D, mesh_: Mesh, at: Transform3D, look: Material) -> MeshInstance3D:
	var n := MeshInstance3D.new()
	n.mesh = mesh_
	n.transform = at
	n.material_override = look
	parent.add_child(n)
	return n


## Many of one shape, as one draw.
static func many(mesh_: Mesh, at: Array[Transform3D], look: Material, tint := Color.WHITE) -> MultiMeshInstance3D:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_custom_data = look == grown() # its own colour: see grown.gdshader
	mm.use_colors = PaintedDusk.older # there a colour nobody gave is black, not white (older.gdshaderinc)
	mm.mesh = mesh_
	mm.instance_count = at.size()
	for i in at.size():
		mm.set_instance_transform(i, at[i])
		if mm.use_custom_data:
			mm.set_instance_custom_data(i, tint)
		if mm.use_colors:
			mm.set_instance_color(i, Color.WHITE)
	return shown(mm, look)


static func shown(mm: MultiMesh, look: Material) -> MultiMeshInstance3D:
	var n := MultiMeshInstance3D.new()
	n.multimesh = mm
	n.material_override = look
	return n
