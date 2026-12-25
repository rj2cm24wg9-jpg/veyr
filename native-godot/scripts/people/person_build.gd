class_name PersonBuild
extends RefCounted
## Dressing one person: everything they show, joined into as few draws as there are materials. It is lists being joined, so
## it runs on a worker thread and the frame never waits for it; only `done` is for the main thread.

const ART := "res://art/people/"
## suit letters → the name of their pictures
const PICTURES: Dictionary[String, String] = {
	"l": "leather", "i": "iron", "s": "steel", "h": "hound", "g": "grave", "b": "bk", "z": "bronze", "v": "silver", "o": "gilded",
}

var who: StringName
var code: String
var cut: PersonCut
var data: PersonData
## body first, then each suit; `suits` names them, in the same order
var worn: ArrayMesh
var suits: PackedStringArray
var hair: ArrayMesh
## the pictures of all this, by path, so that they are here when the first frame asks for them
var pictures: Dictionary[String, Texture2D]


func _init(person: StringName, letters: String) -> void:
	who = person
	code = letters
	cut = PersonCut.new(letters)


func run() -> void:
	data = load(ART + who + ".res")
	worn = ArrayMesh.new()
	_add(worn, data.body, data.body_fit, cut.body, cut.body_way)
	for l: String in cut.suits:
		var suit: PersonMesh = load(ART + "suit_%s.res" % l)
		var fit: PersonFit = load(ART + "suit_%s_%s.res" % [l, who])
		var way: Dictionary[int, StringName] = {}
		if cut.suit_way.has(l):
			way.assign(cut.suit_way[l])
		_add(worn, suit, fit, cut.suits[l], way)
		suits.append(l)
		_pictures(PICTURES[l], ["base", "normal", "orm"])
	_pictures(who, ["base", "normal", "orm", "hair"])
	if not cut.hair.is_empty():
		hair = ArrayMesh.new()
		_add(hair, data.hair, data.hair_fit, cut.hair, cut.hair_way)


func picture(of: String, kind: String) -> Texture2D:
	return pictures.get(ART + "%s_%s.webp" % [of, kind])


func _pictures(of: String, kinds: Array[String]) -> void:
	for k: String in kinds:
		var path := ART + "%s_%s.webp" % [of, k]
		pictures[path] = load(path)


func _add(to: ArrayMesh, mesh: PersonMesh, fit: PersonFit, show: PackedInt32Array, way: Dictionary[int, StringName]) -> void:
	var faces := mesh.joined(show)
	if (faces[0] as PackedInt32Array).is_empty():
		return
	var lie := fit.lying(way)
	var a: Array = []
	a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = lie[0]
	a[Mesh.ARRAY_NORMAL] = mesh.normal
	a[Mesh.ARRAY_TEX_UV] = mesh.uv
	a[Mesh.ARRAY_BONES] = mesh.bones
	a[Mesh.ARRAY_WEIGHTS] = mesh.weights
	if not mesh.kind.is_empty():
		a[Mesh.ARRAY_CUSTOM0] = mesh.kind
	a[Mesh.ARRAY_CUSTOM1] = lie[1]
	a[Mesh.ARRAY_INDEX] = faces[0]
	to.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a, [], faces[1])
