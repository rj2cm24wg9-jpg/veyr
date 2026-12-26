class_name CaveFind
extends Node3D
## A hoard or a rune stone in a cave, as the web game draws its caches and stones (buildFind and updateFinds in Game.ts).
## Which there are, where and what is in them comes from CaveNet; each hero finds each once (scripts/dig/caves.gd).

const REACH := 2.2
const SEEN := 45.0
const GLINTS := 30.0 ## metres from which something still to be found catches the eye
const OPEN := 1.9 ## how far back the lid goes, in radians

var row: Dictionary ## {id, kind "cache" or "stone", at, loot, text}
var placed := false ## the floor under it is known
var found := false
var _lid: Node3D
var _glow: MeshInstance3D
var _light: StandardMaterial3D
var _high := 1.0
var _spark := Color("ffe2a0")


## It looks at `toward`, the middle of its room: a box that opens to the wall would be no find.
static func make(p_row: Dictionary, toward: Vector3) -> CaveFind:
	var out := CaveFind.new()
	out.row = p_row
	out.name = str(p_row.id).to_pascal_case()
	out.position = p_row.at
	var way := toward - out.position
	out.rotation.y = atan2(-way.x, -way.z)
	out.visible = false
	return out


func is_cache() -> bool:
	return row.kind == "cache"


func _ready() -> void:
	_light = StandardMaterial3D.new()
	_light.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	_light.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	if is_cache():
		var chest := Models.open("res://art/caves/chest.glb")
		add_child(chest)
		_lid = chest.find_child("lid")
		_light.albedo_color = Color("ffd98a")
		_glow = _shine(Kit.ball(0.12), Vector3(0, _high, 0))
	else:
		add_child(CaveKit.many(CaveKit.boulder(), CaveKit.stone(), [
			Transform3D(Basis.from_scale(Vector3(1.45, 2.7, 1.3)), Vector3(0, -0.2, 0)),
			Transform3D(Basis(Vector3.UP, 1.3).scaled(Vector3(1.9, 0.5, 2.6)), Vector3(0, -0.12, 0)),
		], SEEN))
		Kit.block(self, Vector3(0.9, 2.6, 0.6), Vector3(0, 1.3, 0))
		_high = 1.35
		_spark = Color("9fdcff")
		_light.albedo_color = Color("8fd8ff")
		var ring := TorusMesh.new()
		ring.inner_radius = 0.165
		ring.outer_radius = 0.235
		ring.rings = 18
		ring.ring_segments = 6
		_glow = _shine(ring, Vector3(0, _high, -0.42))
		_glow.rotation.x = PI / 2
	for n in Models.meshes(self):
		n.visibility_range_end = SEEN
	show_found(found)


func _shine(mesh: Mesh, at: Vector3) -> MeshInstance3D:
	var n := MeshInstance3D.new()
	n.mesh = mesh
	n.position = at
	n.material_override = _light
	n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(n)
	return n


## Stands it on the floor as soon as the rock there is grown. Nobody can dig that floor away (LandField.why).
func settle(land: LandSite) -> void:
	var at: Vector3 = row.at + Vector3(0, 1.0, 0)
	if land.field.chunks.has(DeepRock.chunk_of(Vector3i((at / DeepRock.CELL).floor()))) and land.ready_at(at):
		position.y = land.of_land().floor_at(at)
		placed = true
		visible = true


func words() -> String:
	return "Open the cache" if is_cache() else "Read the rune stone"


## A box somebody emptied stands open, a stone somebody read has gone dark.
func show_found(is_: bool) -> void:
	found = is_
	if _glow:
		_glow.visible = not is_


func _process(dt: float) -> void:
	if _lid:
		_lid.rotation.x += ((OPEN if found else 0.0) - _lid.rotation.x) * minf(1.0, dt * 6.0)
	var eye := get_viewport().get_camera_3d()
	if found or not placed or eye == null or eye.global_position.distance_to(global_position) > GLINTS:
		return
	var t := Time.get_ticks_msec() / 1000.0
	_glow.position.y = _high + sin(t * 2.0 + position.x) * 0.06
	_light.albedo_color.a = 0.55 + sin(t * 3.0 + position.z) * 0.35
	if randf() < dt * 2.5:
		Fx.burst(1, global_position + Vector3(randf_range(-0.3, 0.3), randf_range(0.6, 1.4), randf_range(-0.3, 0.3)), 0.05, _spark, 0.9, 0.14, 0.6, 0.0)
