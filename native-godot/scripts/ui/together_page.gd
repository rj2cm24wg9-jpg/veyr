class_name TogetherPage
extends VBoxContainer
## Playing together, for a stick and two buttons: open our world, find a friend's or type in its code, let in whoever knocks,
## see who is here, write to them, and read what the network did.

## Back to the game.
signal done
## Another view, with other buttons.
signal turned
## It is being drawn anew (true), and stands again with a row lit (false).
signal drawn(anew: bool)

const GOLD := Ui.GOLD
const PALE := Ui.DUST
const PHRASES := ["Hello!", "Come to me.", "Wait for me.", "Follow me.", "Help!", "Ready.", "Well fought.", "Let us dig.", "I must go. Farewell!"]
const TITLES := {"main": "Play together", "talk": "Write to friends", "write": "Write to friends", "name": "Your name", "code": "Enter world code", "advanced": "Advanced", "address": "A friend's address", "details": "Connection details"}
## Where B leads from each of the others.
const UP := {"write": "talk", "address": "advanced", "details": "advanced"}
## Seconds in which a row that has come under the thumb by itself does not answer: whoever presses twice meant the one before
## it, and "Give up", "Not now" or "Open my world" may stand in its place. A row that the player walks to answers at once.
const CALM := 0.35
## A thumb that goes on drumming goes on being ignored, but not longer than this.
const CALM_MOST := 1.0

## "main" or "talk": the view it opened with, which B leaves.
var root := "main"
var view := ""
## Opened because somebody knocks: once everybody has been answered it is back to the game.
var at_door := false

var _room := Vector2(600, 400)
var _note := ""
var _worlds: Array[Dictionary] = []
var _sure_of := 0 ## whom, by network id, the next press sends away; 1 is our own world
var _board: PadBoard
var _details: Label
var _clock := 0.0
var _calm := 0.0
var _calm_most := 0.0
var _deaf := false
var _under := "" ## the row that came under the thumb
var _was := -1 ## Net.state when it was last drawn


## `room`: how wide it is, and how tall it can be before it has to be scrolled.
static func make(first: String, room: Vector2) -> TogetherPage:
	var p := TogetherPage.new()
	p.root = first
	p._room = room
	return p


func _ready() -> void:
	add_theme_constant_override("separation", 6)
	size_flags_horizontal = Control.SIZE_EXPAND_FILL
	Net.changed.connect(_on_changed)
	Net.said.connect(func(text: String) -> void:
		_note = text
		_again())
	Net.heard.connect(func(_who: String, _text: String) -> void:
		if view == "talk":
			_again())
	Net.finder.found.connect(_on_found)
	_seek()
	go(root)


func _exit_tree() -> void:
	if Net.state == Net.ALONE:
		Net.finder.stop()


func title() -> String:
	return TITLES[view]


func hints() -> Array:
	if _board:
		return _board.hints()
	return [[1, "Escape", "Back"]] if view == "details" else [[0, "Enter", "Choose"], [1, "Escape", "Back"]]


## True if the button meant something in here.
func takes(a: String) -> bool:
	if _board and _board.takes(a):
		return true
	if (a == "dodge" or a == "pause" and not Pad.using_pad) and view != root: # B, or Esc
		go(UP.get(view, "main"))
		return true
	if a == "talk" and not Pad.using_pad: # Enter opens this page, but in here it chooses
		return true
	return a in ["erase", "space", "hotNext", "hotPrevious"]


func go(to: String) -> void:
	# A on "Keep" or "Join" leaves the thumb where "Open my world" comes to stand, as if a row had gone
	var thumb := "key" if _board and Input.is_action_just_released("ui_accept") else ""
	view = to
	_sure_of = 0
	_show(thumb)
	turned.emit()


func _again() -> void:
	# a letter board is not drawn again under the player's thumb
	if not _board and is_inside_tree():
		var lit := get_viewport().gui_get_focus_owner()
		_show(str(lit.get_meta("row", "")) if lit and is_ancestor_of(lit) else "")


func _seek() -> void:
	if Net.state == Net.ALONE and not Net.finder.looking():
		_worlds = []
		var err := Net.finder.look()
		if err != OK:
			Net.note("cannot search for worlds: " + error_string(err))


func _on_changed() -> void:
	_seek()
	_again()


func _on_found(worlds: Array[Dictionary]) -> void:
	var short := func(w: Dictionary) -> Array: return [w.address, w.port, w.name, w.code, w.players, w.proto]
	var news := worlds.map(short) != _worlds.map(short)
	_worlds = worlds.duplicate(true)
	if news and view == "main":
		_again()


func _process(dt: float) -> void:
	_clock += dt
	_calm -= dt
	_calm_most -= dt
	if _details and _clock > 1.0:
		_clock = 0.0
		_details.text = "\n".join(Net.report())


func _show(lit: String) -> void:
	_board = null
	_details = null
	drawn.emit(true)
	for c in get_children():
		remove_child(c)
		c.queue_free()
	match view:
		"main": _main()
		"talk": _talk()
		"write": _letters("", Net.TEXT_MAX, "Send", _send)
		"name": _letters(Net.my_name, Net.NAME_MAX, "Keep", func(t: String) -> void:
			Net.rename(t)
			go("main"), PadBoard.NAME)
		"code": _letters("", Net.CODE, "Join", func(t: String) -> void:
			_note = Net.join_code(t)
			go("main"), PadBoard.CODE, "Six letters and numbers, from the friend who made the world.")
		"advanced": _advanced()
		"address": _letters(Net.last_address if Net.last_address else _near_us(), 21, "Join", func(t: String) -> void:
			_note = Net.join(t)
			go("main"), PadBoard.NUMBERS)
		"details":
			_details = _text("\n".join(Net.report()), PALE)
	var rows := _rows()
	if not rows.is_empty():
		MenuFocus.chain(rows)
		# a row that has gone hands over to the first, never to whatever now stands in its place: that may be "Close my world".
		# Nor to "Let ... in": whoever is let in is somebody the host has read the name of.
		var at := 0
		while lit and str(rows[at].get_meta("row")).begins_with("in ") and at < rows.size() - 1:
			at += 1
		for i in rows.size():
			if str(rows[i].get_meta("row")) == lit:
				at = i
		rows[at].grab_focus()
		var there := str(rows[at].get_meta("row"))
		if there != lit and (lit or _was not in [-1, Net.state]):
			_calm = CALM
			_calm_most = CALM_MOST
			_under = there
	_was = Net.state
	drawn.emit(false)


func _rows() -> Array[Button]:
	return MenuFocus.buttons(self)


func _main() -> void:
	for id: int in Net.asking:
		var who: String = Net.asking[id].name
		_text("%s wants to join" % who, GOLD)
		_row("in %d" % id, "Let %s in" % who, _answer.bind(id, true))
		_row("out %d" % id, "Not now", _answer.bind(id, false))
	if _note:
		_text(_note, GOLD)
	match Net.state:
		Net.ALONE:
			_text("Up to four consoles on the same home network can share a world.")
			_row("open", "Open my world", func() -> void:
				_note = Net.open()
				_again())
			for w in _worlds:
				var same: bool = w.proto == Net.proto
				var full: bool = w.players >= w.max
				_row("world " + str(w.address), "%s   (%s)" % [Net.named(w.name if w.name else "A friend"), "%d of %d%s" % [w.players, w.max, ", full" if full else ""] if same else "another version of the game"], func() -> void:
					_note = Net.join("%s:%d" % [w.address, w.port])
					_again())
			if _worlds.is_empty():
				_text("Looking for open worlds on this network...", PALE)
			_row("code", "Enter world code", go.bind("code"))
			_row("name", "Your name:  " + Net.my_name, go.bind("name"))
		Net.JOINING:
			_text(Net.waiting_for())
			_row("cancel", "Give up", Net.leave)
		_:
			if Net.shut():
				_text("The network went away. Your world opens again when it is back.")
			elif Net.is_host():
				_code(Net.code)
				_text("Give this code to your friends. They also find your world by itself, in their list.")
			else:
				_text("You are in %s. What you earn here is yours; your own hill waits as you left it." % Net.realm())
			_text("Here: " + ", ".join(Net.roster.values().map(func(r: Dictionary) -> String: return str(r.name))))
			_row("talk", "Write to friends", go.bind("talk"))
			if Net.is_host():
				for id: int in Net.roster:
					if id != 1:
						_row("away %d" % id, ("Press again to send %s away" if _sure_of == id else "Send %s away") % Net.name_of(id), _send_away.bind(id))
				_row("close", "Press again to close it for everybody" if _sure_of == 1 else "Close my world", _close)
			else:
				_row("close", "Go back to my own world", Net.leave)
	_row("advanced", "Advanced", go.bind("advanced"))


## What only somebody whose consoles do not find each other needs.
func _advanced() -> void:
	_text("This console's address:  " + _where_we_are())
	if Net.state == Net.ALONE:
		_row("address", "Join by address", go.bind("address"))
	_row("details", "Connection details", go.bind("details"))


func _answer(id: int, yes: bool) -> void:
	Net.answer(id, yes)
	if at_door and Net.asking.is_empty():
		done.emit()


## A world's code, to be read out across a room.
func _code(code: String) -> void:
	var l := _text(code, GOLD)
	l.add_theme_font_override("font", Ui.SERIF)
	l.add_theme_font_size_override("font_size", Ui.TITLE)


func _talk() -> void:
	if not Net.shared():
		_text("Nobody is here to read that yet.")
		_row("main", "Play together", func() -> void:
			root = "main" # B leaves it from there
			go("main"))
		return
	for l in Net.lines.slice(-5):
		_text(l.text if l.who == "" else "%s: %s" % [l.who, l.text], PALE if l.who == "" else GOLD)
	if _note:
		_text(_note)
	_row("write", "Write a message", go.bind("write"))
	for p: String in PHRASES:
		_row(p, p, _send.bind(p))


func _letters(start: String, most: int, finish: String, act: Callable, lines: Array = PadBoard.LETTERS, empty := "") -> void:
	_board = PadBoard.make(start, most, finish, _room, lines)
	_board.empty = empty
	_board.done.connect(act)
	add_child(_board)


func _send(text: String) -> void:
	_note = Net.write_line(text)
	if _note:
		go("talk")
	else:
		done.emit()


func _send_away(id: int) -> void:
	if _sure_of == id:
		_sure_of = 0
		Net.send_away(id)
	else:
		_sure_of = id
	_again()


## With friends in it, only when pressed twice.
func _close() -> void:
	if Net.shared() and _sure_of != 1:
		_sure_of = 1
		_again()
	else:
		Net.leave()


func _where_we_are() -> String:
	var mine := Net.addresses()
	return mine[0] if mine else "this console has no network address"


## A friend's address begins like ours.
func _near_us() -> String:
	var mine := Net.addresses()
	return mine[0].left(mine[0].rfind(".") + 1) if mine else ""


func _row(id: String, words: String, act: Callable) -> void:
	var b := Button.new()
	b.text = words
	b.set_meta("row", id)
	b.custom_minimum_size.y = 46
	b.alignment = HORIZONTAL_ALIGNMENT_LEFT
	b.clip_text = true
	# judged when the press begins: one that is held would outlast the calm
	b.button_down.connect(func() -> void: _deaf = id == _under and _calm > 0.0 and _calm_most > 0.0)
	b.pressed.connect(func() -> void:
		if _deaf:
			_deaf = false
			_calm = CALM
		else:
			act.call())
	add_child(b)


func _text(words: String, color := Ui.BONE) -> Label:
	var l := Label.new()
	l.text = words
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.add_theme_color_override("font_color", color)
	add_child(l)
	return l
