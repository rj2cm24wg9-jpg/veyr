extends MenuScreen
## Making things, by station: what can be made is bright, and the page says what is missing, where to go and which level.
## args: station, the one the hero stands at ("bench", "forge"...). Without it, whatever station is close by counts.

const ORDER := ["hand", "bench", "forge", "blacksmith", "armourer", "alchemist", "enchanter", "cook"]

var _rows: Array[Button] = []
var _recipes: Array[Dictionary] = []
var _heads: Dictionary = {}
var _scroll: ScrollContainer
var _station := Ui.words("", Ui.HEAD, Ui.BONE)
var _card := ItemCard.new()
var _needs: Array[Array] = []
var _why := Ui.para("", Ui.BODY, Ui.WORSE)
var _here := ""
## which station's recipes are shown: 0 is all of them
var _show := 0
var _at := 0
var _busy := false


func _init() -> void:
	title = "Crafting"
	var row := Ui.row(22)
	add_child(row)
	Ui.fill(row)
	var left := Ui.column(6)
	left.custom_minimum_size.x = 480
	row.add_child(left)
	var head := Ui.row(8)
	head.add_child(Glyph.make("page_previous", "menu", 24))
	_station.size_flags_horizontal = SIZE_EXPAND_FILL
	_station.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	head.add_child(_station)
	head.add_child(Glyph.make("page_next", "menu", 24))
	left.add_child(head)
	var list := Ui.column(4)
	_scroll = Ui.scroll(list)
	left.add_child(_scroll)
	var names: Dictionary = GameData.table("console").stationNames
	for s: String in ORDER:
		var h := Ui.words(names[s], Ui.BODY, Ui.GOLD)
		_heads[s] = h
		list.add_child(h)
		var some := GameData.recipes().filter(func(r: Dictionary) -> bool: return r.station == s)
		some.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return int(a.get("level", 1)) < int(b.get("level", 1)))
		for r: Dictionary in some:
			var i := _rows.size()
			var b := Button.new()
			b.custom_minimum_size.y = 46
			b.clip_contents = true
			var icon := ItemIcon.make(34)
			icon.show_item(r.out)
			var name_ := Ui.words(r.name, Ui.BODY)
			name_.clip_text = true
			name_.size_flags_horizontal = SIZE_EXPAND_FILL
			var note := Ui.words("", Ui.SMALL, Ui.DUST)
			var h2 := Ui.row(10)
			for c: Control in [icon, name_, note]:
				h2.add_child(c)
			b.add_child(h2)
			h2.set_anchors_and_offsets_preset(PRESET_FULL_RECT, PRESET_MODE_MINSIZE, 6)
			b.set_meta("name", name_)
			b.set_meta("note", note)
			b.focus_entered.connect(func() -> void:
				_at = i
				_tell())
			b.pressed.connect(_make.bind(i))
			_rows.append(b)
			_recipes.append(r)
			list.add_child(b)
	var plate := PanelContainer.new()
	plate.size_flags_horizontal = SIZE_EXPAND_FILL
	row.add_child(plate)
	var col := Ui.column(8)
	plate.add_child(col)
	col.add_child(_card)
	_card.size_flags_vertical = SIZE_FILL
	col.add_child(Ui.rule())
	col.add_child(_why)
	for i in 5:
		var line := Ui.row(10)
		var icon := ItemIcon.make(30)
		var words := Ui.words("", Ui.BODY)
		words.size_flags_horizontal = SIZE_EXPAND_FILL
		var n := Ui.words("", Ui.BODY, Ui.BONE, Ui.BOLD)
		for c: Control in [icon, words, n]:
			line.add_child(c)
		_needs.append([line, icon, words, n])
		col.add_child(line)


func _ready() -> void:
	Events.view_changed.connect(func(_w: String) -> void:
		if visible:
			_draw_list())


func open(args: Dictionary) -> void:
	_here = str(args.get("station", _near()))
	_show = 0
	_draw_list()
	# begin on the first thing that can be made now
	_at = 0
	for i in _rows.size():
		if _state(_recipes[i])[0] == "":
			_at = i
			break


func first() -> Control:
	return _rows[_at] if _rows[_at].visible else Menus.first_button(_scroll)


func hints() -> Array:
	return [["accept", "Make" if _state(_recipes[_at])[0] == "" else ""]].filter(func(h: Array) -> bool: return h[1] != "")


func on_menu(a: String) -> bool:
	if a in ["page_next", "page_previous"]:
		_show = posmod(_show + (1 if a == "page_next" else -1), ORDER.size() + 1)
		_draw_list()
		_scroll.scroll_vertical = 0
		Menus.first_button(_scroll).grab_focus()
		return true
	return false


## The station the hero is standing at, from what the interact button offers and from the zone's own list.
func _near() -> String:
	if Play.world and Play.world.has_method(&"station_near"):
		return str(Play.world.call(&"station_near", Play.hero.global_position))
	if Play.hero:
		for s: Dictionary in GameData.table("console").stations:
			if s.zone == Play.zone and Vector2(Play.hero.global_position.x - s.x, Play.hero.global_position.z - s.z).length() < float(s.r):
				return s.kind
	return ""


## [why it cannot be made now or "", a word or two for the list, "level", "need" or "place"]
func _state(r: Dictionary) -> Array:
	var names: Dictionary = GameData.table("console").stationNames
	if Play.level() < int(r.get("level", 1)):
		return ["You need to be level %d." % int(r.get("level", 1)), "Level %d" % int(r.get("level", 1)), "level"]
	for n: Dictionary in r.inputs:
		if Play.count(n.id) < int(n.n):
			return ["You are short of what is marked below.", "Short", "need"]
	if r.station != "hand" and r.station != _here:
		return ["You have everything. Make it at: %s." % _where(r.station), names[r.station], "place"]
	return ["", "Ready", ""]


## A station by its own name in this land, if there is one here.
func _where(kind: String) -> String:
	for s: Dictionary in GameData.table("console").stations:
		if s.kind == kind and s.zone == Play.zone:
			return s.name
	for s: Dictionary in GameData.table("console").stations:
		if s.kind == kind:
			return "%s, %s" % [s.name, GameData.table("console").zones[s.zone].name]
	return GameData.table("console").stationNames[kind]


func _draw_list() -> void:
	var names: Dictionary = GameData.table("console").stationNames
	_station.text = "Everything" if _show == 0 else str(names[ORDER[_show - 1]])
	for s: String in _heads:
		_heads[s].visible = _show == 0 or ORDER[_show - 1] == s
	for i in _rows.size():
		var r := _recipes[i]
		_rows[i].visible = _show == 0 or ORDER[_show - 1] == r.station
		var s := _state(r)
		var note: Label = _rows[i].get_meta("note")
		note.text = s[1]
		note.add_theme_color_override("font_color", Ui.BETTER if s[0] == "" else (Ui.GOLD if s[2] == "place" else Ui.DUST))
		(_rows[i].get_meta("name") as Label).add_theme_color_override("font_color", Ui.BONE if s[2] in ["", "place"] else Ui.DUST)
	_tell()


func _tell() -> void:
	var r := _recipes[_at]
	_card.show_item(r.out)
	var s := _state(r)
	_why.text = s[0] if s[0] else "Ready to make."
	_why.add_theme_color_override("font_color", Ui.BETTER if s[0] == "" else (Ui.GOLD if s[2] == "place" else Ui.WORSE))
	for i in _needs.size():
		var line: Array = _needs[i]
		line[0].visible = i < r.inputs.size()
		if line[0].visible:
			var n: Dictionary = r.inputs[i]
			var have := Play.count(n.id)
			line[1].show_item(n.id)
			line[2].text = GameData.item(n.id).get("name", n.id)
			line[3].text = "%d of %d" % [have, int(n.n)]
			line[3].add_theme_color_override("font_color", Ui.BETTER if have >= int(n.n) else Ui.WORSE)
	if menus.screen == "craft":
		menus.rehint()


func _make(i: int) -> void:
	if _busy:
		return
	var r := _recipes[i]
	var s := _state(r)
	if s[0]:
		Play.say(s[0], "bad")
		return
	_busy = true
	var answer: Dictionary = await Play.ask("craft", {"recipe": r.id, "station": _here if _here else "hand"})
	_busy = false
	if answer.has("error"):
		Play.say(answer.error, "bad")
	else:
		Play.say("Made: %s." % r.name, "good")
