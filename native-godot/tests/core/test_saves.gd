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


## In the running game: the autosave fails, the player reads it on the screen, and reads when it works again.
func test_a_failing_autosave_is_told() -> void:
	var m := await start()
	var line: Label = m.hud._line
	SaveGame.read(1)
	SaveGame.write(1, m.snapshot())
	_refuse([SaveGame.path(1)])
	Main.saving = true
	m._since_save = Main.AUTOSAVE + 1.0
	await frames(2)
	check(line.text.contains("could not be saved"), "it is said: " + line.text)
	m.hud.say("Something else")
	m._since_save = Main.AUTOSAVE + 1.0
	await frames(2)
	same(line.text, "Something else", "and not again at every try")
	_allow()
	m._since_save = Main.AUTOSAVE + 1.0
	await frames(2)
	Main.saving = false
	Engine.max_fps = 0
	check(line.text.contains("saved again"), "and that it works again: " + line.text)
	await stop(m)


## In the running game: the journey does not open at the start. Nothing of it is lost, and "Start again" works.
func test_a_start_with_the_journey_shut() -> void:
	_two()
	_refuse([SaveGame.path(1)])
	Main.saving = true
	var m := await start()
	check(SaveGame.told.contains("could not be opened"), "the player is told")
	m._since_save = Main.AUTOSAVE + 1.0
	await frames(2)
	check(_text(SaveGame.path(1)).contains("792") and _text(SaveGame.path(1) + ".bak").contains("764"), "both files are as they were")
	m._begin_again()
	Main.saving = false
	Engine.max_fps = 0
	same(_files().filter(func(n: String) -> bool: return n.contains("set_aside")).size(), 2, "Start again sets them aside")
	_allow()
	same(SaveGame.write(1, m.snapshot()), OK, "and the new journey is saved")
	await stop(m)
