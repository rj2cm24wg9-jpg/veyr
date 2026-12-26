class_name CaveWater
## Still water in the basins of a cave's rooms, and the fall that feeds one (web data/caves.ts lakeLevel, world/zones/caves.ts).

const LOW := 0.16 ## how far it stands under the room's floor
const TINTS := {"root": Vector3(0.08, 0.2, 0.16), "crystal": Vector3(0.08, 0.26, 0.34)}
const FALL_WIDE := 2.2

static var _paints: Dictionary[String, ShaderMaterial] = {}


## The water of a room, or null: it has no basin, or somebody dug through its bed and it ran out.
static func still(r: CaveNet.Room, biome: String, field: LandField) -> MeshInstance3D:
	if r.pool <= 0.0:
		return null
	for k in 5:
		var at := r.at + (Vector3.ZERO if k == 4 else Vector3(cos(k * TAU / 4), 0, sin(k * TAU / 4)) * r.r * 0.4)
		if field.floor_at(at + Vector3(0, 0.8, 0)) < r.at.y - r.pool - 0.7:
			return null
	var n := MeshInstance3D.new()
	var m := PlaneMesh.new()
	m.size = Vector2.ONE * r.r * 1.9
	n.mesh = m
	n.position = r.at - Vector3(0, LOW, 0)
	n.material_override = _paint(biome, false)
	return _light_on(n)


## Where the fall comes down, about: the wall that is farthest from the way in.
static func foot(r: CaveNet.Room, from: Vector3) -> Vector3:
	var way := Vector3(r.at.x - from.x, 0, r.at.z - from.z).normalized()
	return r.at + way * (r.wide(atan2(way.z, way.x)) - 0.35)


## Down the wall that is farthest from the way in. `from` is the cave's first room.
static func fall(r: CaveNet.Room, from: Vector3, biome: String, field: LandField) -> MeshInstance3D:
	var way := Vector3(r.at.x - from.x, 0, r.at.z - from.z).normalized()
	var far := 1.0
	while far < r.r * 1.4 and not field.solid_at(r.at + way * far + Vector3(0, 1.6, 0)):
		far += 0.2
	var high := r.cap - 0.6
	var n := MeshInstance3D.new()
	var m := QuadMesh.new()
	m.size = Vector2(FALL_WIDE, high)
	n.mesh = m
	n.position = r.at + way * (far - 0.35) + Vector3(0, high / 2.0 - LOW, 0)
	n.rotation.y = atan2(-way.x, -way.z)
	n.material_override = _paint(biome, true)
	return _light_on(n)


static func _light_on(n: MeshInstance3D) -> MeshInstance3D:
	n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	n.visibility_range_end = CaveDress.SEEN
	return n


static func _paint(biome: String, falls: bool) -> ShaderMaterial:
	var key := biome + str(falls)
	if not _paints.has(key):
		var p := ShaderMaterial.new()
		p.shader = load("res://shaders/cave_water.gdshader")
		p.set_shader_parameter("tint", TINTS[biome] + (Vector3(0.45, 0.5, 0.5) if falls else Vector3.ZERO))
		p.set_shader_parameter("own", 0.35 if falls else 0.25)
		p.set_shader_parameter("falls", falls)
		_paints[key] = p
	return _paints[key]
