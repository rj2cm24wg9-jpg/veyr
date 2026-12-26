extends RefCounted
## All eight footpaths share one surface. Stop the paving below the main road
## and tuck the moss fringe into the grass. No colliders or per-frame updates.

var _surface := SurfaceTool.new()
var _vertices := 0


func _init() -> void:
	_surface.begin(Mesh.PRIMITIVE_TRIANGLES)


func add_path(door: Transform3D, verge: Vector3, road_normal: Vector3) -> void:
	var start := door.origin
	var handle := minf(start.distance_to(verge) * 0.36, 3.0)
	var a := start + door.basis.z * handle
	var b := verge + road_normal * handle
	var sections := ceili(start.distance_to(verge) / 0.52)
	var previous := start
	var distance := 0.0
	# Profile across the lane, in metres. Raised lips frame a lower wet centre.
	var profile := [Vector2(-1.06, -0.004), Vector2(-0.78, 0.032), Vector2(-0.64, 0.032),
			Vector2(-0.59, 0.021), Vector2(0.59, 0.021), Vector2(0.64, 0.032),
			Vector2(0.78, 0.032), Vector2(1.06, -0.004)]
	for i in sections + 1:
		var t := float(i) / sections
		var centre := start.bezier_interpolate(a, b, verge, t)
		var across := start.bezier_derivative(a, b, verge, t).normalized().cross(Vector3.UP)
		distance += previous.distance_to(centre)
		previous = centre
		var worn := 1.0 + 0.052 * sin(distance * 2.3 + start.x) * sin(t * PI)
		for j in profile.size():
			var p: Vector2 = profile[j]
			_surface.set_uv(Vector2(p.x, distance + start.z))
			_surface.set_normal(Vector3.UP)
			_surface.add_vertex(centre + across * p.x * worn + Vector3.UP * p.y)
			if i > 0 and j > 0:
				var last := _vertices - profile.size()
				for index: int in [last - 1, _vertices - 1, last, last, _vertices - 1, _vertices]:
					_surface.add_index(index)
			_vertices += 1


func finish() -> MeshInstance3D:
	var material := ShaderMaterial.new()
	material.shader = preload("res://art/dusk/wet_stone.gdshader")
	material.set_shader_parameter("stone", preload("res://art/dusk/moss_lane.webp"))
	var paths := MeshInstance3D.new()
	paths.mesh = _surface.commit()
	paths.material_override = material
	paths.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	paths.visibility_range_end = 70.0
	return paths
