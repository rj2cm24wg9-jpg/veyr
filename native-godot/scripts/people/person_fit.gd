class_name PersonFit
extends Resource
## How a PersonMesh lies on one of the five, and how it gives way to what is worn with it: a sleeve drawn in under a
## gauntlet, a skirt let out over greaves. Written by tools/people/bake.gd.

@export_storage var at: PackedVector3Array
## four bytes a point: shade of the hair on the skin, how much hair shows on the scalp there, how much nearer than it
## lies it is drawn (steps of 0.2 mm), and which of the wearer's colours it has (PersonLook.SLOTS)
@export_storage var mark: PackedByteArray
## "12:hands-s" → [points, marks] of section 12 when it lies under steel gauntlets
@export_storage var ways: Dictionary[StringName, Array]


## Points and marks with each section as `way` (section → key) says; sections it does not name lie as they are.
func lying(mesh: PersonMesh, way: Dictionary[int, StringName]) -> Array:
	if way.is_empty():
		return [at, mark]
	var points := PackedVector3Array()
	var marks := PackedByteArray()
	var from := 0
	# whatever lies between two changed sections is taken over in one piece
	for i: int in range(0, mesh.sections.size(), 3):
		var key: StringName = way.get(mesh.sections[i], &"")
		if key == &"" or not ways.has(key):
			continue
		var first: int = mesh.sections[i + 1]
		points.append_array(at.slice(from, first))
		marks.append_array(mark.slice(from * 4, first * 4))
		points.append_array(ways[key][0] as PackedVector3Array)
		marks.append_array(ways[key][1] as PackedByteArray)
		from = first + mesh.sections[i + 2]
	points.append_array(at.slice(from))
	marks.append_array(mark.slice(from * 4))
	return [points, marks]
