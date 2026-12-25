extends Node
## Every 3D model in the game is on the list in data/models.json, may be used, names its maker, and asks no more of the
## console than its kind may. For every lane: put the row in with the model.

const TYPES: Array[String] = ["glb", "gltf", "blend", "fbx", "obj", "dae"]
## These are models only when a mesh is kept inside them.
const HOLDERS: Array[String] = ["tscn", "scn", "tres", "res", "mesh"]

var _checks := 0
var _failed := 0


func ok(good: bool, what: String, got: Variant = "") -> void:
	_checks += 1
	if not good:
		_failed += 1
		print("  FAIL ", what, "  ", got)


func _ready() -> void:
	var rows: Array = GameData.rows("models")
	var listed := {}
	for r: Dictionary in rows:
		ok(not listed.has(r.get("file")), "listed once", r.get("file"))
		listed[r.get("file")] = true
		var bad := Models.faults(r)
		ok(bad.is_empty(), str(r.get("file")), "; ".join(bad))
	var there := _models("res://")
	ok(there.size() > 0, "the models are found")
	for f in there:
		ok(listed.has(f), "has a row in data/models.json", f)
	_the_list_catches(rows[0])
	_credits(rows)
	_gather_spots()
	print("RESULT %s %d checks, %d failed" % ["FAIL" if _failed else "PASS", _checks, _failed])
	get_tree().quit(1 if _failed else 0)


func _models(folder: String) -> Array[String]:
	var all: Array[String] = []
	for d in DirAccess.get_directories_at(folder):
		if not d.begins_with(".") and not (folder == "res://" and d in ["tests", "tools", "builds"]):
			all.append_array(_models(folder.path_join(d)))
	for f in DirAccess.get_files_at(folder):
		var type := f.get_extension().to_lower()
		if type in TYPES or (type in HOLDERS and _holds_a_mesh(folder.path_join(f))):
			all.append(folder.path_join(f))
	return all


## A mesh made elsewhere and saved in the file itself. Boxes and the like, made of numbers, are not models.
func _holds_a_mesh(file: String) -> bool:
	var scene := Models.open(file)
	if scene == null:
		return false
	var found := false
	for n in Models.meshes(scene):
		found = found or (n.mesh is ArrayMesh and n.mesh.resource_path.get_slice("::", 0) in [file, ""])
	for n in scene.find_children("*", "MultiMeshInstance3D", true, false):
		found = found or (n.multimesh and n.multimesh.mesh is ArrayMesh and n.multimesh.mesh.resource_path.get_slice("::", 0) in [file, ""])
	scene.free()
	return found


## A mesh of one box, saved as a file of its own.
func _box(size: float, up: float) -> String:
	var b := BoxMesh.new()
	b.size = Vector3.ONE * size
	var made := SurfaceTool.new()
	made.append_from(b, 0, Transform3D(Basis(), Vector3(0, up, 0)))
	var file := "user://box_%d_%d.res" % [int(size), int(up)]
	ResourceSaver.save(made.commit(), file)
	return file


## A good row with one thing wrong must be refused.
func _the_list_catches(good: Dictionary) -> void:
	for wrong: Array in [
		["maker", " ", "no maker"], ["licence", "", "no licence"], ["licence", "QAL-1.0", "may not use"],
		["licence", "CC0-1.0", "Meshy"], ["kind", "thing", "unknown kind"], ["triangles", 3001, "may have 3000"],
		["triangles", 1399, "the file has"], ["file", "res://art/none.glb", "no such file"],
	]:
		var r := good.duplicate()
		r[wrong[0]] = wrong[1]
		ok(wrong[2] in "; ".join(Models.faults(r)), "refuses %s = %s" % [wrong[0], wrong[1]], Models.faults(r))
	for shape: Array in [
		[1.0, 7.5, "prop", "7.00 m from the ground"], [1.0, 7.5, "set", "not a set"], [5000.0, 2500.0, "prop", "unit is wrong"], [1.0, 0.5, "prop", ""],
	]:
		var r := good.duplicate()
		r.file = _box(shape[0], shape[1])
		r.kind = shape[2]
		r.triangles = 12
		var bad := "; ".join(Models.faults(r))
		ok((shape[3] in bad) if shape[3] else bad.is_empty(), "a box %s" % [shape], bad)
		ok(_holds_a_mesh(r.file), "a mesh saved as .res is a model")
	ok(not _holds_a_mesh("res://scenes/main.tscn"), "a scene with no mesh of its own is not")
	for whose: Array in [["name", "Meshy_AI_Log", "Meshy"], ["maker", "Quaternius", "quarantined"]]:
		var r := good.duplicate()
		r.licence = "CC0-1.0"
		r.source = "Drive"
		r[whose[0]] = whose[1]
		ok(whose[2] in "; ".join(Models.faults(r)), "refuses CC0 for " + whose[1], Models.faults(r))
	var short := good.duplicate()
	short.erase("source")
	ok("no source" in Models.faults(short), "refuses a row with no source")


	var many := good.duplicate()
	many.kind = "prop"
	many.parts = [
		{"name": "Log", "maker": "One", "licence": "CC0-1.0", "source": "a"},
		{"name": "Log", "maker": "Two", "licence": "QAL-1.0", "source": "b"},
	]
	ok("may not use" in "; ".join(Models.faults(many)), "refuses one bad part", Models.faults(many))
	many.parts[1].licence = "CC0-1.0"
	ok(Models.faults(many).is_empty(), "takes good parts", Models.faults(many))
	many.parts[1].erase("maker")
	ok("no maker" in "; ".join(Models.faults(many)), "refuses a part with no maker", Models.faults(many))


func _credits(rows: Array) -> void:
	var words := "\n".join(Models.credits().map(func(l: Array) -> String: return l[1]))
	for r: Dictionary in rows:
		for p: Dictionary in r.get("parts", [r]):
			ok(p.name in words and p.maker in words, "is in the credits", p.name)
	ok("Model created with Meshy – CC BY 4.0 License" in words, "Meshy is credited in its own words")
	ok("creativecommons.org/licenses/by/4.0" in words and "Changed" in words, "CC BY is spelled out", words)


func _gather_spots() -> void:
	for kind: String in GatherNode.LOOKS:
		var a := GatherNode.make({"id": kind + "_a", "item": kind, "max": 3.0, "x": 0.0, "z": 0.0})
		var b := GatherNode.make({"id": kind + "_b", "item": kind, "max": 3.0, "x": 4.0, "z": 0.0})
		add_child(a)
		add_child(b)
		ok(a._mesh.mesh == b._mesh.mesh and a._mesh.material_override == b._mesh.material_override, "one mesh and one material are shared", kind)
		ok(a._mesh.rotation.y != b._mesh.rotation.y, "no two lie the same way", kind)
		var full := a._mesh.scale.x
		a.take()
		ok(a._mesh.scale.x < full and a._mesh.visible, "it gets smaller as it is taken", kind)
		a.take()
		a.take()
		ok(not a._mesh.visible, "and is gone when all is taken", kind)
		a.renew()
		ok(a._mesh.visible and is_equal_approx(a._mesh.scale.x, full), "and grows back as it was", kind)
		a.free()
		b.free()
	var other := GatherNode.make({"id": "x", "item": "mat_oak", "max": 3.0, "x": 0.0, "z": 0.0})
	add_child(other)
	ok(other._mesh.mesh != null, "a thing with no look of its own still lies there")
	other.free()
