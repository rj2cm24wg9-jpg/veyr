class_name GearMath
## How one piece of gear stands against what is worn, in the shipping game's words (web/src/ui/gearCompare.ts), and what a
## piece can do.


## {"tone": "up", "down" or "same", "text": ...}, or {} for what is not worn, and for the very piece already on.
static func compare(id: String, items: Array) -> Dictionary:
	var d := GameData.item(id)
	if d.is_empty() or d.slot == "none" or not d.kind in ["armour", "weapon"]:
		return {}
	if str(d.moveset).contains("pick"):
		return _pick(d, items)
	var worn: Dictionary = {}
	for s: Dictionary in items:
		if s.equipped and GameData.item(s.def).get("slot", "") == d.slot:
			worn = GameData.item(s.def)
	if worn.get("id", "") == id:
		return {}
	if d.kind == "weapon":
		var hand := worn if not worn.is_empty() else GameData.item("wpn_fists")
		return _against(int(d.damage), int(hand.get("damage", 0)), "damage", str(hand.get("name", "")))
	return _against(int(d.defence), int(worn.get("defence", 0)), "shield defence" if d.slot == "off" else "defence", str(worn.get("name", "")))


static func _against(value: int, from: int, stat: String, name_: String) -> Dictionary:
	var gain := value - from
	var over := " your " + name_ if name_ else " an empty slot"
	if gain > 0:
		return {"tone": "up", "text": "+%d %s over%s" % [gain, stat, over]}
	if gain < 0:
		return {"tone": "down", "text": "%d %s against%s" % [gain, stat, over]}
	return {"tone": "same", "text": "Same %s as%s" % [stat, over]}


## A pick is judged by the rock it opens, against the best pick carried.
static func _pick(d: Dictionary, items: Array) -> Dictionary:
	var best: Dictionary = {}
	for s: Dictionary in items:
		var o := GameData.item(s.def)
		if str(o.get("moveset", "")).contains("pick") and o.id != d.id and int(o.tier) > int(best.get("tier", -1)):
			best = o
	var from := int(best.get("tier", 0))
	if int(d.tier) > from:
		var opened: Array[String] = []
		for o: Dictionary in GameData.ores.values():
			var name_ := str(GameData.item(o.item).get("name", ""))
			if int(o.tier) > from and int(o.tier) <= int(d.tier) and not name_ in opened:
				opened.append(name_)
		if not opened.is_empty():
			return {"tone": "up", "text": "Lets you mine " + ", ".join(opened)}
	if best.is_empty():
		return {"tone": "up", "text": "Your first pick"}
	if int(d.tier) < int(best.tier):
		return {"tone": "down", "text": "Opens less rock than your " + str(best.name)}
	return {"tone": "same", "text": "Opens the same rock as your " + str(best.name)}


static func tone(t: String) -> Color:
	return {"up": Ui.BETTER, "down": Ui.WORSE}.get(t, Ui.DUST)


## How much of an empty stomach a thing fills; 0 for what is not food.
static func fills(d: Dictionary) -> int:
	return int(GameData.table("world").foods.get(d.get("id", ""), {}).get("nourish", 0))


## Things made to be used, and raw food, which is a material that can be eaten.
static func usable(d: Dictionary) -> bool:
	return d.get("kind", "") == "consumable" or fills(d) > 0


## The numbers worth knowing about a thing, one line each.
static func facts(d: Dictionary) -> Array[String]:
	var out: Array[String] = []
	if int(d.get("damage", 0)) > 0:
		out.append("Damage %d" % int(d.damage))
	if int(d.get("defence", 0)) > 0:
		out.append("Defence %d" % int(d.defence))
	if int(d.get("heal", 0)) > 0:
		out.append("Restores %d health" % int(d.heal))
	if fills(d):
		out.append("Fills %d of 100 hunger" % fills(d))
	if d.get("kind", "") == "weapon" and float(d.get("range", 0)) > 0:
		out.append("Reach %.1f m" % float(d.range))
	if d.get("element", "none") != "none":
		out.append(str(d.element).capitalize())
	return out


static func defence(items: Array) -> int:
	var n := 0
	for s: Dictionary in items:
		var d := GameData.item(s.def)
		if s.equipped and d.get("kind", "") == "armour" and d.get("slot", "") != "off":
			n += int(d.defence)
	return n
