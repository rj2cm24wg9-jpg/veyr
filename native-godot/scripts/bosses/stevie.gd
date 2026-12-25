class_name Stevie
extends Captain
## Stevie, Lord of Burger Land: the captain's duel with a grill flipper (web/src/game/play/bosses/stevie.ts).


func _init() -> void:
	super()
	who = "stevie"
	greeting = "You want fries with that?"
	phase_names = ["", "The lunch rush", "Apron off", "Order up"]
	rite_line = "Order up!"
	rite_dmg = 20.0
	strength = 0.6
	size = Vector2(0.65, 2.3)
