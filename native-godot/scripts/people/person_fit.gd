class_name PersonFit
extends Resource
## How a PersonMesh lies on one of the five, and how it gives way to what is worn with it: a sleeve drawn in under a
## gauntlet, a skirt let out over greaves. Written by tools/heroes/bake.gd.

@export_storage var at: PackedVector3Array
## four bytes a point: shade of the hair on the skin, how much hair shows on the scalp there, how much nearer than it
## lies it is drawn (steps of 0.2 mm), and which of the wearer's colours it has (PersonLook.SLOTS)
@export_storage var mark: PackedByteArray
## "12:hands-s" → [which points, where they go, their marks] of section 12 when it lies under steel gauntlets. A way that
## changes nothing is left out.
@export_storage var ways: Dictionary[StringName, Array]


## Points and marks with each section as `way` (section → key, PersonCut) says; sections it does not name lie as they are.
func lying(way: Dictionary[int, StringName]) -> Array:
	var points := at.duplicate()
	var marks := mark.duplicate()
	for section: int in way:
		if not ways.has(way[section]):
			continue
		var w: Array = ways[way[section]]
		var ids: PackedInt32Array = w[0]
		var moved: PackedVector3Array = w[1]
		var changed: PackedByteArray = w[2]
		for i: int in ids.size():
			points[ids[i]] = moved[i]
			marks.encode_u32(ids[i] * 4, changed.decode_u32(i * 4))
	return [points, marks]
