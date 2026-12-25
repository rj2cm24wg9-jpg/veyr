extends MenuScreen
## What the hero is doing, what has happened, and who has fallen. Entries on the left, the words on the right.

var _list := Ui.column(4)
var _rows: Array[Button] = []
var _pages: Array[Array] = []
var _head := Ui.para("", Ui.TITLE - 4, Ui.GOLD)
var _text := Ui.para("", Ui.HEAD, Ui.BONE)
var _objective := ""


func _init() -> void:
	title = "Journal"
	var row := Ui.row(24)
	add_child(row)
	Ui.fill(row)
	var left := Ui.scroll(_list)
	left.size_flags_horizontal = SIZE_FILL
	left.custom_minimum_size.x = 380
	row.add_child(left)
	var plate := PanelContainer.new()
	plate.size_flags_horizontal = SIZE_EXPAND_FILL
	row.add_child(plate)
	var words := Ui.column(10)
	_head.add_theme_font_override("font", Ui.SERIF)
	words.add_child(_head)
	words.add_child(_text)
	plate.add_child(Ui.scroll(words))


func _ready() -> void:
	Events.objective.connect(func(text: String) -> void: _objective = text)


func open(_args: Dictionary) -> void:
	_pages.clear()
	if _objective:
		_pages.append(["Now", _objective, Ui.GOLD])
	var quests: Dictionary = Game.view.get("quests", {}) if Game.view.get("quests", {}) is Dictionary else {}
	var table: Dictionary = GameData.table("quests") if GameData.table("quests") is Dictionary else {}
	for id: String in quests:
		var q: Variant = table.get(id, table.get("quests", {}).get(id, {}) if table.get("quests") is Dictionary else {})
		if q is Dictionary and q.has("name"):
			_pages.append([str(q.name), str(q.get("text", q.get("intro", ""))), Ui.BONE])
	var beats: Array = Game.view.get("beats", [])
	for e: Dictionary in GameData.story.entries:
		if beats.has(e.id):
			_pages.append([str(e.name), str(e.text), Ui.BONE])
	if beats.is_empty():
		_pages.append(["The Second Bell", "Nothing yet. Walk about Hearthfen and talk to people.", Ui.DUST])
	for id in GameData.boss_order:
		var d: Dictionary = GameData.bosses[id]
		var down := Game.has_flag(d.flag)
		_pages.append([d.name + ("  (fallen)" if down else ""), str(d.get("title", "Still out there.")) if not down else "You have beaten this one.", Ui.BETTER if down else Ui.DUST])
	for i in maxi(_pages.size(), _rows.size()):
		if i >= _rows.size():
			var b := Ui.button("", func() -> void: pass)
			b.clip_text = true
			b.focus_entered.connect(_read.bind(i))
			_rows.append(b)
			_list.add_child(b)
		_rows[i].visible = i < _pages.size()
		if i < _pages.size():
			_rows[i].text = _pages[i][0]
			for c: String in ["font_color", "font_focus_color"]:
				_rows[i].add_theme_color_override(c, _pages[i][2])


func _read(i: int) -> void:
	_head.text = _pages[i][0]
	_text.text = _pages[i][1]
