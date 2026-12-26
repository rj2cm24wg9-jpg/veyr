class_name Title
extends CanvasLayer
## What the game opens on, and what it goes back to: the browser game's title (web/src/App.tsx), go on with a journey, one of
## four places to keep one in, a name for a new one, the settings. It opens nothing itself: it says to Main which, and goes.

const VILLAGE := "res://scenes/main.tscn"
const LONGEST_NAME := 18 ## as in the browser game's own page for it
const WIDE := 640.0
const TALL := 380.0 ## of a page, letters and all

var page := ""
var _face: Control
var _name: Label
var _line: Label
var _about: Label
var _list: VBoxContainer
var _scroll: ScrollContainer
var _legend: HBoxContainer
var _panel: PanelContainer
var _repeat := MenuRepeat.new()
var _place := 0
var _cards: Array[Dictionary] = []


func _ready() -> void:
	# only now: a scene that is opened and never shown would leave them behind
	_face = Control.new()
	_name = Label.new()
	_line = Label.new()
	_about = Label.new()
	_list = VBoxContainer.new()
	_scroll = ScrollContainer.new()
	_legend = HBoxContainer.new()
	_panel = PanelContainer.new()
	Settings.apply_sound()
	Pad.release_all()
	Pad.menu = true
	if DisplayServer.get_name() != "headless":
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	_face.set_anchors_preset(Control.PRESET_FULL_RECT)
	_face.theme = Ui.theme()
	_face.draw.connect(Curtain.paint.bind(_face))
	add_child(_face)
	var middle := VBoxContainer.new()
	middle.set_anchors_preset(Control.PRESET_FULL_RECT)
	middle.alignment = BoxContainer.ALIGNMENT_CENTER
	middle.add_theme_constant_override("separation", 10)
	_face.add_child(middle)
	for l: Array in [[_name, "Veyrmarch", 72, Ui.BONE], [_line, "The Sealed Continent", 28, Ui.GOLD]]:
		var label: Label = l[0]
		label.text = l[1]
		label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		label.add_theme_font_size_override("font_size", l[2])
		label.add_theme_color_override("font_color", l[3])
		label.add_theme_font_override("font", Ui.SERIF)
		middle.add_child(label)
	_panel.add_theme_stylebox_override("panel", Ui.plate(0.82, 18))
	_panel.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	middle.add_child(_panel)
	var inside := Ui.column(8)
	inside.custom_minimum_size.x = WIDE
	_panel.add_child(inside)
	_about.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_about.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_about.add_theme_font_size_override("font_size", 22)
	inside.add_child(_about)
	_list.add_theme_constant_override("separation", 6)
	_list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	_scroll.follow_focus = true
	_scroll.add_child(_list)
	inside.add_child(_scroll)
	_legend.alignment = BoxContainer.ALIGNMENT_CENTER
	_legend.add_theme_constant_override("separation", 22)
	inside.add_child(_legend)
	Pad.action.connect(_on_action)
	Pad.device_changed.connect(_draw_legend)
	open("main")


func _exit_tree() -> void:
	Pad.menu = false


func _process(dt: float) -> void:
	if page:
		MenuFocus.keep(_list)
		_repeat.run(get_viewport(), dt)
		_fit()


## As tall as what is in it, but the letters under it stay inside what a television shows.
func _fit() -> void:
	var room := Ui.safe_rect(_face.size).size.y - (_name.size.y if _name.visible else 0.0) - (_line.size.y if _line.visible else 0.0) \
			- (_about.size.y if _about.visible else 0.0) - _legend.size.y - 80.0
	_scroll.custom_minimum_size.y = maxf(120.0, minf(_list.get_combined_minimum_size().y, room))


func open(which: String) -> void:
	page = which
	_repeat.rest()
	for c in _list.get_children():
		_list.remove_child(c)
		c.queue_free()
	_name.visible = which != "options"
	_line.visible = which == "main"
	_about.text = ""
	match which:
		"main":
			_read()
			var last := _newest()
			if last >= 0:
				_row("Continue", _short(last), play.bind(last))
			_row("Journeys" if last >= 0 else "New journey", "", open.bind("places") if last >= 0 else _begin_at.bind(_free()))
			_row("Settings", "", open.bind("options"))
			_row("Leave the game", "", func() -> void: get_tree().quit())
		"places":
			_about.text = "Journeys"
			for n in Game.SLOTS:
				_row(_who(n), _tells(n), _choose.bind(n))
		"name":
			_about.text = "The Unmarked\nNo class, no mark. The seals do not know you."
			var board := PadBoard.make("", LONGEST_NAME, "Wake in Hearthfen", Vector2(WIDE, TALL), PadBoard.NAME)
			board.empty = "Name your character"
			board.done.connect(_named)
			_list.add_child(board)
		"options":
			_about.text = "Settings"
			var options := SettingsPage.new()
			options.told.connect(func(text: String) -> void: _about.text = text)
			_list.add_child(options)
	_about.visible = _about.text != ""
	if which in ["main", "places"]:
		var rows := MenuFocus.buttons(_list)
		MenuFocus.chain(rows)
		rows[0].grab_focus()
	_draw_legend()
	_fit()


## Goes on with the journey there, or wakes somebody new in an empty one.
func play(n: int, called := "") -> void:
	page = ""
	Main.slot = n
	Main.newcomer = called
	# the same words the curtain begins with, so the wait for the land has one picture
	_panel.visible = false
	_name.visible = true
	_line.visible = true
	_line.text = "Hearthfen"
	Pad.release_all()
	for i in 2:
		await get_tree().process_frame
	_go()


func _go() -> void:
	get_tree().change_scene_to_file(VILLAGE)


func _read() -> void:
	_cards = []
	var cards := Game.journeys()
	for n in Game.SLOTS:
		var c := cards[n].duplicate()
		c.state = Game.state_of(n)
		# a journey of the packages before these is taken up in the first place, by Main
		if n == 0 and c.state == &"empty" and FileAccess.file_exists(SaveGame.path(OldJourney.SLOT)):
			c.state = &"old"
		_cards.append(c)


## The journey played last, or -1. One from before counts when there is no other.
func _newest() -> int:
	var best := -1
	for n in _cards.size():
		if _cards[n].state in [&"good", &"mended"] and (best < 0 or int(_cards[n].get("at", 0)) > int(_cards[best].get("at", 0))):
			best = n
	return 0 if best < 0 and _cards[0].state == &"old" else best


func _free() -> int:
	for n in _cards.size():
		if _cards[n].state == &"empty":
			return n
	return 0


func _who(n: int) -> String:
	match _cards[n].state:
		&"good", &"mended": return _cards[n].get("name", "")
		&"old": return "The journey from before"
		&"newer": return "A newer version's"
		&"shut": return "Does not open just now"
		&"damaged": return "Cannot be read"
	return "New journey"


func _tells(n: int) -> String:
	if not _cards[n].state in [&"good", &"mended"]:
		return "Empty" if _cards[n].state == &"empty" else ""
	var min_: int = int(_cards[n].played) / 60
	return "Level %d, day %d, %s" % [_cards[n].level, _cards[n].day, "%d h %d min" % [min_ / 60, min_ % 60] if min_ >= 60 else "%d min" % min_]


func _short(n: int) -> String:
	return "" if _cards[n].state == &"old" else "%s, level %d" % [_cards[n].name, _cards[n].level]


func _choose(n: int) -> void:
	match _cards[n].state:
		&"empty": _begin_at(n)
		&"newer":
			_say("It belongs to a newer version of the game, and is left as it is.")
		&"shut":
			_say(SaveGame.STAYS_SHUT)
		_: play(n)


func _begin_at(n: int) -> void:
	_place = n
	if _cards[n].state == &"empty":
		open("name")
	else:
		open("places")


func _named(text: String) -> void:
	if text == "":
		_say("Give your character a name.")
	else:
		play(_place, text)


func _say(text: String) -> void:
	_about.text = text
	_about.visible = true


func _on_action(a: String, down: bool) -> void:
	if not down or page == "":
		return
	for c in _list.get_children():
		if c is PadBoard and (c as PadBoard).takes(a):
			return
		if c is SettingsPage and a in ["hotNext", "hotPrevious"]:
			(c as SettingsPage).turn(1 if a == "hotNext" else -1)
			return
	if a in ["dodge", "pause"] and page != "main":
		open("places" if page == "name" and _newest() >= 0 else "main")


func _row(words: String, answer: String, act: Callable) -> void:
	_list.add_child(MenuPage.row(words, answer, Ui.DUST, act))


func _draw_legend() -> void:
	for c in _legend.get_children():
		_legend.remove_child(c)
		c.queue_free()
	var says: Array = [[0, "Enter", "Choose"]]
	if page != "main":
		says.append([1, "Escape", "Back"])
	if page == "options":
		says.append_array([[14, "Left", ""], [15, "Right", "Change"]])
	for c in _list.get_children():
		if c is PadBoard:
			says = (c as PadBoard).hints()
	for s: Array in says:
		var pair := Ui.row(8)
		pair.add_child(PadGlyph.fixed(s[0], s[1]))
		if s[2]:
			pair.add_child(Ui.words(s[2], Ui.HUD))
		_legend.add_child(pair)
