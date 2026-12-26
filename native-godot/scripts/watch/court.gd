extends Node3D
## Decorative layer only. Hearthfen owns the ground, standing stones and four lamp lights.

func _ready() -> void:
	get_parent().ready.connect(_dress, CONNECT_ONE_SHOT)


func _dress() -> void:
	position = (get_parent() as Main).world.ring
	var marker := _display(preload("res://art/watch/bram.res"), preload("res://art/watch/enamel.tres"))
	marker.position = Vector3(0, 0.06, -10.8)
	marker.rotation.y = PI
	if Settings.preset_name() == "performance":
		return
	# Keep rainwater below the combat fan at 8 cm.
	var pool := CylinderMesh.new()
	pool.top_radius = 10.95
	pool.bottom_radius = 10.95
	pool.radial_segments = 40
	pool.height = 0.01
	pool.cap_bottom = false
	var stone := ShaderMaterial.new()
	stone.shader = preload("res://shaders/watch/rainstone.gdshader")
	_display(pool, stone).position.y = 0.064


func _display(mesh: Mesh, paint: Material) -> MeshInstance3D:
	var piece := MeshInstance3D.new()
	piece.mesh = mesh
	piece.material_override = paint
	piece.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	piece.visibility_range_end = 48.0
	add_child(piece)
	return piece
