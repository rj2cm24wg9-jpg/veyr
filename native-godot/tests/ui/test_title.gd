extends Suite
## The title, by controller alone: a new journey with a name, going on with it, another beside it, and what does not open.
##   godot --headless --fixed-fps 60 --path native-godot res://tests/one_suite.tscn -- tests/ui/test_title.gd

## The same page, which only says that it would go.
class Here extends Title:
	var went := false
	func _go() -> void:
		went = true


func title() -> Here:
	Game.keeps = true
	var t := Here.new()
	add_child(t)
	await frames(3)
	return t


func shut(t: Here) -> void:
	t.queue_free()
	await frames(2)


func rows(t: Here) -> Array:
	return MenuFocus.buttons(t._list).map(func(b: Button) -> String:
		return b.text + (": " + (b.get_child(0) as Label).text if b.get_child_count() else ""))


func write(name_: String) -> void:
	for c in name_:
		var e := InputEventKey.new()
		e.unicode = c.unicode_at(0)
		e.keycode = OS.find_keycode_from_string(c.to_upper())
		e.pressed = true
		Input.parse_input_event(e)
		await frames(1)


## The land as the title's choice opens it, saved and put away again: who woke there.
func wakes(t: Here) -> String:
	check(t.went, "the way is open")
	await shut(t)
	Main.saving = true
	var m := await start()
	var who: String = Game.sheet.get("name", "")
	same(m.save(), OK, "it is saved")
	await stop(m)
	Main.saving = false
	Engine.max_fps = 0
	return who


func test_a_new_journey_and_going_on() -> void:
	var t := await title()
	same(rows(t), ["New journey", "Settings", "Leave the game"], "nothing to go on with yet")
	await tap(JOY_BUTTON_A)
	same(t.page, "name", "A asks for a name")
	await tap(JOY_BUTTON_START)
	check(not t.went and t._about.text.contains("name"), "and wants one")
	await tap(JOY_BUTTON_B)
	same(t.page, "main", "B goes back")
	await tap(JOY_BUTTON_A)
	(t._list.get_child(0) as PadBoard).text = "Wren"
	await tap(JOY_BUTTON_START)
	await frames(4)
	same(await wakes(t), "Wren", "she wakes in Hearthfen")
	t = await title()
	check(rows(t)[0] == "Continue: Wren, level 1" and rows(t)[1] == "Journeys", "and is there the next time: %s" % [rows(t)])
	await tap(JOY_BUTTON_DPAD_DOWN)
	await tap(JOY_BUTTON_A)
	same(t.page, "places", "the four places")
	same([rows(t).size(), rows(t)[1]], [Game.SLOTS, "New journey: Empty"], "one of them taken")
	await tap(JOY_BUTTON_DPAD_DOWN)
	await tap(JOY_BUTTON_A)
	(t._list.get_child(0) as PadBoard).text = "Ash"
	await tap(JOY_BUTTON_START)
	await frames(4)
	same([Main.slot, await wakes(t)], [1, "Ash"], "somebody else wakes in the second")
	same([Game.state_of(0), Game.state_of(1)], [&"good", &"good"], "and both are kept")
	t = await title()
	check(rows(t)[0].begins_with("Continue: Ash"), "the last one played goes on")
	t.open("places")
	await tap(JOY_BUTTON_A)
	await frames(4)
	same([Main.slot, await wakes(t)], [0, "Wren"], "and the first is still there")
	Main.slot = 0


func test_what_cannot_be_opened_says_so() -> void:
	DirAccess.make_dir_recursive_absolute(SAVES)
	var f := FileAccess.open(Game.path(1), FileAccess.WRITE)
	f.store_string('{"format": 999, "version": 999, "v": 999}')
	f.close()
	var was := FileAccess.get_file_as_string(Game.path(1))
	var t := await title()
	t.open("places")
	print("     ", rows(t), " ", Game.state_of(1))
	check(not rows(t)[1].begins_with("New journey"), "it is not offered as empty")
	await shut(t)
	same(FileAccess.get_file_as_string(Game.path(1)), was, "and is not touched")


func test_a_journey_from_before_goes_on() -> void:
	SaveGame.write(OldJourney.SLOT, {"player": {"progress": {"xp": 792}}})
	var t := await title()
	same(rows(t)[0], "Continue", "it can be gone on with")
	t.open("places")
	check(rows(t)[0] == "The journey from before", "and stands in the first place: %s" % [rows(t)])
	await shut(t)


func test_the_settings_open_and_close() -> void:
	var t := await title()
	await tap(JOY_BUTTON_DPAD_DOWN)
	await tap(JOY_BUTTON_A)
	same(t.page, "options", "the settings")
	check(get_viewport().gui_get_focus_owner() is Button, "with something lit")
	for i in 3: # up from the first row is the last, and the ends of a long page stay in sight
		await tap(JOY_BUTTON_DPAD_UP)
		var seen := Ui.safe_rect(t._face.size)
		var box := get_viewport().gui_get_focus_owner().get_global_rect()
		check(seen.encloses(box) and seen.encloses(t._legend.get_global_rect()), "in the safe area: %s and %s in %s" % [box, t._legend.get_global_rect(), seen])
	await tap(JOY_BUTTON_B)
	same(t.page, "main", "and back")
	await shut(t)
