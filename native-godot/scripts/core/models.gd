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
const FIELDS: Array[String] = ["file", "name", "maker", "licence", "source", "changes", "kind", "triangles", "used", "lane"]

static var _kept := {}


## The mesh of a model that is one piece, by its path in art/ without .glb. Loaded once and shared: never change it.
static func mesh(name: String) -> Mesh:
	if not _kept.has(name):
		var scene := (load(FOLDER + name + ".glb") as PackedScene).instantiate()
		var all := meshes(scene)
		assert(all.size() == 1, name + " is not one piece")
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


## For the credits page: rows of ["head" or "line", words]. A CC BY model has to name its maker, its licence and that
## it was changed, inside the game.
static func credits() -> Array:
	var out := [["head", "3D models"]]
	for r: Dictionary in GameData.rows("models"):
		for p: Dictionary in _parts(r):
			var line := ["line", "%s, by %s. %s.%s" % [p.name, p.maker, LICENCES[p.licence], " Changed for this game." if r.changes else ""]]
			if line not in out:
				out.append(line)
	return out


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
		if "meshy" in (p.source + p.maker).to_lower() and p.licence != "CC-BY-4.0":
			bad.append("Meshy models are CC-BY-4.0")
	if not MOST.has(r.kind):
		bad.append("an unknown kind: " + r.kind)
	elif r.kind != "set" and r.triangles > MOST[r.kind]:
		bad.append("%d triangles, and a %s may have %d" % [r.triangles, r.kind, MOST[r.kind]])
	if not ResourceLoader.exists(r.file):
		bad.append("no such file")
		return bad
	bad.append_array(_look(r))
	return bad


static func _look(r: Dictionary) -> Array[String]:
	var bad: Array[String] = []
	var scene := (load(r.file) as PackedScene).instantiate()
	var triangles := 0
	var largest := 0
	var low := INF
	var pictures := {}
	for n in meshes(scene):
		var at := Transform3D.IDENTITY
		var up: Node = n
		while up is Node3D:
			at = (up as Node3D).transform * at
			up = up.get_parent()
		low = minf(low, (at * n.mesh.get_aabb()).position.y)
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
	if r.kind == "set" and largest > MOST.set:
		bad.append("one of its shapes has %d triangles, and may have %d" % [largest, MOST.set])
	if r.kind in STANDS and absf(low) > 0.05:
		bad.append("its lowest point is %.2f m from the ground" % low)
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
