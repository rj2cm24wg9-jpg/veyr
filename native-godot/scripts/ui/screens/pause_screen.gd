extends MenuScreen
## The game stopped: go on, save, settings, start again, or leave for the title.

var _why := Ui.para("", Ui.HEAD, Ui.AMBER)
var _who := Ui.words("", Ui.TITLE, Ui.GOLD, Ui.SERIF)
var _where := Ui.para("", Ui.BODY, Ui.DUST)
var _going := false


func _init() -> void:
	title = "Menu"
	var row := Ui.row(40)
	add_child(row)
	Ui.fill(row)
	var left := Ui.column(8)
	left.custom_minimum_size.x = 420
	row.add_child(left)
	for b: Array in [["Return to the game", func() -> void: menus.close()], ["Save", _save], ["Settings", func() -> void: menus.open("settings")],
			["Credits", func() -> void: menus.open("credits")], ["Start again", _again], ["Leave to title", _leave]]:
		var made := Ui.button(b[0], b[1])
		made.custom_minimum_size.y = 50
		made.add_theme_font_size_override("font_size", Ui.HEAD)
		left.add_child(made)
	var right := Ui.column(10)
	right.size_flags_horizontal = SIZE_EXPAND_FILL
	row.add_child(right)
	right.add_child(_who)
	right.add_child(_where)
	right.add_child(_why)


func open(args: Dictionary) -> void:
	_who.text = str(Game.view.get("name", ""))
	_where.text = "Level %d.  Day %d.  %s" % [Game.level(), Game.day, "The world goes on while you are in here." if Game.online else "The world waits while you are in here."]
	_why.text = "The controller was lost. Turn it on again to carry on." if args.get("why", "") == "controller" else ""


func _main() -> Main:
	return menus.get_parent() as Main


func _save() -> void:
	var m := _main()
	if m and m.save() == OK:
		Game.say("Saved.", "good")
	else:
		Game.say("That save belongs to a newer version of the game, or could not be written. Nothing was changed.", "bad", 6.0)


func _again() -> void:
	menus.open("confirm", {"title": "Start again?", "text": "Your journey so far is set aside, not deleted, and a new one begins here with the same name and face.", "yes": "Start again", "act": func() -> void:
		Main.newcomer = {"name": Game.view.get("name", "Wanderer"), "look": Game.view.get("look", {})}
		if not _main().begin_again():
			menus.back()
			Game.say("The last journey could not be set aside, so nothing was changed.", "bad", 6.0)})


func _leave() -> void:
	menus.open("confirm", {"title": "Leave to title?", "text": "Your journey is saved first.", "yes": "Save and leave", "act": func() -> void:
		if _going:
			return
		if Main.saving and Game.hero.hp > 0.0 and _main().save() != OK:
			menus.back()
			Game.say("The save could not be written, so you have not left.", "bad", 6.0)
			return
		_going = true
		menus.close()
		Passage.to(get_tree(), "res://scenes/title.tscn", "")})
