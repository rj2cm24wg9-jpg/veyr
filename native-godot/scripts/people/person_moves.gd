class_name PersonMoves
extends Resource
## Every move of one of the five, for each thing they may have in hand: their arms and legs are not equally long, so a
## hand that closes on a haft and a foot that stays put are worked out for each. Written by tools/people/bake.gd.

## "one", "two", "pick", "axe", "staff", "spear", "bow", "bare", and the same with "_shield" → its moves
@export_storage var holds: Dictionary[StringName, AnimationLibrary]
