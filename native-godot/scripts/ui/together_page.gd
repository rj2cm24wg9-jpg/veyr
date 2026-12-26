class_name TogetherPage
extends VBoxContainer
## Playing together, for a stick and two buttons: open our world, find or type in a friend's, see who is here, write to
## them, and read what the network did.

## Back to the game.
signal done
## Another view, with other buttons.
signal turned
## It is being drawn anew (true), and stands again with a row lit (false).
signal drawn(anew: bool)

const GOLD := Color("c79a45")
const PALE := Color("a79fae")
const PHRASES := ["Hello!", "Come to me.", "Wait for me.", "Follow me.", "Help!", "Ready.", "Well fought.", "Let us dig.", "I must go. Farewell!"]
const TITLES := {"main": "Play together", "talk": "Write to friends", "write": "Write to friends", "name": "Your name", "address": "A friend's address", "details": "Connection details"}

## "main" or "talk": the view it opened with, which B leaves.
var root := "main"
var view := ""

var _room := Vector2(600, 400)
var _note := ""
var _worlds: Array[Dictionary] = []
var _sure_of := 0 ## whom, by network id, the next press sends away; 1 is our own world
var _board: PadBoard
var _details: Label
var _clock := 0.0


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
		go("talk" if view == "write" else "main")
		return true
	if a == "talk" and not Pad.using_pad: # Enter opens this page, but in here it chooses
		return true
	return a in ["erase", "space", "hotNext", "hotPrevious"]


func go(to: String) -> void:
	view = to
	_sure_of = 0
	_show("")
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
	var short := func(w: Dictionary) -> Array: return [w.address, w.port, w.name, w.players, w.proto]
	var news := worlds.map(short) != _worlds.map(short)
	_worlds = worlds.duplicate(true)
	if news and view == "main":
		_again()


func _process(dt: float) -> void:
	_clock += dt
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
			go("main"))
		"address": _letters(Net.last_address if Net.last_address else _near_us(), 21, "Join", func(t: String) -> void:
			_note = Net.join(t)
			go("main"), PadBoard.NUMBERS)
		"details":
			_details = _text("\n".join(Net.report()), PALE)
	var rows := _rows()
	if not rows.is_empty():
		MenuFocus.chain(rows)
		# a row that has gone hands over to the first, never to whatever now stands in its place: that may be "Close my world"
		var at := 0
		for i in rows.size():
			if str(rows[i].get_meta("row")) == lit:
				at = i
		rows[at].grab_focus()
	drawn.emit(false)


func _rows() -> Array[Button]:
	return MenuFocus.buttons(self)


func _main() -> void:
	if _note:
		_text(_note, GOLD)
	match Net.state:
		Net.ALONE:
			_text("Up to four consoles on the same home network can share a world.")
			_row("open", "Open my world to friends", func() -> void:
				_note = Net.open()
				_again())
			for w in _worlds:
				var same: bool = w.proto == Net.proto
				var full: bool = w.players >= w.max
				_row("world " + str(w.address), "%s's world   (%s)" % [w.name if w.name else "A friend", "%d of %d%s" % [w.players, w.max, ", full" if full else ""] if same else "another version of the game"], func() -> void:
					_note = Net.join("%s:%d" % [w.address, w.port])
					_again())
			if _worlds.is_empty():
				_text("Looking for open worlds on this network...", PALE)
			_row("address", "Join by address", go.bind("address"))
			_row("name", "Your name:  " + Net.my_name, go.bind("name"))
		Net.JOINING:
			_text("Knocking at %s..." % Net.last_address)
			_row("cancel", "Give up", Net.leave)
		_:
			if Net.shut():
				_text("The network went away. Your world opens again when it is back.")
			elif Net.is_host():
				_text("Your world is open. Friends will find it, or can join by address:  " + _where_we_are())
			else:
				_text("You are in %s's world. What you earn here is yours; your own hill waits as you left it." % Net.name_of(1))
			_text("Here: " + ", ".join(Net.roster.values().map(func(r: Dictionary) -> String: return str(r.name))))
			_row("talk", "Write to friends", go.bind("talk"))
			if Net.is_host():
				for id: int in Net.roster:
					if id != 1:
						_row("away %d" % id, ("Press again to send %s away" if _sure_of == id else "Send %s away") % Net.name_of(id), _send_away.bind(id))
				_row("close", "Press again to close it for everybody" if _sure_of == 1 else "Close my world", _close)
			else:
				_row("close", "Go back to my own world", Net.leave)
	_row("details", "Connection details", go.bind("details"))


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


func _letters(start: String, most: int, finish: String, act: Callable, lines: Array = PadBoard.LETTERS) -> void:
	_board = PadBoard.make(start, most, finish, _room, lines)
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
	b.pressed.connect(act)
	add_child(b)


func _text(words: String, color := Color("e8e0d0")) -> Label:
	var l := Label.new()
	l.text = words
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.add_theme_color_override("font_color", color)
	add_child(l)
	return l
