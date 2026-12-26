class_name PersonMesh
extends Resource
## Something drawn on the skeleton all people share: a body, a head of hair or a suit of armour. It is made in numbered
## sections (PersonCut says which of them show), and its points stay where they are whatever is left out, so putting it
## together is a matter of joining lists. How the points lie on one of the five is a PersonFit.
## Written by tools/heroes/bake.gd.

## for each section three numbers: which, its first point, how many points
@export_storage var sections: PackedInt32Array
@export_storage var normal: PackedVector3Array
@export_storage var uv: PackedVector2Array
@export_storage var bones: PackedInt32Array
@export_storage var weights: PackedFloat32Array
## what each point is made of, for the shaders: four bytes; a suit has none
@export_storage var kind: PackedByteArray
## section → its faces: all of them, then fewer and fewer, for further off
@export_storage var faces: Dictionary[int, Array]
## how far the fewer faces may lie from the full ones, metres
@export_storage var steps: PackedFloat32Array


## The faces of these sections, joined: [all of them, {error in metres: fewer}], as Mesh wants them.
func joined(show: PackedInt32Array) -> Array:
	var all := PackedInt32Array()
	var fewer: Array[PackedInt32Array] = []
	for i: int in steps.size():
		fewer.append(PackedInt32Array())
	for s: int in show:
		if not faces.has(s):
			continue
		var levels: Array = faces[s]
		all.append_array(levels[0] as PackedInt32Array)
		for i: int in steps.size():
			fewer[i].append_array(levels[i + 1] as PackedInt32Array)
	var lods: Dictionary = {}
	for i: int in steps.size():
		# nothing left at all is not something Godot can draw: it goes on with the one before
		if fewer[i].size() > 0:
			lods[steps[i]] = fewer[i]
	return [all, lods]
