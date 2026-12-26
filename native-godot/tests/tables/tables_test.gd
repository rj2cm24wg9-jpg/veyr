extends Node
## Loads every exported table, times a start from nothing, and checks the typed lookups and Zones.
##   godot --headless --path native-godot res://tests/tables/tables_test.tscn

const LIMIT_MS := 300.0

var _failed := 0
var _checks := 0


func _ready() -> void:
	var began: int = Time.get_ticks_usec()
	var fresh: Node = (load("res://scripts/core/game_data.gd") as GDScript).new()
	fresh.load_all()
	var took: float = float(Time.get_ticks_usec() - began) / 1000.0
	var index: Dictionary = fresh.table("index")
	print("loaded %d tables in %.1f ms" % [index.size(), took])
	_check(took < LIMIT_MS, "every table loads in under %d ms (%.1f)" % [int(LIMIT_MS), took])
	for name: String in index:
		var t: Variant = fresh._tables[name]
		_check((t is Dictionary or t is Array) and t.size() > 0, name + " has rows")
	fresh.free()

	_check(GameData.items.size() == int(index.items.rows), "items")
	_check(GameData.item(GameData.starter_items[0][0]).has("name"), "starter item")
	_check(GameData.recipe(GameData.rows("recipes")[0].id).size() > 0, "recipe by id")
	_check(GameData.npc("tanic").name == "Tanic", "npc")
	_check(GameData.quest("q_bell").name == "The Bell Rang", "quest")
	_check(int(GameData.foe("wolf").hp) == 34 and GameData.foe("wolf").attacks.size() == 2, "foe")
	_check(int(GameData.level_row(100).level) == 100 and int(GameData.level_row(999).level) == 100, "levels")
	_check(float(GameData.tuning("stamina", "dodge_cost")) > 0.0, "tuning")
	_check(GameData.level_xp.size() == 100 and GameData.walk_speed > 0.0 and GameData.load_limit > 0, "prototype fields")
	_check(GameData.story.has("wifeAt") and GameData.story.has("firstToll") and GameData.pad.size() > 10, "story and pad")

	_check(Zones.at(0.0) == "over" and Zones.at(699.0) == "over" and Zones.at(700.0) == "castle", "zone thresholds")
	for id: String in GameData.table("zones"):
		var parts: Array = Zones.split(Zones.world_x(id, 3.0))
		_check(parts[0] == id and is_equal_approx(parts[1], 3.0), "split and world_x agree for " + id)
	_check(Zones.is_cave("cave_heart") and not Zones.is_cave("over"), "is_cave")
	_check(Zones.portals_of("over").size() > 0 and Zones.portals_of("over", "realm").size() > 0, "portals_of")
	_check(Zones.stations_of("over").size() >= 3 and Zones.stations_of("nowhere").is_empty(), "stations_of")

	print("RESULT %s %d checks, %d failed" % ["PASS" if _failed == 0 else "FAIL", _checks, _failed])
	get_tree().quit(1 if _failed else 0)


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL ", what)
