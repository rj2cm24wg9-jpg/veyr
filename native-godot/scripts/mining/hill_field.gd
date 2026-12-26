class_name HillField
extends DigField
## The copper hill's rock, and a door to the rock of the whole land for whoever asks about a place outside the hill. It
## saves both: the land's part is `deep`. Places are in the hill's own metres, as everywhere in DigField.

var land: LandSite ## null until DigLand opens it
var corner := Vector3.ZERO ## where the hill's own zero lies in the world
var kept: Dictionary = {} ## the land's part of a save, until the land is open


## The same rock as a field that is there already, without growing it again.
static func over(f: DigField) -> HillField:
	var out := HillField.new(Vector3i.ZERO)
	for v in f.get_property_list():
		if v.usage & PROPERTY_USAGE_SCRIPT_VARIABLE:
			out.set(v.name, f.get(v.name))
	return out


func outside(local: Vector3) -> bool:
	return land != null and not AABB(Vector3.ZERO, Vector3(size - Vector3i.ONE) * CELL).has_point(local)


## Of the land's rock too, but only what DigField has a number for: the rest is stone here, and Digging finds words for it.
func material_near(local: Vector3) -> int:
	if not outside(local):
		return super(local)
	var m := land.field.material_near(local + corner)
	return m if m == SOIL or ORE.has(m) else STONE


func solid(p: Vector3) -> bool:
	return land.of_land().solid_at(p + corner) if outside(p) else super(p)


## The hill's mesher asks one point past its sides and must find the open there; farther out it is the land's.
func at(p: Vector3i) -> int:
	if inside(p):
		return density[index(p)]
	if land == null or p.x > -3 and p.y > -3 and p.z > -3 and p.x < size.x + 2 and p.y < size.y + 2 and p.z < size.z + 2:
		return 0
	return land.of_land().guess(Vector3i((Vector3(p) + corner / CELL).round()))


func to_data() -> Dictionary:
	var d := super()
	if land:
		d.deep = land.to_data()
	elif not kept.is_empty():
		d.deep = kept
	return d


## The rock of a save, both parts. False if either had to be left whole.
func from_data(d: Dictionary) -> bool:
	var good := super(d)
	kept = d.get("deep", {})
	return enter_land() and good


## Lays the kept part of a save over the land, if it is open by now. What is broken toward the next ore is one heap for both.
func enter_land() -> bool:
	if land == null:
		return true
	var mine := spare.duplicate()
	var good := land.from_data(kept)
	spare = mine if kept.is_empty() else land.field.spare
	land.field.spare = spare
	return good
