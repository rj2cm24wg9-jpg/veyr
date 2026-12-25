extends MenuScreen
## The three places. For loading, an empty place cannot be chosen; for a new journey, one that is taken asks first.
## args: for ("load" or "new"), who (the newcomer, for "new")

var _rows: Array[Button] = []
var _all: Array[Dictionary] = []
var _new := false
var _who: Dictionary = {}


func _init() -> void:
	var col := Ui.column(12)
	add_child(col)
	Ui.fill(col)
	for i in Journeys.SLOTS:
		var b := Ui.button("", _pick.bind(i))
		b.custom_minimum_size.y = 84
		b.add_theme_font_size_override("font_size", Ui.HEAD + 2)
		_rows.append(b)
		col.add_child(b)


func open(args: Dictionary) -> void:
	_new = args.get("for", "") == "new"
	_who = args.get("who", {})
	title = "Where shall it be kept?" if _new else "Load a journey"
	_all = Journeys.all()
	var zones: Dictionary = GameData.table("console").zones
	for i in _rows.size():
		var j := _all[i]
		_rows[i].text = Journeys.words(j)
		if not j.empty and not j.unread:
			_rows[i].text += "\n%s,  last played %s" % [zones.get(j.zone, {}).get("name", ""), Time.get_datetime_string_from_unix_time(j.at, true).left(16)]
		_rows[i].disabled = not _new and (j.empty or j.unread)
		_rows[i].focus_mode = FOCUS_NONE if _rows[i].disabled else FOCUS_ALL


func first() -> Control:
	if _new:
		for i in _rows.size():
			if _all[i].empty:
				return _rows[i]
	return Menus.first_button(self)


func hints() -> Array:
	return [["accept", "Begin here" if _new else "Load"]]


func _pick(i: int) -> void:
	var j := _all[i]
	if not _new:
		Journeys.go_on(get_tree(), j.slot)
	elif j.empty:
		_begin(j.slot)
	else:
		menus.open("confirm", {"title": "This place is taken", "text": "%s.\nIt will be set aside, not deleted, and your new journey begins here." % Journeys.words(j), "yes": "Begin here", "act": _begin.bind(j.slot)})


func _begin(slot: int) -> void:
	var why := Journeys.begin(get_tree(), slot, _who)
	if why:
		Game.say(why, "bad", 6.0)
