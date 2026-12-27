extends Node3D
## Decorative layer only. Hearthfen owns the ground, standing stones and four lamp lights.

var _weather: Array[MeshInstance3D] = []
var _standing: MultiMeshInstance3D
var _original: StandardMaterial3D
var _carved: ShaderMaterial


func _ready() -> void:
	get_parent().ready.connect(_dress, CONNECT_ONE_SHOT)


func _dress() -> void:
	position = (get_parent() as Main).world.ring
	var oath := ShaderMaterial.new()
	oath.shader = preload("res://shaders/watch/oath.gdshader")
	var marker := _display(preload("res://art/watch/bram.res"), oath)
	marker.position = Vector3(0, 0.06, -10.8)
	marker.rotation.y = PI
	Settings.changed.connect(_picture)
	_picture("preset")


func _picture(id: String) -> void:
	if id != "preset":
		return
	var enabled := Settings.preset_name() != "performance"
	if is_instance_valid(_standing):
		_standing.material_override = _carved if enabled else _original
	for piece in _weather:
		piece.visible = enabled
	if not enabled or not _weather.is_empty():
		return
	_effect(preload("res://art/watch/beacons.res"), preload("res://shaders/watch/brazier.gdshader"))
	# One fitted surface for the twelve tilted stones in Hearthfen._ring.
	_effect(preload("res://art/watch/runes.res"), preload("res://shaders/watch/runes.gdshader")).name = "RuneMarkers"
	var mist := CylinderMesh.new()
	mist.top_radius = 16.0
	mist.bottom_radius = 16.0
	mist.height = 3.4
	mist.cap_top = false
	mist.cap_bottom = false
	_effect(mist, preload("res://shaders/watch/haze.gdshader")).position.y = 1.65
	# Keep rainwater below the combat fan at 8 cm.
	var pool := CylinderMesh.new()
	pool.top_radius = 10.95
	pool.bottom_radius = 10.95
	pool.radial_segments = 40
	pool.height = 0.01
	pool.cap_bottom = false
	_effect(pool, preload("res://shaders/watch/rainstone.gdshader")).position.y = 0.064
	_grove()
	_carve_stones()
	_vigil()
	_masonry()


func _effect(mesh: Mesh, shader: Shader) -> MeshInstance3D:
	var paint := ShaderMaterial.new()
	paint.shader = shader
	var piece := _display(mesh, paint)
	_weather.append(piece)
	return piece


func _display(mesh: Mesh, paint: Material) -> MeshInstance3D:
	var piece := MeshInstance3D.new()
	piece.mesh = mesh
	piece.material_override = paint
	piece.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	piece.visibility_range_end = 48.0
	add_child(piece)
	return piece


func _grove() -> void:
	# Follow the same world coordinates as the Warden, independent of encounter state.
	var bram: Dictionary = GameData.bosses.bram
	var centre := GameData.from_web(bram.x, bram.z)
	var world := (get_parent() as Main).world
	centre.y = world.wilds.shape.height(centre.x, centre.z)
	var veil := CylinderMesh.new()
	veil.top_radius = float(bram.r) + 2.5
	veil.bottom_radius = veil.top_radius
	veil.height = 8.0
	veil.radial_segments = 48
	veil.rings = 0
	veil.cap_top = false
	veil.cap_bottom = false
	var grove := _effect(veil, preload("res://shaders/watch/grove.gdshader"))
	grove.name = "Grove"
	grove.global_position = centre
	_paving(world.wilds.shape, float(bram.r))
	# Rake the bark and antlers from behind, clear of the player's approach.
	var rim := SpotLight3D.new()
	rim.light_color = Color("ffb15e")
	rim.light_energy = 7.5
	rim.spot_range = 15.0
	rim.spot_angle = 39.0
	rim.shadow_enabled = false
	rim.distance_fade_enabled = true
	rim.distance_fade_begin = 24.0
	rim.distance_fade_length = 10.0
	grove.add_child(rim)
	rim.position = Vector3(-5.6, 3.6, -5.8)
	rim.look_at(centre + Vector3.UP * 1.5)


func _paving(shape: WildsShape, radius: float) -> void:
	# The old shrine sits off centre on a slope. Match TerrainMesher's one-metre
	# cells and diagonal so the inlay stays below the 6 cm combat marks.
	var shrine := GameData.from_web(QuestPlaces.SHRINE.x, QuestPlaces.SHRINE.y)
	var origin := shrine.floor()
	var reach := ceili(radius) + 2
	var width := 2 * reach + 1
	var points := PackedVector3Array()
	var indices := PackedInt32Array()
	for z in range(-reach, reach + 1):
		for x in range(-reach, reach + 1):
			var y := shape.height(origin.x + x, origin.z + z)
			points.append(Vector3(x, y + 0.018, z))
			if x == reach or z == reach:
				continue
			var d := Vector2(origin.x + x + 0.5 - shrine.x, origin.z + z + 0.5 - shrine.z).length()
			if d > radius + 1.2 or (d < radius * 0.67 and d > radius * 0.46):
				continue
			var i := points.size() - 1
			indices.append_array([i, i + 1, i + width + 1, i, i + width + 1, i + width])
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = points
	arrays[Mesh.ARRAY_INDEX] = indices
	var paving := ArrayMesh.new()
	paving.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	var stones := _effect(paving, preload("res://shaders/watch/inlay.gdshader"))
	stones.name = "OathStones"
	stones.global_position = origin
	stones.visibility_range_end = 30.0
	var paint := stones.material_override as ShaderMaterial
	paint.set_shader_parameter("centre", Vector2(shrine.x - origin.x, shrine.z - origin.z))
	paint.set_shader_parameter("radius", radius)


func _carve_stones() -> void:
	# Only the shrine's own batch. Neither the shared rock nor its other uses change.
	var places := (get_parent() as Main).story.places
	var shrine := places.ground(QuestPlaces.SHRINE)
	for node in places.get_children():
		if not node is MultiMeshInstance3D or not node.position.is_equal_approx(shrine):
			continue
		var base := node.material_override as StandardMaterial3D
		if not base or not base.albedo_texture or base.albedo_texture.resource_path != "res://art/places/stone_coat.webp":
			continue
		_standing = node
		_original = base
		_carved = ShaderMaterial.new()
		_carved.shader = preload("res://shaders/watch/standing.gdshader")
		_carved.set_shader_parameter("coat", base.albedo_texture)
		_carved.set_shader_parameter("shrine", shrine)
		_standing.material_override = _carved
		return


func _vigil() -> void:
	# Leave the central shrine light and its sightline clear. Both feet extend
	# below the altar level so they can sit on the sloping approach.
	var places := (get_parent() as Main).story.places
	var pair := _effect(preload("res://art/watch/vigil.res"), preload("res://shaders/watch/vigil.gdshader"))
	pair.name = "Vigil"
	pair.rotation.y = 0.5
	pair.global_position = places.ground(QuestPlaces.SHRINE) + pair.basis.z * 0.24
	pair.visibility_range_end = 34.0
	# Both crossbars are tied into the rear shoes of the vigil stands.
	var banners := _effect(preload("res://art/watch/standards.res"), preload("res://shaders/watch/standards.gdshader"))
	banners.name = "OathBanners"
	banners.transform = pair.transform
	banners.extra_cull_margin = 0.24
	banners.visibility_range_end = pair.visibility_range_end


func _masonry() -> void:
	# Bake the nine fittings into one decorative surface. Terrain heights differ
	# around the old shrine, so each piece follows its own local slope.
	var places := (get_parent() as Main).story.places
	var shrine := places.ground(QuestPlaces.SHRINE)
	var batch := SurfaceTool.new()
	batch.begin(Mesh.PRIMITIVE_TRIANGLES)
	_set_course(batch, preload("res://art/watch/treads.res"), places, shrine, shrine, 0.5)
	for i in 8:
		var angle := TAU * i / 8.0
		var foot := places.ground(QuestPlaces.SHRINE + Vector2.from_angle(angle) * 9.5)
		_set_course(batch, preload("res://art/watch/socle.res"), places, shrine, foot, -angle)
	var fittings := _effect(batch.commit(), preload("res://shaders/watch/masonry.gdshader"))
	fittings.name = "ShrineMasonry"
	fittings.global_position = shrine
	fittings.visibility_range_end = 30.0


func _set_course(batch: SurfaceTool, mesh: Mesh, places: QuestPlaces, shrine: Vector3, foot: Vector3, angle: float) -> void:
	var land := places.shape
	var dx := land.height(foot.x + 0.5, foot.z) - land.height(foot.x - 0.5, foot.z)
	var dz := land.height(foot.x, foot.z + 0.5) - land.height(foot.x, foot.z - 0.5)
	var slope := Basis(Vector3(1, dx, 0), Vector3.UP, Vector3(0, dz, 1))
	batch.append_from(mesh, 0, Transform3D(slope * Basis(Vector3.UP, angle), foot - shrine))
