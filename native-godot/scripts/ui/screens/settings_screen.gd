extends MenuScreen
## Every setting, in sections changed with LB and RB. Left and right change what is chosen; the line below says what it does.

var _section := 0
var _heads: Array[Label] = []
var _pages: Array[ScrollContainer] = []
var _rows: Dictionary = {}
var _about := Ui.para("", Ui.HEAD, Ui.BONE)
var _remap: Button


func _init() -> void:
	title = "Settings"
	var col := Ui.column(8)
	add_child(col)
	Ui.fill(col)
	var tabs := Ui.row(14)
	col.add_child(tabs)
	tabs.add_child(Glyph.make("section_previous", "menu", 26))
	var stack := MarginContainer.new()
	stack.size_flags_vertical = SIZE_EXPAND_FILL
	for name_: String in SettingWords.SECTIONS:
		var h := Ui.words(name_, Ui.HEAD, Ui.DUST)
		_heads.append(h)
		tabs.add_child(h)
		var list := Ui.column(4)
		for s: Array in SettingWords.SECTIONS[name_]:
			var r := SettingRow.make(s[0], s[1])
			r.focus_entered.connect(func() -> void: _about.text = s[2])
			_rows[s[0]] = r
			list.add_child(r)
		if name_ == "Controller":
			_remap = Ui.button("Change the buttons", func() -> void: menus.open("controls"))
			_remap.add_theme_font_size_override("font_size", Ui.HEAD - 2)
			_remap.focus_entered.connect(func() -> void: _about.text = "Put any action on any button.")
			list.add_child(_remap)
			list.move_child(_remap, 0)
		var page := Ui.scroll(list)
		_pages.append(page)
		stack.add_child(page)
	tabs.add_child(Glyph.make("section_next", "menu", 26))
	col.add_child(stack)
	_about.custom_minimum_size.y = 30
	col.add_child(_about)


func _ready() -> void:
	Settings.changed.connect(func(key: String) -> void:
		if _rows.has(key):
			_rows[key].refresh())
	_turn(0)


func open(args: Dictionary) -> void:
	if not args.has("again"):
		_turn(0)


func first() -> Control:
	return Menus.first_button(_pages[_section])


func hints() -> Array:
	return [["left", ""], ["other", "Put this page back as it was"], ["accept", "Change"]].filter(func(h: Array) -> bool: return h[1] != "")


func on_menu(a: String) -> bool:
	var at := get_viewport().gui_get_focus_owner()
	match a:
		"left", "right":
			if at is SettingRow:
				Settings.step(at.key, 1 if a == "right" else -1)
			return true
		"section_next", "section_previous":
			_turn(posmod(_section + (1 if a == "section_next" else -1), _pages.size()))
			menus.refocus()
			return true
		"other":
			var name_: String = SettingWords.SECTIONS.keys()[_section]
			menus.open("confirm", {"title": name_, "text": "Put everything on this page back to how it came?", "yes": "Put it back", "act": func() -> void:
				Settings.reset(SettingWords.SECTIONS[name_].map(func(s: Array) -> String: return s[0]))
				menus.back()
				Game.say("Put back.", "good")})
			return true
	return false


func _turn(to: int) -> void:
	_section = to
	for i in _pages.size():
		_pages[i].visible = i == to
		_heads[i].add_theme_color_override("font_color", Ui.GOLD if i == to else Ui.DUST)
