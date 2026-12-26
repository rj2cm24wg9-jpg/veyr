class_name Outfit
## What the hero wears and holds, as numbers a fight uses. Made anew when the bag changes, so that no blow looks through
## the bag.

var weapon: Dictionary = {}
var weapon_mod := ""
var off: Dictionary = {}
var shield := false
var defence := 0.0
var cut := 0.0
var regen := 1.0
var worn: Array[Dictionary] = []
var loads := 0
## Set name -> pieces worn.
var sets: Dictionary = {}


static func of(bag: Array) -> Outfit:
	var o := Outfit.new()
	o.weapon = GameData.item("wpn_fists")
	var mods: Dictionary = GameData.table("modifiers")
	for s: Dictionary in bag:
		var d := GameData.item(s["def"])
		if d.get("kind", "") == "mat":
			o.loads += int(s["count"])
		if not s.get("equipped", false) or d.is_empty():
			continue
		o.worn.append(d)
		var mod: Dictionary = mods.get(str(s.get("mod", "")), {})
		o.regen += float(mod.get("regen", 0.0))
		o.defence += float(mod.get("def", 0.0))
		match d["slot"]:
			"main":
				o.weapon = d
				o.weapon_mod = str(s.get("mod", ""))
			"off":
				o.off = d
				o.shield = int(d["defence"]) > 0
		if d["kind"] == "armour" and d["slot"] != "off":
			o.defence += float(d["defence"])
		if d.get("set", "") is String and d.get("set", "") != "":
			o.sets[d["set"]] = int(o.sets.get(d["set"], 0)) + 1
	o.cut = o.defence / (o.defence + 60.0) if o.defence > 0.0 else 0.0
	return o


func family() -> String:
	return weapon.get("family", "fists")


func modifier(what: String) -> float:
	return float(GameData.table("modifiers").get(weapon_mod, {}).get(what, 0.0))


func whole_set(id: String) -> bool:
	return int(sets.get(id, 0)) >= int(GameData.table("set_bonus").get(id, {}).get("pieces", 5))


func wears(id: String) -> bool:
	return worn.any(func(d: Dictionary) -> bool: return d["id"] == id)
