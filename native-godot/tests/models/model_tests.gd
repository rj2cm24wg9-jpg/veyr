extends Node
## Every 3D model in the game is on the list in data/models.json, may be used, names its maker, and asks no more of the
## console than its kind may. For every lane: put the row in with the model.

const TYPES: Array[String] = ["glb", "gltf", "blend", "fbx", "obj"]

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
		if not d.begins_with(".") and d not in ["tests", "tools", "builds"]:
			all.append_array(_models(folder.path_join(d)))
	for f in DirAccess.get_files_at(folder):
		if f.get_extension().to_lower() in TYPES:
			all.append(folder.path_join(f))
	return all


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
	var short := good.duplicate()
	short.erase("source")
	ok("no source" in Models.faults(short), "refuses a row with no source")


	var many := good.duplicate()
	many.kind = "set"
	many.parts = [
		{"name": "Log", "maker": "One", "licence": "CC0-1.0", "source": "a"},
		{"name": "Log", "maker": "Two", "licence": "QAL-1.0", "source": "b"},
	]
	ok("may not use" in "; ".join(Models.faults(many)), "refuses a set with one bad part", Models.faults(many))
	many.parts[1].licence = "CC0-1.0"
	ok(Models.faults(many).is_empty(), "takes a set of good parts", Models.faults(many))
	many.parts[1].erase("maker")
	ok("no maker" in "; ".join(Models.faults(many)), "refuses a part with no maker", Models.faults(many))


func _credits(rows: Array) -> void:
	var words := "\n".join(Models.credits().map(func(l: Array) -> String: return l[1]))
	for r: Dictionary in rows:
		for p: Dictionary in r.get("parts", [r]):
			ok(p.name in words and p.maker in words, "is in the credits", p.name)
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
