class_name PersonData
extends Resource
## One of the five: joints, body, hair. Written by tools/heroes/bake.gd.

@export_storage var who: StringName
## the joints, parents first: names, which hangs on which, and where each rests, seen from the ground between the feet
@export_storage var joints: PackedStringArray
@export_storage var parents: PackedInt32Array
@export_storage var rests: PackedVector3Array
## how tall they stand, metres
@export_storage var height: float
@export_storage var body: PersonMesh
@export_storage var body_fit: PersonFit
@export_storage var hair: PersonMesh
@export_storage var hair_fit: PersonFit
## the gold circlet as it lies on this head, seen from the Head joint
@export_storage var circlet: ArrayMesh
## how far a shield is held off the arm by what is worn there, metres: suit letter and slot → carried, raised
@export_storage var slack: Dictionary[StringName, Vector2]
## the way that is, seen from the left forearm
@export_storage var strap: Vector3
