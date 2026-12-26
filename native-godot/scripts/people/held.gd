class_name Held
extends Node3D
## A weapon, tool or shield as it lies in a hand: its grip at the origin, the haft or blade along +Y, a shield's face to +Z.
## The shapes are the browser game's own (tools/heroes/bake_held.gd). They are shared: never change one.

const FOLDER := "res://art/held/"
## Two things of one shape, as the browser game has it (MESHY18 in web/src/game/engine/meshy18.ts).
const SAME: Dictionary[String, String] = {"arm_home_bronze_shield": "arm_stump_shield"}

var edge: EmberEdge ## what glows of it when it is swung, null for nearly everything

static var _plain: Dictionary[String, Mesh] = {}


## `item`: a row of data/items.json. An empty row gives an empty hand.
static func make(item: Dictionary) -> Held:
	var it := Held.new()
	if item.is_empty():
		return it
	it.name = str(item.get("id", "Held"))
	var mesh := shape(it.name)
	if mesh != null:
		var n := MeshInstance3D.new()
		n.mesh = mesh
		it.add_child(n)
		it.edge = EmberEdge.of(it.name)
		if it.edge:
			it.add_child(it.edge)
		return it
	# something nobody has drawn yet
	if item.get("slot", "") == "off":
		Kit.put(it, Kit.tube(0.27, 0.27, 0.04, 12), Vector3(0, 0, 0.03), Kit.TIMBER).rotation.x = PI / 2
		return it
	var long: bool = item.get("family", "") in ["pick", "axe", "mace", "staff", "spear"]
	Kit.put(it, Kit.tube(0.02, 0.024, 0.75 if long else 0.24, 6), Vector3(0, 0.15 if long else 0.0, 0), Kit.TIMBER)
	Kit.put(it, Kit.box(Vector3(0.05, 0.07, 0.42) if long else Vector3(0.03, 0.55, 0.06)), Vector3(0, 0.5 if long else 0.38, 0), Kit.STONE)
	return it


## What an item looks like in a hand, by its id; null when it has no shape of its own.
static func shape(id: String) -> Mesh:
	id = SAME.get(id, id)
	if ResourceLoader.exists(FOLDER + id + ".res"):
		return load(FOLDER + id + ".res")
	if _plain.is_empty():
		var all := (load(FOLDER + "plain.scn") as PackedScene).instantiate()
		for n in Models.meshes(all):
			_plain[str(n.name)] = n.mesh
		all.free()
	return _plain.get(id)
