class_name Held
extends Node3D
## A weapon, tool or shield as it lies in a hand: its grip at the origin, the haft or blade along +Y, a shield's face to +Z.


## `item`: a row of data/items.json. An empty row gives an empty hand.
static func make(item: Dictionary) -> Held:
	var it := Held.new()
	if item.is_empty():
		return it
	it.name = str(item.get("id", "Held"))
	if item.get("slot", "") == "off":
		Kit.put(it, Kit.tube(0.27, 0.27, 0.04, 12), Vector3(0, 0, 0.03), Kit.TIMBER).rotation.x = PI / 2
		return it
	var long: bool = item.get("family", "") in ["pick", "axe", "mace", "staff", "spear"]
	Kit.put(it, Kit.tube(0.02, 0.024, 0.75 if long else 0.24, 6), Vector3(0, 0.15 if long else 0.0, 0), Kit.TIMBER)
	Kit.put(it, Kit.box(Vector3(0.05, 0.07, 0.42) if long else Vector3(0.03, 0.55, 0.06)), Vector3(0, 0.5 if long else 0.38, 0), Kit.STONE)
	return it
