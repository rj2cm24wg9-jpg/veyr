class_name Growth
## What a character has earned, as numbers a fight uses: level, Talents, Marks and the Techniques held in focus.
## Ported from web/src/game/data/{progression,talents,marks,disciplines}.ts. Made anew when the sheet changes.

const TECH_KEYS := ["bloodrush", "reaping", "shockguard", "laststand", "cinderstep", "kindled", "slipstream", "glint"]

var level := 1
var row: Dictionary = {}
var power := 1.0
var stamina := 100.0
var health := 0.0
var damage := 1.0
var crit := 0.05
var opening := 1.0
var block_cost := 1.0
var riposte := 0.0
var ember := 1.0
var mana := 0.0
var wildfire := 0.0
var regen := 1.0
var roll_cost := 1.0
var kill_heal := 0.0
## Mark effects: vsBeast, vsUndead, vsMen, vsToys, parry, roll, guard, heavy, draught, sprint, ember, forage, bow.
var marks: Dictionary = {}
## Mark id -> {count, rank}.
var ranks: Dictionary = {}
var focus: Dictionary = {}

static var _side: Dictionary = {}


static func of(sheet: Dictionary, codex: Dictionary) -> Growth:
	var g := Growth.new()
	var rows: Array = GameData.rows("levels")
	g.level = clampi(sheet.get("level", 1), 1, rows.size())
	g.row = rows[g.level - 1]
	var t: Dictionary = sheet.get("talents", {})
	var r := func(id: String) -> float: return float(t.get(id, 0))
	g.power = g.row["power"]
	g.stamina = float(g.row["maxStam"]) + 10.0 * r.call("fleet")
	g.health = 12.0 * r.call("hardy")
	g.damage = 1.0 + 0.05 * r.call("edge")
	g.crit = 0.05 + 0.05 * r.call("eye")
	g.opening = 1.0 + 0.15 * r.call("exec")
	g.block_cost = 1.0 - 0.15 * r.call("bulwark")
	g.riposte = 0.4 * r.call("riposte")
	g.mana = 8.0 * r.call("breath")
	g.wildfire = 1.2 * r.call("wild")
	g.regen = 1.0 + 0.08 * r.call("fleet")
	g.roll_cost = 1.0 - 0.15 * r.call("feet")
	g.kill_heal = 4.0 * r.call("wind")
	g._read_marks(sheet.get("marks", {}))
	g.ember = (1.0 + 0.2 * r.call("kindle")) * (1.0 + g.mark("ember"))
	for id: String in codex.get("fo", []):
		if g.focus.size() < int(g.row["focus_slots"]) and g.opened(id):
			g.focus[id] = true
	return g


func mark(effect: String) -> float:
	return marks.get(effect, 0.0)


func has(technique: String) -> bool:
	return focus.has(technique)


## Whether the March has opened a Technique to this character.
func opened(technique: String) -> bool:
	var t: Dictionary = GameData.table("techniques").get(technique, {})
	return not t.is_empty() and level >= int(t["level"]) and int(ranks.get(t["mark"], {}).get("rank", 0)) >= int(t["rank"])


func _read_marks(m: Dictionary) -> void:
	var kills: Dictionary = m.get("k", {})
	for d: Dictionary in GameData.table("mark_rules")["marks"]["MARKS"]:
		var n := 0
		if d["src"] is Dictionary:
			for kind: String in d["src"]["kills"]:
				n += int(kills.get(kind, 0))
		elif d["src"] == "bosses":
			for kind: String in kills:
				n += 1 if kind.begins_with("boss_") else 0
		elif d["src"] == "zones":
			n = (m.get("z", []) as Array).size()
		else:
			n = int(m.get(d["src"], 0))
		var rank := 0
		for at: float in d["at"]:
			rank += 1 if n >= at else 0
		ranks[d["id"]] = {"count": n, "rank": rank}
		if rank:
			marks[d["effect"]] = float(d["give"][rank - 1])


## How much harder a blow lands on this kind of foe.
func versus(kind: String) -> float:
	if _side.is_empty():
		var rules: Dictionary = GameData.table("mark_rules")["marks"]
		for pair: Array in [["BEAST_KINDS", "vsBeast"], ["UNDEAD_KINDS", "vsUndead"], ["MEN_KINDS", "vsMen"], ["TOY_KINDS", "vsToys"]]:
			for k: String in rules[pair[0]]:
				if not _side.has(k):
					_side[k] = pair[1]
	return mark(_side.get(kind, ""))
