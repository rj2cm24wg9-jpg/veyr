extends Suite
## A journey whose file cannot be opened for a moment is not a damaged one, and a save that fails is never kept quiet.

var _really := SaveGame.opener
var _shut: Array[String] = [] ## files that do not open
var _times := 0 ## how often they still refuse


func _refuse(files: Array[String], times := 1000000) -> void:
	_shut = files
	_times = times
	SaveGame.opener = func(p: String) -> FileAccess:
		if p in _shut and _times > 0:
			_times -= 1
			return null
		return _really.call(p)


func _allow() -> void:
	SaveGame.opener = _really


func _text(p: String) -> String:
	return FileAccess.get_file_as_string(p)


func _files() -> Array:
	return Array(DirAccess.get_files_at(SaveGame.folder)).filter(func(f: String) -> bool: return not f.ends_with(".tmp"))


## An older copy of 764 and the newest journey of 792.
func _two() -> void:
	_allow()
	SaveGame.write(1, {"xp": 764})
	SaveGame.write(1, {"xp": 792})
	SaveGame.read(1)


func test_a_short_refusal_is_waited_out() -> void:
	_two()
	_refuse([SaveGame.path(1)], 2)
	same(int(SaveGame.read(1).get("xp", 0)), 792, "the newest journey, not the older copy")
	same(SaveGame.told, "", "and there is nothing to tell")
	_refuse([SaveGame.path(1)], 1)
	same(SaveGame.write(1, {"xp": 800}), OK, "a save waits as well")
	_allow()
	same(int(SaveGame.read(1).xp), 800, "and is there")


func test_a_file_that_stays_shut_is_never_written_over() -> void:
	_two()
	_refuse([SaveGame.path(1)])
	same(SaveGame.read(1), {}, "the older copy is not taken for the journey")
	check(SaveGame.told.contains("could not be opened"), "the player is told: " + SaveGame.told)
	_allow() # it opens again, but whoever plays now did not begin from it
	check(SaveGame.write(1, {"xp": 0}) != OK and SaveGame.write(1, {"xp": 0}) != OK, "nothing is saved over it, also not the second time")
	same(int(SaveGame.read(1).get("xp", 0)), 792, "the next start has it all")
	same(SaveGame.write(1, {"xp": 793}), OK, "and saves again")


func test_both_files_shut_are_left_where_they_are() -> void:
	_two()
	var before := _files()
	_refuse([SaveGame.path(1), SaveGame.path(1) + ".bak"])
	same(SaveGame.read(1), {}, "nothing to load")
	same(_files(), before, "nothing is set aside")
	check(SaveGame.write(1, {"xp": 0}) != OK, "nor written")
	_allow()
	same(int(SaveGame.read(1).get("xp", 0)), 792, "the next start has it all")


func test_the_only_good_copy_is_shut() -> void:
	_two()
	var f := FileAccess.open(SaveGame.path(1), FileAccess.WRITE)
	f.store_string("half a jour")
	f.close()
	_refuse([SaveGame.path(1) + ".bak"])
	same(SaveGame.read(1), {}, "nothing to load yet")
	check(SaveGame.write(1, {"xp": 0}) != OK, "nothing is written")
	_allow()
	same(int(SaveGame.read(1).get("xp", 0)), 764, "the copy is still there")


func test_a_save_changes_nothing_while_the_old_one_is_shut() -> void:
	_two()
	_refuse([SaveGame.path(1)])
	check(SaveGame.write(1, {"xp": 800}) != OK, "it says that it failed")
	_allow()
	check(_text(SaveGame.path(1)).contains("792") and _text(SaveGame.path(1) + ".bak").contains("764"), "both files are as they were")
	same(_files().size(), 2, "and nothing was set aside")
	same(SaveGame.write(1, {"xp": 801}), OK, "the next save goes through")
	same(int(SaveGame.read(1).xp), 801, "with the newest journey")


func test_starting_again_is_the_way_out_when_it_never_opens() -> void:
	_two()
	_refuse([SaveGame.path(1), SaveGame.path(1) + ".bak"])
	SaveGame.read(1)
	same(SaveGame.set_aside(1), OK, "the player asks for a new journey")
	same(_files().filter(func(n: String) -> bool: return n.contains("set_aside")).size(), 2, "both files are kept beside it")
	same(SaveGame.write(1, {"xp": 5}), OK, "and the new journey is saved")
	_allow()
	same(int(SaveGame.read(1).xp), 5, "it is there")


## The same for the journeys the village keeps now: an older copy of 764 and the newest of 792.
func _two_of_ours() -> void:
	_allow()
	Game._write(Game.path(0), {"version": 1, "xp": 764})
	Game._write(Game.path(0), {"version": 1, "xp": 792})


func _ours_stand() -> bool:
	return _text(Game.path(0)).contains("792") and _text(Game.path(0) + ".bak").contains("764")


func test_the_villages_journeys_too() -> void:
	_two_of_ours()
	_refuse([Game.path(0)], 2)
	same(Game.state_of(0), &"good", "a short refusal is waited out")
	_refuse([Game.path(0)])
	same(Game.state_of(0), &"shut", "one that stays is not damage, and the older copy is not taken for the journey")
	same(Game._write(Game.path(0), {"version": 1, "xp": 800}), ERR_FILE_CANT_OPEN, "nor is it written over")
	_allow()
	check(_ours_stand(), "both files are as they were")
	same(Game._write(Game.path(0), {"version": 1, "xp": 801}), OK, "the next save goes through")


## In the running game: the autosave fails, the player reads it on the screen, and reads when it works again.
func test_a_failing_autosave_is_told() -> void:
	_clear()
	Main.saving = true
	var m := await start()
	var line: Label = m.hud._line
	_refuse([Game.path(0)])
	m._since_save = Main.AUTOSAVE + 1.0
	await _written(m)
	check(line.text.contains("could not be saved"), "it is said: " + line.text)
	check(m._since_save > Main.AUTOSAVE - Main.SAVE_AGAIN - 1.0, "and tried again before long")
	m.hud.say("Something else")
	m._since_save = Main.AUTOSAVE + 1.0
	await _written(m)
	same(line.text, "Something else", "and not again at every try")
	_allow()
	m._since_save = Main.AUTOSAVE + 1.0
	await _written(m)
	Main.saving = false
	Engine.max_fps = 0
	check(line.text.contains("saved again"), "and that it works again: " + line.text)
	await stop(m)


func _written(_m: Main) -> void:
	await frames(2)
	for i in 300:
		if Game._saving < 0:
			break
		OS.delay_msec(2)
		await frames(1)
	await frames(1)


func _clear() -> void:
	_allow()
	for at: String in [Game.folder, SaveGame.folder]:
		for f in DirAccess.get_files_at(at):
			DirAccess.remove_absolute(at.path_join(f))


## In the running game: the journey does not open at the start. Nothing of it is lost, and "Start again" works.
func test_a_start_with_the_journey_shut() -> void:
	_clear()
	_two_of_ours()
	_refuse([Game.path(0)])
	Main.saving = true
	var m := await start()
	check(m._news.contains("could not be opened"), "the player is told")
	m._since_save = Main.AUTOSAVE + 1.0
	await _written(m)
	check(m.save() != OK and _ours_stand(), "both files are as they were")
	m._begin_again()
	Main.saving = false
	Engine.max_fps = 0
	var aside := Array(DirAccess.get_files_at(Game.folder)).filter(func(n: String) -> bool: return n.contains("set_aside"))
	same(aside.size(), 2, "Start again sets them aside")
	_allow()
	Game.save(true)
	same([Game.written, Game.state_of(0)], [OK, &"good"], "and the new journey is saved")
	await stop(m)


## The journey of a package from before does not open: no new one may take its place in the folder of today.
func test_a_start_with_the_old_journey_shut() -> void:
	_clear()
	_two()
	_refuse([SaveGame.path(1)])
	Main.saving = true
	var m := await start()
	check(m._news.contains("could not be opened"), "the player is told")
	check(m.save() != OK and Game.state_of(0) == &"empty", "and nothing is kept that would hide it the next time")
	await stop(m)
	_allow()
	same(int(SaveGame.read(1).get("xp", 0)), 792, "the next start has it all")
	Main.saving = false
	Engine.max_fps = 0


func _put(p: String, text: String) -> void:
	var f := FileAccess.open(p, FileAccess.WRITE)
	f.store_string(text)
	f.close()


## Killed between the two renames: the old save is the copy already, the new one still has its working name.
func test_a_save_cut_off_at_the_last_moment_is_finished() -> void:
	_two()
	_put(SaveGame.path(1) + ".tmp", '{"version": 1, "xp": 800}')
	DirAccess.rename_absolute(SaveGame.path(1), SaveGame.path(1) + ".bak")
	same(int(SaveGame.read(1).get("xp", 0)), 800, "the newest journey, not the copy")
	same(SaveGame.told, "", "nothing was lost, so nothing is told")
	same(SaveGame.write(1, {"xp": 801}), OK, "it goes on")
	same(int(SaveGame.read(1).xp), 801, "from there")
	DirAccess.remove_absolute(SaveGame.path(1))
	_put(SaveGame.path(1) + ".tmp", '{"version": 1, "x')
	check(int(SaveGame.read(1).get("xp", 0)) > 0 and SaveGame.told.contains("last good copy"), "half a new one is no save: the copy is, and that is said")


## A leftover of a save that failed is no journey while the real one is there, nor after a new one was begun.
func test_a_leftover_never_comes_back() -> void:
	_two()
	_put(SaveGame.path(1) + ".tmp", '{"version": 1, "xp": 5}')
	same(int(SaveGame.read(1).get("xp", 0)), 792, "the save counts")
	same(SaveGame.set_aside(1), OK, "a new journey")
	same(SaveGame.read(1), {}, "and then a crash before its first save: neither the copy nor the leftover comes back")


func test_begin_again_is_saved_at_once() -> void:
	_clear()
	_two_of_ours()
	Main.saving = true
	var m := await start()
	m._begin_again()
	Game._finish_writing()
	var d := Game._parse(Game.path(0))
	Main.saving = false
	Engine.max_fps = 0
	var xp: Array = d.get("characters", {}).values().map(func(c: Dictionary) -> int: return int(c.xp))
	same(xp, [0], "the new journey is on the disk before anything else can happen")
	await stop(m)


## Killed between the two renames, and a leftover of a save that failed: the same for the journeys of today.
func test_a_journey_cut_off_at_the_last_moment_is_finished() -> void:
	_clear()
	_two_of_ours()
	var newest := _text(Game.path(0))
	DirAccess.rename_absolute(Game.path(0), Game.path(0) + ".tmp")
	check(not Game.journeys()[0].is_empty(), "the title shows it")
	same(Game.state_of(0), &"good", "the newest journey, not the copy")
	same(_text(Game.path(0)), newest, "and it has its name again")
	_put(Game.path(0) + ".tmp", '{"version": 1, "x')
	same([Game.state_of(0), _text(Game.path(0))], [&"good", newest], "a leftover is no journey while the real one is there")
	same(Game.set_aside(0), OK, "a new journey")
	same(Game.state_of(0), &"empty", "neither the copy nor the leftover comes back")


## Closed while lying dead: what was earned is kept, and the hero wakes in the village.
func test_closing_while_dead_keeps_the_journey() -> void:
	_clear()
	Main.saving = true
	var m := await start()
	JourneyAid.learn(77)
	m.player.global_position = m.player.home + Vector3(6, 0, 0)
	m.player.hurt(9999.0, m.player.global_position + Vector3(0, 0, 1))
	check(m.player.hp <= 0.0, "dead")
	m._notification(NOTIFICATION_WM_CLOSE_REQUEST)
	Game._notification(NOTIFICATION_WM_CLOSE_REQUEST)
	await stop(m)
	m = await start()
	Main.saving = false
	Engine.max_fps = 0
	same(m.player.progress.xp, 77, "what was earned is kept")
	check(m.player.hp > 50.0 and m.player.global_position.distance_to(m.player.home) < 2.0, "up again in the village")
	await stop(m)


## Something in the file that is not what it should be costs that one thing, never the start or the rest of the journey.
func test_a_spoiled_part_costs_only_itself() -> void:
	_clear()
	SaveGame.write(1, {"player": {"pos": null, "yaw": null, "hp": "x", "first": null, "bag": null,
		"progress": {"xp": 55, "crowns": null, "flags": null, "sb": 3, "marks": null, "follow": null}}, "dig": null})
	Main.saving = true
	var m := await start()
	Main.saving = false
	Engine.max_fps = 0
	same(m.player.progress.xp, 55, "what can be read is there")
	check(m.player.global_position.distance_to(m.player.home) < 2.0 and m.player.hp > 0.0, "the hero stands in the village")
	await stop(m)
	_clear()
	SaveGame.write(1, {"player": {"pos": [null, 1, 2], "progress": {"xp": 56}}})
	Main.saving = true
	m = await start()
	Main.saving = false
	Engine.max_fps = 0
	same(m.player.progress.xp, 56, "nor does half a place")
	await stop(m)
	_clear()


## Where the browser game sets down whoever is new: on the south road, the village before them.
func test_a_new_journey_opens_on_the_south_road() -> void:
	var m := await start()
	var opens: Dictionary = GameData.table("layout").layout.SPAWN
	near(Zones.web(m.player.global_position).distance_to(Vector2(opens.x, opens.z)), 0.0, 0.3, "at the web's own place")
	near(absf(angle_difference(m.player.yaw, float(opens.yaw) + Zones.turn())), 0.0, 0.01, "looking up the road")
	m.player.revive()
	near(m.player.global_position.distance_to(m.player.home), 0.0, 0.3, "whoever fell wakes at the bedroll")
	await stop(m)
