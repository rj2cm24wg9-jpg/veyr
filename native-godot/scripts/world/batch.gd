class_name Batch
## Joins what never moves into one mesh for each material, so a village of many small pieces is a handful of draws.
## Nodes with the meta "loose", and everything under them, are left as they are.


static func join(root: Node3D) -> void:
	var tools: Dictionary = {}
	var spent: Array[MeshInstance3D] = []
	_gather(root, Transform3D.IDENTITY, tools, spent)
	for m: Material in tools:
		var n := MeshInstance3D.new()
		n.name = "Joined"
		n.mesh = (tools[m] as SurfaceTool).commit()
		n.material_override = m
		root.add_child(n)
	for n in spent:
		n.free()


static func _gather(at: Node, where: Transform3D, tools: Dictionary, spent: Array[MeshInstance3D]) -> void:
	for n: Node in at.get_children():
		if not n is Node3D or n.has_meta(&"loose") or n is DigSite:
			continue
		var here: Transform3D = where * n.transform
		if n is MeshInstance3D and n.get_child_count() == 0 and n.material_override:
			var m: Material = n.material_override
			if not tools.has(m):
				tools[m] = SurfaceTool.new()
			for s: int in n.mesh.get_surface_count():
				tools[m].append_from(n.mesh, s, here)
			spent.append(n)
		else:
			_gather(n, here, tools, spent)
