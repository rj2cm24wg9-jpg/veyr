class_name Delver
extends Player
## The hero in the deep: the pick bites the deep's rock, and a stone from the bag can be set in the world.

const LAY_OUT := 0.35 ## how far out from the wall a stone's middle is

## `deep` is Player's now: the journey and the Delve set it the same way.


func _on_action(a: String, down: bool) -> void:
	super(a, down)
	if a == "earth" and down and controls and hp > 0.0:
		lay_stone()


func mine(where: Vector3, normal: Vector3) -> Dictionary:
	var tier := int(_weapon().tier)
	var mat := deep.field.material_near(deep.to_local(where - normal * 0.15))
	var r := deep.dig_at(where - normal * 0.3, DIG_RADIUS, tier)
	if DeepRock.bite(mat, tier) <= 0.0:
		said.emit("The rock here goes no deeper." if mat == DeepRock.BEDROCK else "Your pick skates off the %s. It wants a better one." % DeepRock.ORE[mat])
	var full := false
	for id: String in r.drops:
		full = bag.add(id, r.drops[id]) < int(r.drops[id]) or full
	if full:
		said.emit("Your pack is full.")
	mined.emit(r, where)
	return r


## Sets one stone against the rock ahead: a step, a wall, a bridge begun.
func lay_stone() -> bool:
	if _swing > 0.0:
		return false
	var hit := rock_ahead()
	if hit.is_empty():
		said.emit("Nothing to set a stone against.")
		return false
	if bag.count_of("mat_stone") < 1:
		said.emit("No stone to lay.")
		return false
	var body_box := AABB(global_position - Vector3(0.6, 0.05, 0.6), Vector3(1.2, 2.0, 1.2))
	if not deep.lay_at(hit.position + hit.normal * LAY_OUT, body_box).changed:
		said.emit("No room for a stone there.")
		return false
	bag.take("mat_stone", 1)
	_swing = SWING_TIME
	_landed = true
	return true
