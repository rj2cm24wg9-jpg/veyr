extends Suite
## The two lists in main.gd, and that every script of the game compiles.


func test_every_system_loads() -> void:
	same(Main.absent(Main.SYSTEMS), [] as Array[String], "systems that do not load")
	var lost: Array[String] = ["res://scripts/nowhere/nothing.gd"]
	same(Main.absent(lost), lost, "a path that leads nowhere is found out")
	var here: Array[String] = ["res://scripts/core/tick.gd"]
	same(Main.absent(here), [] as Array[String], "and one that leads somewhere is not")


## Reported one by one, so that nobody takes the game for whole. A row whose script has come fails until it is wired in.
func test_what_is_not_here_yet_is_said() -> void:
	for line in Main.missing():
		print("MISSING ", line)
	same(Main.missing().size(), Main.NOT_YET.size(), "a line for each")
	for id: String in Main.NOT_YET:
		var row: Dictionary = Main.NOT_YET[id]
		check(row.ticket.begins_with("GB-GODOT-") and row.lane in range(1, 7), id + " has a ticket and a lane")
		check(not ResourceLoader.exists(row.path), "%s has come: put %s to work and take its row out of NOT_YET" % [id, row.path])
		check(not Main.SYSTEMS.has(row.path), id + " is on one list only")
		check(row.has("says") == GameData.pad.has(id), id + ": a button that leads nowhere says so")


func test_the_game_starts_without_them() -> void:
	var m := await start()
	same(m.systems.size(), Main.SYSTEMS.size(), "every system is made")
	check(m.player.is_inside_tree() and m.player.controls, "the hero stands in Hearthfen and can be moved")
	for id: String in Main.NOT_YET:
		if Main.NOT_YET[id].has("says"):
			m._on_action(id, true)
			check(m.hud._line.text.begins_with(Main.NOT_YET[id].says), "%s: \"%s\"" % [id, m.hud._line.text])
	await stop(m)


func test_every_script_compiles() -> void:
	var all := _scripts("res://scripts") + _scripts("res://tests")
	print("%d scripts read" % all.size())
	check(all.has("res://scripts/main.gd") and all.has("res://scripts/hero/hero.gd") and all.has("res://tests/suite.gd"), "the game's and the tests' own are among them")
	same(Main.absent(all), [] as Array[String], "scripts that do not compile")


func _scripts(folder: String) -> Array[String]:
	var out: Array[String] = []
	for f in ResourceLoader.list_directory(folder):
		if f.ends_with("/"):
			out.append_array(_scripts(folder.path_join(f.trim_suffix("/"))))
		elif f.ends_with(".gd"):
			out.append(folder.path_join(f))
	return out
