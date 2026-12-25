class_name Hud
extends CanvasLayer
## Health, stamina, the hotbar, the objective, what X would do here, and the three screens that exist: bag, journal, pause.

const INK := Color("1c1720")
const BONE := Color("e8e0d0")
const GOLD := Color("c79a45")

var screen := ""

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


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	var root := Control.new()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.theme = _theme()
	add_child(root)
	# 5% in from every edge: a television may hide what is outside that
	var safe := MarginContainer.new()
	safe.set_anchors_preset(Control.PRESET_FULL_RECT)
	safe.mouse_filter = Control.MOUSE_FILTER_IGNORE
	for side: String in ["left", "right"]:
		safe.add_theme_constant_override("margin_" + side, 64)
	for side: String in ["top", "bottom"]:
		safe.add_theme_constant_override("margin_" + side, 36)
	root.add_child(safe)
	var page := Control.new()
	page.mouse_filter = Control.MOUSE_FILTER_IGNORE
	safe.add_child(page)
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
	var top := _stack(page, Control.PRESET_CENTER_TOP)
	_boss_name.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	top.add_child(_boss_name)
	top.add_child(_boss)
	var low := _stack(page, Control.PRESET_CENTER_BOTTOM)
	low.alignment = BoxContainer.ALIGNMENT_END
	for l: Label in [_line, _prompt]:
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		low.add_child(l)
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
	_panel.custom_minimum_size = Vector2(560, 0)
	_panel.visible = false
	var inner := VBoxContainer.new()
	inner.add_theme_constant_override("separation", 10)
	_panel.add_child(inner)
	_title.add_theme_font_size_override("font_size", 30)
	_title.add_theme_color_override("font_color", GOLD)
	inner.add_child(_title)
	var scroll := ScrollContainer.new()
	scroll.custom_minimum_size = Vector2(520, 380)
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	scroll.follow_focus = true
	_list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	scroll.add_child(_list)
	inner.add_child(scroll)
	Events.view_changed.connect(func(_what: String) -> void: _draw_slots())
	Events.said.connect(func(text: String, seconds: float, _kind: String) -> void: say(text, seconds))
	Events.objective.connect(objective)
	Events.screen_wanted.connect(func(which: String, _args: Dictionary) -> void: show_screen(which))
	Pad.menu.connect(_on_menu)
	_draw_slots()


func _process(dt: float) -> void:
	var hero := Game.hero
	if hero == null:
		return
	_health.max_value = hero.max_hp()
	_health.value = hero.hp
	_breath.max_value = hero.max_stamina()
	_breath.value = hero.stamina
	prompt(Game.prompt)
	var top: Foe
	for f in Game.foes:
		if f is Foe and f.boss_id != "" and f.state != Foe.IDLE:
			top = f
	boss(top)
	_line_left -= dt
	_line.modulate.a = clampf(_line_left, 0.0, 1.0)
	_dot.visible = screen == "" and (hero.first_person or hero.holding_pick())


func say(text: String, seconds := 4.0) -> void:
	_line.text = text
	_line_left = seconds


func objective(text: String) -> void:
	_objective.text = text


func prompt(text: String) -> void:
	_prompt.text = "%s   %s" % [Pad.label("interact"), text] if text else ""


func boss(foe: Foe) -> void:
	_boss.visible = foe != null
	_boss_name.visible = foe != null
	if foe:
		_boss_name.text = GameData.bosses[foe.boss_id].name
		_boss.max_value = foe.max_hp
		_boss.value = foe.hp


func show_screen(which: String) -> void:
	open(which)
	get_tree().paused = which != "" and not Game.online
	Pad.mode = "menu" if which else "play"
	if DisplayServer.get_name() != "headless":
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE if which else Input.MOUSE_MODE_CAPTURED


func _on_menu(a: String, down: bool) -> void:
	if not down or screen == "":
		return
	var at := get_viewport().gui_get_focus_owner()
	match a:
		"back", "pause": show_screen("")
		"accept":
			if at is Button:
				at.pressed.emit()
		"up", "down":
			if at:
				var to := at.find_valid_focus_neighbor(SIDE_TOP if a == "up" else SIDE_BOTTOM)
				if to:
					to.grab_focus()


func _save() -> void:
	show_screen("")
	var main := get_parent() as Main
	say("Saved." if main and main.save() == OK else "That save belongs to a newer version of the game, or could not be written. Nothing was changed.")


func _restart() -> void:
	if not (get_parent() as Main).begin_again():
		show_screen("")
		say("The last journey could not be set aside, so nothing was changed.")


func open(which: String) -> void:
	screen = which
	_panel.visible = which != ""
	for c in _list.get_children():
		_list.remove_child(c)
		c.queue_free()
	match which:
		"bag":
			_title.text = "Backpack"
			for s: Dictionary in Game.items():
				var name_: String = GameData.item(s.def).get("name", s.def)
				_button("%s%s%s" % [name_, "  x%d" % s.count if s.count > 1 else "", "   (in use)" if s.equipped else ""], func() -> void:
					Game.ask("equip", {"uid": s.uid})
					open("bag"))
		"journal":
			_title.text = "The Second Bell"
			for e: Dictionary in GameData.story.entries.filter(func(x: Dictionary) -> bool: return Game.view.get("beats", []).has(x.id)):
				_text("%s\n%s" % [e.name, e.text])
			if Game.view.get("beats", []).is_empty():
				_text("Nothing yet.")
			_text("Bosses")
			for id in GameData.boss_order:
				var d: Dictionary = GameData.bosses[id]
				_text(d.name + ("   (fallen)" if Game.has_flag(d.flag) else ""))
		"pause":
			_title.text = "Paused"
			_button("Return to Hearthfen", show_screen.bind(""))
			_button("Save", _save)
			_button("Begin again", _restart)
			_text("LS move   RS look   RT attack or mine   LT block   B dodge   X interact\nY sword or pick   A target lock   L3 sprint   R3 view   LB / RB hotbar\nD-pad up bag   D-pad left journal   LB + B heal   Menu pause")
	for c in _list.get_children():
		if c is Button:
			c.grab_focus()
			break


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
		p.custom_minimum_size = Vector2(92, 52)
		var l := Label.new()
		l.add_theme_font_size_override("font_size", 14)
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		if i < Game.items().size():
			var s: Dictionary = Game.items()[i]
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
