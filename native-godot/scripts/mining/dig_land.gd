class_name DigLand
extends DigSite
## All that can be dug, behind one door. This node is the copper hill, as before, and once `open` was called the land round
## it as well, with the caves under it. Whoever digs, hears, saves or shares a swing asks this one and need not know which
## of the two was struck.

const HILL_DEEP := 12.0 ## the ground is kept this deep beside the hill, whose sides are not made to be looked at
const FLOOR_DEEP := 14.0 ## and this deep under a floor that is laid over the land

var land: LandSite
var seams: Array[OreSeam] = [] ## the ore that stands on the land. Each hero works their own, as in the web game
var keep := Callable() ## (place) -> why its ground must stay, or "": what the hero has built stands on it (Builder)

signal laid(where: Vector3, material: int) ## our own fill set on the surface, for friends to be told


func _init() -> void:
	super()
	field = HillField.over(field)


func hill() -> HillField:
	return field


## Makes the land round the hill one that can be dug: its stream gives way to one that knows holes, and the rock is there.
## False if what a save says of it could not be laid: then it is whole.
func open(world: Hearthfen) -> bool:
	var old := world.wilds
	var shape := CaveLand.new(old.shape)
	var stream := LandStream.new(shape)
	for what: StringName in [&"focus", &"also", &"stays", &"governed"]:
		if what in old:
			stream.set(what, old.get(what))
	world.wilds = stream
	if is_instance_valid(old):
		old.free()
	world.add_child(stream)
	land = LandSite.new(LandField.new(shape, int(hill().kept.get("seed", randi())), _holds(world)), stream)
	var wide := half_width() * 2.0
	land.apart = AABB(global_position, Vector3(wide.x, field.size.y * DigField.CELL, wide.y))
	world.add_child(land)
	hill().corner = global_position
	hill().land = land
	return hill().enter_land()


## What the web game keeps whole, and what stands only here.
func _holds(world: Hearthfen) -> LandHolds:
	var holds := LandHolds.new(CaveLand.MOUND)
	var wide := half_width() * 2.0
	holds.add_box(Rect2(global_position.x, global_position.z, wide.x, wide.y).grow(3.0), HILL_DEEP, LandHolds.NO_DEEPER)
	holds.add_round(Vector2(world.ring.x, world.ring.z), 14.0, LandHolds.ALL, LandHolds.PLACE)
	for at in OreSeam.places():
		holds.add_round(Vector2(at.x, at.z), 1.8, 4.0, "The seam stands here. Work the ore first.")
	for at: Vector3 in world.places.values(): # where the other bosses wait
		holds.add_round(Vector2(at.x, at.z), 12.0, LandHolds.ALL, LandHolds.PLACE)
	for c: Vector3 in QuestPlaces.CLEAR:
		var at := GameData.from_web(c.x, c.y)
		holds.add_round(Vector2(at.x, at.z), c.z, LandHolds.ALL, LandHolds.PLACE)
	var floor_: float = (world.get_script() as Script).get_script_constant_map().get("HALF", 0.0)
	if floor_ > 0.0:
		holds.add_box(Rect2(-floor_, -floor_, floor_ * 2.0, floor_ * 2.0).grow(3.0), FLOOR_DEEP, LandHolds.VILLAGE)
	return holds


func in_hill(where: Vector3) -> bool:
	return not hill().outside(to_local(where))


## `r.wall` is the cave whose ore wall fell to it.
func dig_at(where: Vector3, radius: float, pick_tier: int) -> Dictionary:
	var kept: String = keep.call(where) if keep.is_valid() else ""
	if kept:
		return {"changed": false, "removed": 0, "drops": {}, "broke": [], "cells": {}, "why": kept}
	if in_hill(where):
		return super(where, radius, pick_tier)
	for s in seams:
		if s.holds(where):
			return s.strike(where, pick_tier)
	var walled := land.of_land().wall_at(where)
	if walled:
		var at := _strike_wall(walled, where, pick_tier)
		if at.changed:
			swung.emit(where, radius, pick_tier)
		return at
	land.field.spare = field.spare
	var struck := land.field.material_near(where)
	var r := land.dig_at(where, radius, pick_tier)
	r.struck = struck # as it was before the swing: what to tell a pick that is too poor for it
	if r.changed:
		dug.emit(r, where)
		swung.emit(where, radius, pick_tier)
	return r


func dig_for_friend(where: Vector3, radius: float, pick_tier: int) -> void:
	if in_hill(where):
		super(where, radius, pick_tier)
		return
	var walled := land.of_land().wall_at(where)
	if walled:
		_strike_wall(walled, where, pick_tier)
		return
	land.field.spare = {}
	var r := land.dig_at(where, radius, pick_tier)
	land.field.spare = field.spare
	if r.changed:
		dug.emit(r, where)


## A stone laid on the surface (GB-GODOT-40): the land's own rock takes it, as the deep's does, but never
## where the hero's pieces stand, and never in a protected place (Builder.protected: roads, arenas, quest
## places; the homestead plot itself is the hero's to work). `body` must stay clear.
func lay_at(where: Vector3, body := AABB(), material := DeepRock.RUBBLE) -> Dictionary:
	var why := _lay_refusal(where)
	if why or land == null:
		return {"changed": false, "cells": {}, "why": why}
	var r := land.lay_at(where, body, material)
	if r.changed:
		laid.emit(where, material)
	return r


## The panel's preview on the surface: {points, why} — protected ground says why and counts none.
func preview_at(where: Vector3, body := AABB(), material := DeepRock.RUBBLE) -> Dictionary:
	var why := _lay_refusal(where)
	if why or land == null:
		return {"points": 0, "why": why}
	return {"points": land.preview_at(where, body, material), "why": ""}


## A friend's stone on the surface, judged the same way; not told on as ours.
func lay_for_friend(where: Vector3, body := AABB(), material := DeepRock.RUBBLE) -> Dictionary:
	if _lay_refusal(where) or land == null:
		return {"changed": false, "cells": {}}
	return land.lay_for_friend(where, body, material)


func _lay_refusal(where: Vector3) -> String:
	var kept: String = keep.call(where) if keep.is_valid() else ""
	return kept if kept else Builder.protected(Vector2(-where.x, -where.z))


## An ore wall is no rock: it falls at the first blow of a pick that is good enough, and no other leaves a mark on it.
func _strike_wall(cave: String, where: Vector3, pick_tier: int) -> Dictionary:
	var f := land.of_land()
	var r := {"changed": pick_tier >= int(f.walls[cave].tier), "drops": {}, "broke": [], "cells": {}, "why": ""}
	if r.changed:
		f.break_wall(cave)
		r.wall = cave
		dug.emit(r, where)
	else:
		r.why = LandField.wall_words(f.walls[cave], pick_tier)
	return r


## Is a place under the grass, in a cave, a tunnel or a pit of the land?
func is_below(where: Vector3) -> bool:
	return land != null and in_land(where) and land.is_below(where)


func in_land(where: Vector3) -> bool:
	return land != null and not in_hill(where)
