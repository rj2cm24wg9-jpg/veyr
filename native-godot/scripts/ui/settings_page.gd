class_name SettingsPage
extends VBoxContainer
## The settings, for a stick and two buttons: up and down choose, left and right change, LB and RB turn the page.

const BRIGHT := Ui.GOLD

## How long a row waits for its new button before it gives up.
const PATIENCE := 6.0

signal turned
## Something the page has to say: where a button went, or why it could not go there.
signal told(text: String)

var page := 0
var _waiting := ""
## The way the stick has already been taken, until it comes back.
var _pushed := ""


func _ready() -> void:
	add_theme_constant_override("separation", 6)
	size_flags_horizontal = Control.SIZE_EXPAND_FILL
	draw_page()


func turn(by: int) -> void:
	page = posmod(page + by, Settings.PAGES.size())
	draw_page()


func draw_page(focus := 0) -> void:
	_waiting = ""
	for c in get_children():
		remove_child(c)
		c.queue_free()
	var tabs := HBoxContainer.new()
	tabs.alignment = BoxContainer.ALIGNMENT_CENTER
	tabs.add_theme_constant_override("separation", 26)
	tabs.add_child(PadGlyph.fixed(Pad.LB, "["))
	for i in Settings.PAGES.size():
		var l := Label.new()
		l.text = Settings.PAGES[i]
		l.add_theme_color_override("font_color", BRIGHT if i == page else Ui.DUST)
		tabs.add_child(l)
	tabs.add_child(PadGlyph.fixed(5, "]"))
	add_child(tabs)
	var rows: Array[Button] = []
	for id: String in Settings.shown(Settings.PAGES[page]):
		rows.append(_row(id))
	if Settings.PAGES[page] == "Controller":
		for a: String in GameData.pad:
			if PadLayout.may_move(a, GameData.pad):
				rows.append(_button_row(a))
	var back := _plain("Put this page back to normal")
	back.pressed.connect(func() -> void:
		Settings.reset(Settings.PAGES[page])
		draw_page())
	rows.append(back)
	for i in rows.size():
		add_child(rows[i])
	# the ends meet, so a long list is never far from either
	MenuFocus.chain(rows)
	rows[clampi(focus, 0, rows.size() - 1)].grab_focus()
	turned.emit()


func _process(_dt: float) -> void:
	if _pushed and not Input.is_action_pressed(_pushed):
		_pushed = ""


func _exit_tree() -> void:
	# a page closed while it waits must not take the next press in play
	if _waiting:
		Pad.stop_listening()


func _plain(words: String) -> Button:
	var b := Button.new()
	b.text = words
	b.alignment = HORIZONTAL_ALIGNMENT_LEFT
	b.custom_minimum_size.y = 42
	return b


func _with_value(words: String, value: String) -> Button:
	var b := _plain(words)
	var l := Label.new()
	l.name = "Value"
	l.text = value
	l.add_theme_constant_override("outline_size", 0) # that is for words over the world
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	l.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	l.offset_right = -14
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	b.add_child(l)
	return b


func _row(id: String) -> Button:
	var b := _with_value(Settings.ALL[id].label, Settings.text(id))
	var change := func(by: int) -> void:
		Settings.step(id, by)
		(b.get_node("Value") as Label).text = Settings.text(id)
	b.gui_input.connect(func(e: InputEvent) -> void:
		for by: int in [-1, 1]:
			var way := "ui_left" if by < 0 else "ui_right"
			if e.is_action_pressed(way, true):
				# a stick tells every small move of its way across: one push is one step, and holding it is MenuRepeat's
				# holding on runs through numbers only: a switch or a list of names would spin past what was wanted
				if e is InputEventAction and not Settings.ALL[id].has("step"):
					pass
				elif not e is InputEventJoypadMotion or _pushed != way:
					change.call(by)
				if e is InputEventJoypadMotion:
					_pushed = way
				b.accept_event())
	b.pressed.connect(change.bind(1))
	return b


func _button_row(a: String) -> Button:
	var b := _with_value(str(GameData.pad[a].get("label", a)), "")
	var l := b.get_node("Value") as Label
	var g := PadGlyph.fixed(Pad.code_of(a), "")
	g.name = "Glyph"
	b.add_child(g)
	g.set_anchors_and_offsets_preset(Control.PRESET_CENTER_RIGHT, Control.PRESET_MODE_MINSIZE)
	g.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	g.grow_vertical = Control.GROW_DIRECTION_BOTH # it has its height only once it is drawn
	g.offset_right = -14
	g.offset_left = -14 - g.custom_minimum_size.x
	b.pressed.connect(func() -> void:
		if _waiting:
			return
		l.text = "Press a button (Menu leaves it)"
		g.hide()
		_waiting = a
		var row := b.get_index() - 1
		# the press that chose this row has to end first
		await get_tree().create_timer(0.25, true).timeout
		if not is_instance_valid(b) or _waiting != a or not is_inside_tree():
			return
		Pad.listen(func(code: int) -> void:
			if code != Pad.MENU:
				told.emit(Pad.move(a, code))
			draw_page(row))
		await get_tree().create_timer(PATIENCE, true).timeout
		if is_instance_valid(b) and b.is_inside_tree() and _waiting == a:
			Pad.stop_listening()
			draw_page(row))
	return b
