extends Node
## Autoload. The shared tables: data/<name>.json, written from web/src by tools/export_data.mjs (same ids as the live
## game; data/index.json lists them) and data/native_data.json, which is kept by hand. JSON numbers arrive as floats.

const DIR := "res://data/"

var items: Dictionary = {}
var ores: Dictionary = {}
var bosses: Dictionary = {}
var boss_order: Array[String] = []
var foes: Dictionary = {}
var story: Dictionary = {}
var pad: Dictionary = {}
var pad_defaults: Dictionary = {}
var level_xp: Array = []
var starter_items: Array = []
var walk_speed: float = 4.2
var sprint_speed: float = 6.4
var load_limit: int = 40
var heal_cap: int = 4
var reach: float = 3.0

## name -> parsed table, filled the first time a table is asked for and kept.
var _tables: Dictionary = {}


func _init() -> void:
	var native: Dictionary = _read(DIR + "native_data.json")
	items = table("items")
	ores = table("ores")
	bosses = table("bosses").duplicate(true)
	bosses.merge(native.bosses)
	boss_order.assign(native.bossOrder)
	# the prototype's two foes keep their hand-kept shape; every shipped kind is in table("foes")
	foes = native.foes
	var peck: Dictionary = table("boss_fights").cookieFight.cookiePeck
	foes.cookie.hp = bosses.cookie.hp
	foes.cookie.xp = bosses.cookie.xp
	foes.cookie.attack.merge({"tell": peck.tell, "size": peck.reach, "half": peck.half}, true)
	foes.bram.hp = bosses.bram.hp
	foes.bram.xp = bosses.bram.xp
	# a boss's own goblins: the same foe, and nobody is paid for them (web/src/game/play/mobs.ts summoned)
	foes.called = (foes.goblin as Dictionary).duplicate()
	foes.called.xp = 0
	# the night director's kinds (data/night_spawns.json), folded from the web foe table itself so their
	# numbers cannot drift: hp, run, aggro, leash, radius, height and xp as shipped, and the first of
	# their blows as the one honest blow SliceFoe fights with (the rest of their moves are foe_tricks')
	for slot: Dictionary in rows("night_spawns"):
		if foes.has(slot.kind):
			continue
		var shipped: Dictionary = table("foes")[slot.kind]
		var blow: Dictionary = shipped.attacks[0]
		var reach := 0.0 # the furthest any of its blows can be chosen from (web pickAttack eligibility)
		var web: Dictionary = {}
		for a: Dictionary in shipped.attacks:
			reach = maxf(reach, float(a.range))
			if a.name == "web":
				web = _fold_attack(a)
		foes[slot.kind] = {
			"hp": shipped.hp, "speed": shipped.speed, "run": shipped.run, "aggro": shipped.aggro,
			"leash": shipped.leash, "keep": shipped.get("keep", 0), "reach": reach,
			"radius": shipped.radius, "height": shipped.height, "xp": shipped.xp,
			"family": shipped.get("family", ""), "trait": shipped.get("trait", ""),
			"attack": _fold_attack(blow), "web": web,
		}
	story = table("second_bell")
	# the shipping buttons, and those only this game has
	pad = table("pad_actions").duplicate()
	pad.merge(native.pad)
	pad_defaults = table("pad").pad.PAD_DEFAULTS
	for row: Dictionary in rows("levels"):
		level_xp.append(row.xp)
	starter_items = native.starterItems
	var rules: Dictionary = table("rules")
	walk_speed = rules.content.SPEEDS.walk
	sprint_speed = rules.content.SPEEDS.sprint
	load_limit = int(rules.rules.LOAD_LIMIT)
	heal_cap = int(rules.rules.HEAL_CAP)
	reach = table("world_rules").mining.SEAM_REACH


## One shipped blow in the shape SliceFoe fights with, numbers as exported.
static func _fold_attack(blow: Dictionary) -> Dictionary:
	return {"name": blow.name, "range": blow.range, "min": blow.get("min", 0),
		"tell": blow.tell, "active": blow.active, "target": blow.get("target", false),
		"recover": blow.recover, "half": blow.half, "size": blow.size, "dmg": blow.dmg,
		"cooldown": blow.cooldown}


## A table keyed by id (or by name). Shared, so read it, never write into it.
func table(name: String) -> Dictionary:
	var found: Variant = _tables.get(name)
	if found == null:
		found = _load(name)
	assert(found is Dictionary, name + " is a list: use rows()")
	return found


## A table that is a list in the web game: spawns, seams, levels, portals and the like.
func rows(name: String) -> Array:
	var found: Variant = _tables.get(name)
	if found == null:
		found = _load(name)
	assert(found is Array, name + " is keyed: use table()")
	return found


## Every table named in data/index.json, read now, so none is read during play.
func load_all() -> void:
	for name: String in table("index"):
		if not _tables.has(name):
			_load(name)


func item(id: String) -> Dictionary:
	return items.get(id, {})


func item_description(id: String) -> String:
	return table("item_descriptions").get(id, "")


func recipe(id: String) -> Dictionary:
	return _by_id("recipes", id)


func shop(id: String) -> Dictionary:
	return _by_id("shops", id)


func npc(id: String) -> Dictionary:
	return table("npcs").get(id, {})


func quest(id: String) -> Dictionary:
	return table("quests").get(id, {})


## Every field of the web's MOBS row, with xp, profile, poise and matter folded in.
func foe(kind: String) -> Dictionary:
	return table("foes").get(kind, {})


## Level 1 to the cap: level, xp, maxHp, maxStam, power, mana (as progression.statsFor spells them), talent_points, focus_slots.
func level_row(level: int) -> Dictionary:
	var all: Array = rows("levels")
	return all[clampi(level, 1, all.size()) - 1]


## A number the web writes inline, by the group and name it has in the "tuning" table.
func tuning(group: String, name: String) -> Variant:
	return table("tuning")[group][name]


## id -> row for tables the web keeps as a list.
func _by_id(name: String, id: String) -> Dictionary:
	var key: String = name + "#id"
	var index: Variant = _tables.get(key)
	if index == null:
		var all: Variant = _tables.get(name)
		if all == null:
			all = _load(name)
		var made: Dictionary = {}
		if all is Dictionary:
			made = all
		else:
			for row: Dictionary in all:
				made[row.id] = row
		_tables[key] = made
		index = made
	return index.get(id, {})


func _load(name: String) -> Variant:
	var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(DIR + name + ".json"))
	assert(parsed != null, "cannot read " + DIR + name + ".json")
	_tables[name] = parsed
	return parsed


## The web map (+x, +z north) turned half way round, so north is Godot's -Z and left stays left.
## Only the first prototype village uses this; the shared convention is the web's positions unchanged (see Zones).
static func from_web(x: float, z: float) -> Vector3:
	return Vector3(-x, 0.0, -z)


static func _read(path: String) -> Dictionary:
	var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
	assert(parsed is Dictionary, "cannot read " + path)
	return parsed
