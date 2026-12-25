class_name Hud
extends CanvasLayer
## Health, stamina, the hotbar, the objective, what X would do here, and the three screens that exist: bag, journal, pause.

signal resumed
signal saved
signal restarted

const INK := Color("1c1720")
const BONE := Color("e8e0d0")
const GOLD := Color("c79a45")
## Written lines end this far above the foot of the page: over the hotbar, the prompt and three lines of speech.
const CHAT_ABOVE := 190.0

var player: Player
var screen := ""
## The screen this one was opened from.
var came_from := ""

var _health := ProgressBar.new()
var _breath := ProgressBar.new()
var _boss := ProgressBar.new()
var _boss_name := Label.new()
var _objective := Label.new()
var _prompt := Label.new()
var _line := Label.new()
var _dot := Label.new()
var _slots := HBoxContainer.new()
var _panel := PanelContainer.new()
var _title := Label.new()
var _list := VBoxContainer.new()
var _line_left := 0.0
var _prompt_row := HBoxContainer.new()
var _legend := HBoxContainer.new()
var _scroll := ScrollContainer.new()
var _frame := SafeFrame.new()
var _slot_width := 92.0
var _was_focus: Control
var _safe := MarginContainer.new()
var _party := VBoxContainer.new()
var _chat := ChatLog.new()


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	var root := Control.new()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.theme = _theme()
	add_child(root)
	# a television may hide what is near its edges
	var safe := _safe
	safe.set_anchors_preset(Control.PRESET_FULL_RECT)
	safe.mouse_filter = Control.MOUSE_FILTER_IGNORE
	get_viewport().size_changed.connect(_edges)
	Settings.changed.connect(func(id: String) -> void:
		if id in ["safe_area", "hud_scale"]:
			_edges())
	root.add_child(safe)
	var page := Control.new()
	page.mouse_filter = Control.MOUSE_FILTER_IGNORE
	safe.add_child(page)
	safe.add_child(_frame)
	_frame.visible = false
	_bar(_health, Color("a8433c"), Vector2(260, 18))
	_bar(_breath, Color("8f9a4f"), Vector2(220, 10))
	_bar(_boss, Color("a8433c"), Vector2(440, 14))
	var left := _stack(page, Control.PRESET_TOP_LEFT)
	left.add_child(_health)
	left.add_child(_breath)
	_objective.add_theme_color_override("font_color", GOLD)
	# narrow enough to stay clear of the boss bar in the middle
	_objective.custom_minimum_size.x = 320
	_objective.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	left.add_child(_objective)
	left.add_child(_party)
	page.add_child(_chat)
	_chat.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_LEFT)
	_chat.grow_vertical = Control.GROW_DIRECTION_BEGIN
	_chat.offset_bottom = -CHAT_ABOVE
	var top := _stack(page, Control.PRESET_CENTER_TOP)
	_boss_name.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	top.add_child(_boss_name)
	top.add_child(_boss)
	var low := _stack(page, Control.PRESET_CENTER_BOTTOM)
	low.alignment = BoxContainer.ALIGNMENT_END
	_line.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	low.add_child(_line)
	_prompt_row.alignment = BoxContainer.ALIGNMENT_CENTER
	_prompt_row.add_theme_constant_override("separation", 10)
	_prompt_row.add_child(PadGlyph.of("interact"))
	_prompt_row.add_child(_prompt)
	_prompt_row.visible = false
	low.add_child(_prompt_row)
	_slots.alignment = BoxContainer.ALIGNMENT_CENTER
	low.add_child(_slots)
	_dot.text = "·"
	_dot.add_theme_font_size_override("font_size", 34)
	_dot.set_anchors_and_offsets_preset(Control.PRESET_CENTER)
	root.add_child(_dot)
	var middle := CenterContainer.new()
	middle.set_anchors_preset(Control.PRESET_FULL_RECT)
	middle.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(middle)
	middle.add_child(_panel)
	_panel.visible = false
	var inner := VBoxContainer.new()
	inner.add_theme_constant_override("separation", 10)
	_panel.add_child(inner)
	_title.add_theme_font_size_override("font_size", 30)
	_title.add_theme_color_override("font_color", GOLD)
	inner.add_child(_title)
	var scroll := _scroll
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	scroll.follow_focus = true
	_list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	scroll.add_child(_list)
	inner.add_child(scroll)
	_legend.add_theme_constant_override("separation", 10)
	inner.add_child(_legend)
	_edges()
	player.bag.changed.connect(_draw_slots)
	_draw_slots()


func _process(dt: float) -> void:
	_health.max_value = player.progress.max_hp()
	_health.value = player.hp
	_breath.max_value = player.progress.max_stamina()
	_breath.value = player.stamina
	_line_left -= dt
	_line.modulate.a = clampf(_line_left, 0.0, 1.0)
	_chat.visible = screen == ""
	_dot.visible = screen == "" and (player.first_person or player.holding_pick())
	if screen:
		MenuFocus.keep(_list)
		_was_focus = get_viewport().gui_get_focus_owner()
		# either stick reads on where there is nothing to choose, and the camera stick everywhere
		var push := Input.get_axis("look_up", "look_down")
		if _was_focus == null:
			push = clampf(push + Input.get_axis("ui_up", "ui_down"), -1.0, 1.0)
		if push:
			_scroll.scroll_vertical += roundi(push * 700.0 * dt)


func _exit_tree() -> void:
	Pad.menu = false


## A D-pad arrow that opened a screen also moves through it. It closes the screen only when it had nowhere to go.
func may_close() -> bool:
	return not Pad.from_arrow or get_viewport().gui_get_focus_owner() == _was_focus


func _edges() -> void:
	var fit := HudLayout.measure(get_viewport().get_visible_rect().size, Settings.part("safe_area"))
	var size: Vector2 = fit.edge
	_health.custom_minimum_size.x = minf(260.0, fit.side)
	_breath.custom_minimum_size.x = minf(220.0, fit.side)
	_objective.custom_minimum_size.x = fit.side
	_boss.custom_minimum_size.x = fit.boss
	_scroll.custom_minimum_size = fit.list
	_chat.custom_minimum_size.x = fit.side
	_chat.most = clampi(int((get_viewport().get_visible_rect().size.y - size.y * 2.0 - CHAT_ABOVE - 200.0) / 40.0), 2, 6)
	_slot_width = fit.slot
	for c: Control in _slots.get_children():
		c.custom_minimum_size.x = _slot_width
	for side: String in ["left", "right", "top", "bottom"]:
		_safe.add_theme_constant_override("margin_" + side, int(size.x if side in ["left", "right"] else size.y))


## LB and RB in a screen with pages.
func turn(by: int) -> void:
	for c in _list.get_children():
		if c is SettingsPage:
			(c as SettingsPage).turn(by)


## A page with buttons of its own hears them first. True if it took this one.
func page_takes(a: String) -> bool:
	for c in _list.get_children():
		if c is TogetherPage:
			return (c as TogetherPage).takes(a)
	return false


## A line a friend wrote, or news of them when `who` is empty.
func told(who: String, text: String) -> void:
	_chat.add(who, text)


## How the friends in this world fare.
func party(friends: Array) -> void:
	if friends.size() != _party.get_child_count():
		for c in _party.get_children():
			_party.remove_child(c)
			c.queue_free()
		for f in friends:
			var row := HBoxContainer.new()
			row.add_theme_constant_override("separation", 10)
			var l := Label.new()
			l.custom_minimum_size.x = 150
			l.clip_text = true
			l.add_theme_font_size_override("font_size", 17)
			var b := ProgressBar.new()
			_bar(b, Color("a8433c"), Vector2(100, 10))
			b.size_flags_vertical = Control.SIZE_SHRINK_CENTER
			row.add_child(l)
			row.add_child(b)
			_party.add_child(row)
	for i in friends.size():
		var f: Friend = friends[i]
		(_party.get_child(i).get_child(0) as Label).text = f.who
		var bar := _party.get_child(i).get_child(1) as ProgressBar
		bar.max_value = f.max_hp
		bar.value = f.hp


func say(text: String, seconds := 4.0) -> void:
	_line.text = text
	_line_left = seconds


func objective(text: String) -> void:
	_objective.text = text


func prompt(text: String) -> void:
	if text != _prompt.text:
		_prompt.text = text
		_prompt_row.visible = text != ""


func boss(foe: SliceFoe) -> void:
	_boss.visible = foe != null
	_boss_name.visible = foe != null
	if foe:
		_boss_name.text = GameData.bosses[foe.boss_id].name
		_boss.max_value = foe.max_hp
		_boss.value = foe.hp


func open(which: String) -> void:
	var from := screen
	came_from = from
	screen = which
	Pad.menu = which != ""
	_panel.visible = which != ""
	_frame.visible = false
	_scroll.scroll_vertical = 0
	for c in _list.get_children():
		_list.remove_child(c)
		c.queue_free()
	match which:
		"bag":
			_title.text = "Backpack   %d / %d" % [player.bag.load_used(), GameData.load_limit]
			for i in player.bag.stacks.size():
				var s := player.bag.stacks[i]
				var name_: String = GameData.item(s.def).get("name", s.def)
				_button("%s%s%s" % [name_, "  x%d" % s.count if s.count > 1 else "", "   (in use)" if s.equipped else ""], func() -> void:
					if player.bag.equip(i):
						open("bag"))
		"journal":
			_title.text = "The Second Bell"
			for e in player.progress.journal():
				_text("%s\n%s" % [e.name, e.text])
			if player.progress.beats.is_empty():
				_text("Nothing yet.")
			_text("Bosses")
			for id in GameData.boss_order:
				var d: Dictionary = GameData.bosses[id]
				_text(d.name + ("   (fallen)" if player.progress.flags.has(d.flag) else ""))
		"pause":
			_title.text = "The world goes on" if Net.shared() else "Paused"
			_button("Return to Hearthfen", resumed.emit)
			_button("Save", saved.emit)
			_button("Options", open.bind("options"))
			_button("Play together", open.bind("together"))
			_button("Begin again", restarted.emit)
			_controls()
		"options":
			_title.text = "Options"
			var options := SettingsPage.new()
			options.turned.connect(func() -> void:
				_frame.visible = Settings.PAGES[options.page] == "Screen")
			_list.add_child(options)
		"together", "talk":
			var page := TogetherPage.make("main" if which == "together" else "talk", _scroll.custom_minimum_size.x)
			page.done.connect(resumed.emit)
			page.turned.connect(func() -> void:
				_title.text = page.title()
				_scroll.scroll_vertical = 0
				_draw_legend())
			_list.add_child(page)
	if not which in ["options", "together", "talk"]:
		var rows := MenuFocus.buttons(_list)
		MenuFocus.chain(rows, which == "pause")
		# back from the options, on the row that led there
		if not rows.is_empty():
			rows[{"options": 2, "together": 3}.get(from, 0) if which == "pause" else 0].grab_focus()
	_was_focus = get_viewport().gui_get_focus_owner()
	_draw_legend()


func _draw_legend() -> void:
	for c in _legend.get_children():
		_legend.remove_child(c)
		c.queue_free()
	var says: Array = [[1, "Escape", "Back"]]
	if screen != "journal":
		says.push_front([0, "Enter", "Choose"])
	if screen == "options":
		says.append_array([[14, "Left", ""], [15, "Right", "Change"]])
	for c in _list.get_children():
		if c is TogetherPage:
			says = (c as TogetherPage).hints()
	for s: Array in says:
		_legend.add_child(PadGlyph.fixed(s[0], s[1]))
		if s[2]:
			var l := Label.new()
			l.text = s[2] + "   "
			_legend.add_child(l)


## Every action that leads somewhere, on the player's own buttons.
func _controls() -> void:
	var grid := GridContainer.new()
	grid.columns = 2
	grid.add_theme_constant_override("h_separation", 24)
	for a: String in GameData.pad:
		if Main.NOT_YET.has(a):
			continue
		var row := HBoxContainer.new()
		row.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_theme_constant_override("separation", 10)
		row.add_child(PadGlyph.of(a))
		var l := Label.new()
		l.text = str(GameData.pad[a].label)
		l.add_theme_font_size_override("font_size", 16)
		row.add_child(l)
		grid.add_child(row)
	_list.add_child(grid)


func _button(text: String, act: Callable) -> void:
	var b := Button.new()
	b.text = text
	b.custom_minimum_size.y = 46
	b.alignment = HORIZONTAL_ALIGNMENT_LEFT
	b.pressed.connect(act)
	_list.add_child(b)


func _text(text: String) -> void:
	var l := Label.new()
	l.text = text
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_list.add_child(l)


func _draw_slots() -> void:
	for c in _slots.get_children():
		_slots.remove_child(c)
		c.queue_free()
	for i in Inventory.HOTBAR:
		var p := PanelContainer.new()
		p.custom_minimum_size = Vector2(_slot_width, 52)
		var l := Label.new()
		l.add_theme_font_size_override("font_size", 14)
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		if i < player.bag.stacks.size():
			var s := player.bag.stacks[i]
			l.text = str(GameData.item(s.def).get("name", s.def)) + (" %d" % s.count if s.count > 1 else "")
			if s.equipped:
				l.add_theme_color_override("font_color", GOLD)
		p.add_child(l)
		_slots.add_child(p)


func _stack(parent: Control, where: Control.LayoutPreset) -> VBoxContainer:
	var v := VBoxContainer.new()
	v.mouse_filter = Control.MOUSE_FILTER_IGNORE
	v.add_theme_constant_override("separation", 6)
	parent.add_child(v)
	v.set_anchors_and_offsets_preset(where)
	if where != Control.PRESET_TOP_LEFT:
		v.grow_horizontal = Control.GROW_DIRECTION_BOTH
	if where == Control.PRESET_CENTER_BOTTOM:
		v.grow_vertical = Control.GROW_DIRECTION_BEGIN
	return v


func _bar(b: ProgressBar, color: Color, size: Vector2) -> void:
	b.show_percentage = false
	b.custom_minimum_size = size
	b.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	var fill := StyleBoxFlat.new()
	fill.bg_color = color
	fill.set_corner_radius_all(3)
	var back := StyleBoxFlat.new()
	back.bg_color = Color(INK, 0.75)
	back.set_corner_radius_all(3)
	b.add_theme_stylebox_override("fill", fill)
	b.add_theme_stylebox_override("background", back)


func _theme() -> Theme:
	var t := Theme.new()
	t.default_font_size = 19
	var plate := StyleBoxFlat.new()
	plate.bg_color = Color(INK, 0.86)
	plate.border_color = Color(GOLD, 0.55)
	plate.set_border_width_all(1)
	plate.set_corner_radius_all(4)
	plate.set_content_margin_all(8)
	t.set_stylebox("panel", "PanelContainer", plate)
	var lit := plate.duplicate() as StyleBoxFlat
	lit.border_color = GOLD
	lit.set_border_width_all(2)
	lit.bg_color = Color("3a2f3c")
	for state: String in ["normal", "hover", "pressed"]:
		t.set_stylebox(state, "Button", plate if state == "normal" else lit)
	var ring := lit.duplicate() as StyleBoxFlat
	ring.draw_center = false
	t.set_stylebox("focus", "Button", ring)
	for kind: String in ["Label", "Button"]:
		t.set_color("font_color", kind, BONE)
	t.set_color("font_outline_color", "Label", Color(INK, 0.9))
	t.set_constant("outline_size", "Label", 5)
	return t
