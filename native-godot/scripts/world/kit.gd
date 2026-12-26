class_name Kit
## Greybox pieces in the Painted Dusk palette. Every piece is a stand-in for a Drive model (see README, "Bringing in Drive models").

const BONE := Color("d8cbb0")
const SOOT := Color("2a2430")
const MOSS := Color("5d6138")
const COPPER := Color("a9643c")
const GOLD := Color("b08a3e")
const TIMBER := Color("5a4334")
const THATCH := Color("9a7a48")
const STONE := Color("7d7480")
const AMBER := Color("ffb45e")

static var _mats: Dictionary = {}


static func paint(color: Color, glow := 0.0) -> StandardMaterial3D:
	var key := [color, glow]
	if not _mats.has(key):
		var m := StandardMaterial3D.new()
		m.albedo_color = color
		m.roughness = 0.92
		if color == GOLD or color == COPPER:
			m.metallic = 0.55
			m.roughness = 0.5
		if glow > 0.0:
			m.emission_enabled = true
			m.emission = color
			m.emission_energy_multiplier = glow
		_mats[key] = m
	return _mats[key]


static func box(size: Vector3) -> BoxMesh:
	var m := BoxMesh.new()
	m.size = size
	return m


static func tube(top: float, bottom: float, height: float, sides := 10) -> CylinderMesh:
	var m := CylinderMesh.new()
	m.top_radius = top
	m.bottom_radius = bottom
	m.height = height
	m.radial_segments = sides
	m.rings = 1
	return m


static func ball(radius: float) -> SphereMesh:
	var m := SphereMesh.new()
	m.radius = radius
	m.height = radius * 2.0
	m.radial_segments = 14
	m.rings = 7
	return m


## Several shapes as one mesh, so they cost one draw. Each part: [mesh, transform].
static func merge(parts: Array) -> ArrayMesh:
	var st := SurfaceTool.new()
	for p: Array in parts:
		st.append_from(p[0], 0, p[1])
	return st.commit()


## Several shapes and their colours as one mesh. Each part: [mesh, where, colour as 0xrrggbb]. Drawn with brush().
static func painted(parts: Array) -> ArrayMesh:
	var st := SurfaceTool.new()
	for p: Array in parts:
		var arrays := (p[0] as PrimitiveMesh).get_mesh_arrays()
		var tint := PackedColorArray()
		tint.resize((arrays[Mesh.ARRAY_VERTEX] as PackedVector3Array).size())
		tint.fill(Color.hex((int(p[2]) << 8) | 0xff))
		arrays[Mesh.ARRAY_COLOR] = tint
		var one := ArrayMesh.new()
		one.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
		st.append_from(one, 0, Transform3D(Basis(), p[1]))
	return st.commit()


## Paint that takes its colour from the mesh.
static func brush() -> StandardMaterial3D:
	if not _mats.has("brush"):
		var m := StandardMaterial3D.new()
		m.vertex_color_use_as_albedo = true
		m.vertex_color_is_srgb = true
		m.roughness = 0.92
		_mats["brush"] = m
	return _mats["brush"]


## A cut stone, point up and point down.
static func gem(r: float) -> ArrayMesh:
	return merge([[tube(0.0, r, r * 1.5, 4), Transform3D(Basis(), Vector3(0, r * 0.75, 0))], [tube(r, 0.0, r * 1.5, 4), Transform3D(Basis(), Vector3(0, -r * 0.75, 0))]])


static func put(parent: Node3D, mesh: Mesh, at: Vector3, color: Color, turn := Vector3.ZERO, glow := 0.0) -> MeshInstance3D:
	var n := MeshInstance3D.new()
	n.mesh = mesh
	n.position = at
	n.rotation = turn
	n.material_override = paint(color, glow)
	parent.add_child(n)
	return n


static func block(parent: Node3D, size: Vector3, at: Vector3, turn := 0.0) -> StaticBody3D:
	var body := StaticBody3D.new()
	var shape := CollisionShape3D.new()
	var b := BoxShape3D.new()
	b.size = size
	shape.shape = b
	body.add_child(shape)
	body.position = at
	body.rotation.y = turn
	parent.add_child(body)
	return body


static func house(parent: Node3D, at: Vector3, size: Vector2, turn: float, thatch: bool) -> Node3D:
	var h := Node3D.new()
	h.position = at
	h.rotation.y = turn
	Still.mark(h)
	parent.add_child(h)
	var wall := 2.5
	put(h, box(Vector3(size.x, 0.5, size.y)), Vector3(0, 0.25, 0), STONE)
	put(h, box(Vector3(size.x - 0.2, wall - 0.5, size.y - 0.2)), Vector3(0, 0.5 + (wall - 0.5) / 2, 0), BONE)
	for x: float in [-0.5, 0.0, 0.5]:
		for z: float in [-0.5, 0.5]:
			put(h, box(Vector3(0.22, wall, 0.22)), Vector3(x * (size.x - 0.1), wall / 2, z * (size.y - 0.1)), TIMBER)
	var roof := PrismMesh.new()
	roof.size = Vector3(size.y + 1.2, 2.3, size.x + 0.9)
	put(h, roof, Vector3(0, wall + 1.1, 0), THATCH if thatch else SOOT, Vector3(0, PI / 2, 0))
	put(h, box(Vector3(1.0, 1.9, 0.12)), Vector3(0, 0.95, size.y / 2 + 0.015), TIMBER.darkened(0.25))
	for x: float in [-0.3, 0.3]:
		put(h, box(Vector3(0.75, 0.7, 0.1)), Vector3(x * size.x, 1.5, size.y / 2 - 0.04), AMBER, Vector3.ZERO, 2.6)
	put(h, box(Vector3(0.7, 2.6, 0.7)), Vector3(size.x * 0.32, wall + 1.6, -0.5), STONE)
	block(h, Vector3(size.x, wall + 1.2, size.y), Vector3(0, (wall + 1.2) / 2, 0))
	return h


## A post with a lantern on its arm, and the light it gives. The arm points the way `turn` says.
static func lamp(parent: Node3D, at: Vector3, energy := 2.2, reach := 9.0, turn := 0.0, burns := &"always") -> void:
	var stand := Transform3D(Basis(Vector3.UP, turn), at)
	Look.put(parent, Look.mesh("village", "lamp"), stand, Look.fabric()).visibility_range_end = 160.0
	light(parent, stand * Vector3(0, 2.05, 0.6), energy, reach, burns)


const FALL := 1.6 ## how lamplight thins out with distance, as in the browser game

## Lamplight with nothing to be seen holding it. One that burns &"always", as where no sun ever comes, keeps the strength it is
## given. &"lamps" burn after dark, and &"fires" at all hours and more by night: scripts/world/painted_dusk.gd says how
## strongly, by the browser game's own numbers.
static func light(parent: Node3D, at: Vector3, energy := 2.2, reach := 9.0, burns := &"always") -> OmniLight3D:
	var l := OmniLight3D.new()
	l.position = at
	l.light_color = Color("ff9d4a")
	l.light_energy = energy
	l.omni_range = reach
	l.distance_fade_enabled = true
	l.distance_fade_begin = 40.0
	if burns != &"always":
		l.add_to_group(burns)
		l.light_color = Color("ff8a40") if burns == &"fires" else Color("ffb060")
		l.light_energy = PaintedDusk.burning(burns)
		l.visible = l.light_energy > 0.0
		l.omni_attenuation = FALL
	parent.add_child(l)
	return l
