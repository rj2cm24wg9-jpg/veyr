extends SceneTree
## Hearthfen's roofs from straight above, for the rain (shaders/look/weathered.gdshaderinc): how high the highest thing stands
## over each dot, 0 to 16 m, on 72 m of the village. Made again whenever art/world/village.glb changes:
##   godot --headless --path native-godot -s res://tools/look/roofs.gd

const WIDE := 72.0
const DOTS := 576
const TOP := 16.0


func _init() -> void:
	var high := PackedFloat32Array()
	high.resize(DOTS * DOTS)
	var scene := (load("res://art/world/village.glb") as PackedScene).instantiate()
	for n: MeshInstance3D in scene.find_children("*", "MeshInstance3D", true, false):
		if n.name == "signs":
			continue
		for s in n.mesh.get_surface_count():
			_draw(n.mesh.surface_get_arrays(s), high)
	scene.free()
	var bytes := PackedByteArray()
	for h in high:
		bytes.append(clampi(roundi(h / TOP * 255.0), 0, 255))
	Image.create_from_data(DOTS, DOTS, false, Image.FORMAT_L8, bytes).save_png("res://art/look/roofs.png")
	quit()


func _draw(a: Array, high: PackedFloat32Array) -> void:
	var at: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
	var order: PackedInt32Array = a[Mesh.ARRAY_INDEX]
	for i in range(0, order.size(), 3):
		var p: Array[Vector3] = []
		for k in 3:
			var v := at[order[i + k]]
			p.append(Vector3((v.x / WIDE + 0.5) * DOTS - 0.5, v.y, (v.z / WIDE + 0.5) * DOTS - 0.5))
		if maxf(p[0].y, maxf(p[1].y, p[2].y)) < 0.3:
			continue
		var area := (p[1].x - p[0].x) * (p[2].z - p[0].z) - (p[2].x - p[0].x) * (p[1].z - p[0].z)
		if absf(area) < 0.0001:
			continue
		for z in range(maxi(0, ceili(minf(p[0].z, minf(p[1].z, p[2].z)))), mini(DOTS - 1, floori(maxf(p[0].z, maxf(p[1].z, p[2].z)))) + 1):
			for x in range(maxi(0, ceili(minf(p[0].x, minf(p[1].x, p[2].x)))), mini(DOTS - 1, floori(maxf(p[0].x, maxf(p[1].x, p[2].x)))) + 1):
				var u := ((x - p[0].x) * (p[2].z - p[0].z) - (p[2].x - p[0].x) * (z - p[0].z)) / area
				var v := ((p[1].x - p[0].x) * (z - p[0].z) - (x - p[0].x) * (p[1].z - p[0].z)) / area
				if u >= 0.0 and v >= 0.0 and u + v <= 1.0:
					high[z * DOTS + x] = maxf(high[z * DOTS + x], p[0].y + u * (p[1].y - p[0].y) + v * (p[2].y - p[0].y))
