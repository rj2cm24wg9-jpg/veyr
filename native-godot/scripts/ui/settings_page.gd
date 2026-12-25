class_name SettingsPage
extends VBoxContainer
## The options, for a stick and two buttons: up and down choose, left and right change, LB and RB turn the page.

const GOLD := Color("c79a45")

## Buttons that may trade places. The rest (LB itself, Menu, View) stay, so the way out of a menu is never lost.
const SWAPPABLE := ["attack", "block", "dodge", "interact", "swap", "lock", "sprint", "perspective"]

var page := 0
var _waiting := ""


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
	for i in Settings.PAGES.size():
		var l := Label.new()
		l.text = Settings.PAGES[i]
		l.add_theme_color_override("font_color", GOLD if i == page else Color("8f8796"))
		tabs.add_child(l)
	add_child(tabs)
	var rows: Array[Button] = []
	for id: String in Settings.ALL:
		if Settings.ALL[id].page == Settings.PAGES[page]:
			rows.append(_row(id))
	if Settings.PAGES[page] == "Controller":
		for a: String in SWAPPABLE:
			rows.append(_button_row(a))
	var back := _plain("Put this page back to normal")
	back.pressed.connect(func() -> void:
		Settings.reset(Settings.PAGES[page])
		draw_page())
	rows.append(back)
	for i in rows.size():
		add_child(rows[i])
	# the ends meet, so a long list is never far from either
	rows[0].focus_neighbor_top = rows[-1].get_path()
	rows[-1].focus_neighbor_bottom = rows[0].get_path()
	rows[clampi(focus, 0, rows.size() - 1)].grab_focus()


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
			if e.is_action_pressed("ui_left" if by < 0 else "ui_right", true):
				change.call(by)
				b.accept_event())
	b.pressed.connect(change.bind(1))
	return b


func _button_row(a: String) -> Button:
	var b := _with_value("Button: " + str(GameData.pad[a].get("label", a)), Pad.label(a))
	b.pressed.connect(func() -> void:
		if _waiting:
			return
		(b.get_node("Value") as Label).text = "Press a button"
		_waiting = a
		# the press that chose this row has to end first
		await get_tree().create_timer(0.25, true).timeout
		if _waiting == a and is_inside_tree():
			Pad.listen(func(code: int) -> void:
				if is_inside_tree():
					Pad.give(a, code)
					draw_page(b.get_index() - 1)))
	return b
