extends Node3D
## Calls the boss whose turn it is, in the fixed order, and records its fall.

## The bosses that have a fight here. The rest keep their place in the order.
const BUILT := {"cookie": "cookie"}

var boss: Foe


func _ready() -> void:
	Events.foe_fell.connect(_on_fell)
	call_next.call_deferred()


func next_boss() -> String:
	for id in GameData.boss_order:
		if not Game.has_flag(GameData.bosses[id].flag):
			return id
	return ""


func call_next() -> void:
	var id := next_boss()
	if BUILT.has(id):
		boss = Foe.make(BUILT[id], Game.world.ring, Game.hero, id)
		add_child(boss)


func _on_fell(f: Node3D) -> void:
	if f != boss:
		return
	await Game.ask("boss_down", {"boss": boss.boss_id})
	Events.boss_ended.emit(boss, true)
	Game.say("%s has fallen." % GameData.bosses[boss.boss_id].name, "good", 6.0)
	call_next()
