class_name GraveKing
extends Captain
## The Grave King: a dead captain of an older war, and harder to put off his feet (web/src/game/play/bosses/graveking.ts).


func _init() -> void:
	super()
	who = "grave_king"
	greeting = "Kneel. Everyone does, in the end."
	phase_names = ["", "The king", "Crown cracked", "The court rises"]
	rite_line = "The graves remember you."
	poise = GameData.table("boss_moves").poise.grave_king
	size = Vector2(0.65, 2.4)
