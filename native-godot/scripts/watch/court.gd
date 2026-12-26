extends Node3D
## Decorative layer only. Hearthfen owns the ground, standing stones and four lamp lights.

var _weather: Array[MeshInstance3D] = []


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
	for piece in _weather:
		piece.visible = enabled
	if not enabled or not _weather.is_empty():
		return
	_effect(preload("res://art/watch/beacons.res"), preload("res://shaders/watch/brazier.gdshader"))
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
