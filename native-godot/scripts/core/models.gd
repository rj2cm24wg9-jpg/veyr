class_name Models
extends RefCounted
## The 3D models brought into the game, and the one list of them for every lane: data/models.json, a row for each file
## with its maker and licence. tests/models fails when a model has no row or asks too much of the console.

const FOLDER := "res://art/"
const LICENCES := {
	"CC-BY-4.0": "CC BY 4.0, creativecommons.org/licenses/by/4.0",
	"CC0-1.0": "CC0, public domain",
	"MIT": "MIT licence",
	"project": "made for this game",
}
## The most triangles a model of each kind may have when it is seen close by (Docs/art/ASSET_GATE.md).
## A "set" is one file with many shapes in it: the limit then holds for each shape, and none has to stand on the ground.
const MOST := {"prop": 3000, "rock": 5000, "tree": 10000, "building": 12000, "terrain": 20000, "weapon": 6000, "character": 16000, "boss": 35000, "set": 20000}
## These are set down on the ground, so their lowest point has to be their own zero.
const STANDS: Array[String] = ["prop", "rock", "tree", "building"]
## The smallest and largest a model that stands on the ground may be, in metres: outside this the unit is wrong.
const SMALLEST := 0.05
const LARGEST := 100.0
const FIELDS: Array[String] = ["file", "name", "maker", "licence", "source", "changes", "kind", "triangles", "used", "lane"]

static var _kept := {}


## The mesh of a model that is one piece, by its path in art/ without .glb. Loaded once and shared: never change it.
static func mesh(name: String) -> Mesh:
	if not _kept.has(name):
		var scene := (load(FOLDER + name + ".glb") as PackedScene).instantiate()
		var all := meshes(scene)
		if all.size() != 1 or not _place(all[0]).is_equal_approx(Transform3D.IDENTITY):
			push_error(name + " has to be one mesh with its transforms applied: load the whole scene, or apply them in Blender")
		_kept[name] = all[0].mesh
		scene.free()
	return _kept[name]


static func meshes(scene: Node) -> Array[MeshInstance3D]:
	var all: Array[MeshInstance3D] = []
	if scene is MeshInstance3D:
		all.append(scene)
	for n in scene.find_children("*", "MeshInstance3D", true, false):
		all.append(n)
	return all


## Where a mesh sits in its own file.
static func _place(n: Node) -> Transform3D:
	var at := Transform3D.IDENTITY
	while n is Node3D:
		at = (n as Node3D).transform * at
		n = n.get_parent()
	return at


## For the credits page: rows of ["head" or "line", words]. A CC BY model has to name its maker, its licence and that
## it was changed, inside the game.
static func credits() -> Array:
	var out := [["head", "3D models"]]
	for r: Dictionary in GameData.rows("models"):
		for p: Dictionary in _parts(r):
			if p.licence == "CC-BY-4.0" and _by_meshy(p) and out.size() == 1:
				out.append(["line", "Model created with Meshy – CC BY 4.0 License"])
			var line := ["line", "%s, by %s. %s.%s" % [p.name, p.maker, LICENCES[p.licence], " Changed for this game." if r.changes else ""]]
			if line not in out:
				out.append(line)
	return out


## The same in one short paragraph, the names of each maker's models together, for a page with little room.
static func thanks() -> String:
	var by := {}
	for r: Dictionary in GameData.rows("models"):
		for p: Dictionary in _parts(r):
			var whose := "Model created with Meshy – CC BY 4.0 License, creativecommons.org/licenses/by/4.0, changed for this game" if p.licence == "CC-BY-4.0" and _by_meshy(p) else "%s, %s" % [p.maker, LICENCES[p.licence]]
			var names: Array = by.get_or_add(whose, [])
			if p.name not in names:
				names.append(p.name)
	return "3D models\n" + "\n".join(by.keys().map(func(k: String) -> String: return "%s: %s." % [k, ", ".join(by[k])]))


static func _by_meshy(p: Dictionary) -> bool:
	return "meshy" in (p.name + p.source + p.maker).to_lower()


## Whose work is in a file: its own row, or each of its "parts" when it holds shapes from several makers.
static func _parts(r: Dictionary) -> Array:
	return r.parts if r.get("parts") else [r]


## What is wrong with a row of the list, in words. Empty when all is well.
static func faults(r: Dictionary) -> Array[String]:
	var bad: Array[String] = []
	for f in FIELDS:
		if not r.has(f) or (r[f] is String and f != "changes" and r[f].strip_edges() == ""):
			bad.append("no " + f)
	if bad:
		return bad
	for p: Dictionary in [r] + _parts(r):
		for f: String in ["name", "maker", "licence", "source"]:
			if str(p.get(f, "")).strip_edges() == "":
				bad.append("a part has no " + f)
				return bad
		if not LICENCES.has(p.licence):
			bad.append("a licence we may not use: " + p.licence)
		if _by_meshy(p) and p.licence != "CC-BY-4.0":
			bad.append("Meshy models are CC-BY-4.0")
		var whose: String = (p.name + p.source + p.maker).to_lower()
		if "quaternius" in whose and "medieval weapons" not in whose:
			bad.append("Quaternius packs are quarantined, except Medieval Weapons")
	if not MOST.has(r.kind):
		bad.append("an unknown kind: " + r.kind)
	elif r.kind != "set" and r.triangles > MOST[r.kind]:
		bad.append("%d triangles, and a %s may have %d" % [r.triangles, r.kind, MOST[r.kind]])
	if not ResourceLoader.exists(r.file):
		bad.append("no such file")
		return bad
	bad.append_array(_look(r))
	return bad


## A model file as a scene, whatever it was imported as; null when it is neither a scene nor a mesh.
static func open(file: String) -> Node:
	var r := load(file)
	if r is PackedScene:
		return r.instantiate()
	if r is Mesh:
		var n := MeshInstance3D.new()
		n.mesh = r
		return n
	return null


static func _look(r: Dictionary) -> Array[String]:
	var bad: Array[String] = []
	var scene := open(r.file)
	if scene == null:
		return ["is not a scene or a mesh"]
	if scene is MultiMeshInstance3D or scene.find_children("*", "MultiMeshInstance3D", true, false):
		bad.append("holds a MultiMesh, which cannot be counted here: list the model it repeats")
	var triangles := 0
	var largest := 0
	var box := AABB()
	var all := meshes(scene)
	var pictures := {}
	for n in all:
		var its := _place(n) * n.mesh.get_aabb()
		box = box.merge(its) if box.has_surface() or box.has_volume() else its
		var before := triangles
		for i in n.mesh.get_surface_count():
			var a := n.mesh.surface_get_arrays(i)
			triangles += (a[Mesh.ARRAY_INDEX].size() if a[Mesh.ARRAY_INDEX] else a[Mesh.ARRAY_VERTEX].size()) / 3
			var m := n.get_active_material(i) as BaseMaterial3D
			if m:
				for p in BaseMaterial3D.TEXTURE_MAX:
					if m.get_texture(p):
						pictures[m.get_texture(p)] = true
		largest = maxi(largest, triangles - before)
	scene.free()
	if triangles != int(r.triangles):
		bad.append("the list says %d triangles, the file has %d" % [r.triangles, triangles])
	if largest == 0:
		bad.append("nothing to draw in it")
	if r.kind == "set" and all.size() < 2:
		bad.append("one shape is not a set: give it its own kind")
	if r.kind == "set" and largest > MOST.set:
		bad.append("one of its shapes has %d triangles, and may have %d" % [largest, MOST.set])
	if r.kind in STANDS and absf(box.position.y) > 0.05:
		bad.append("its lowest point is %.2f m from the ground" % box.position.y)
	if r.kind != "set" and (box.get_longest_axis_size() < SMALLEST or box.get_longest_axis_size() > LARGEST):
		bad.append("it is %.2f m long: the unit is wrong" % box.get_longest_axis_size())
	for t: Texture2D in pictures:
		var name := t.resource_path.get_file()
		if maxi(t.get_width(), t.get_height()) > 2048:
			bad.append("%s is %d pixels wide, over 2048" % [name, t.get_width()])
		var i := t.get_image()
		# an import with no window leaves pictures uncompressed: four times the video memory on the console
		if not i.is_compressed():
			bad.append(name + " is not compressed for the graphics card: compress/mode=2 in its .import file")
		if not i.has_mipmaps():
			bad.append(name + " has no smaller copies for far away: mipmaps/generate=true in its .import file")
	return bad
