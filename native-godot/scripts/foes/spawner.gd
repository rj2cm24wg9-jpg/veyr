extends Node3D
## Puts the foes of a zone where they stand, and gives what they carried to whoever felled them.


func _ready() -> void:
	for at: Vector3 in Game.world.foe_spots:
		spawn("goblin", at)
	Events.foe_fell.connect(_on_fell)


func spawn(kind: String, at: Vector3, boss_id := "") -> Foe:
	var f := Foe.make(kind, at, Game.hero, boss_id)
	add_child(f)
	return f


func _on_fell(f: Node3D) -> void:
	if f is Foe and f.boss_id == "":
		Game.ask("loot", {"kind": f.kind, "xp": int(GameData.foes[f.kind].xp)})
