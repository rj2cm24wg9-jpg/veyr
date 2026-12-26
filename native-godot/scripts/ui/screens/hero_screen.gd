class_name HeroScreen
extends MenuPage
## Who the hero of this journey is: the creator of the web game (Creator in web/src/App.tsx), with the five people (PersonLook)
## in place of build, hair and beard. Asked once, when a journey has nobody yet. Up and down go through the rows, left and
## right change them, LB and RB turn the hero about. It is left by its last row alone.

## The web game's words.
const TITLE := "The Unmarked"
const ABOUT := "No class, no mark. The seals do not know you."
const CONFIRM := "Wake in Hearthfen"
## Rows that are changed with left and right: what a look calls it, what the player reads, the colours to choose from.
const COLOURS := [["skin", "Skin", PersonLook.SKINS], ["hairColor", "Hair", PersonLook.STRANDS], ["coat", "Coat", PersonLook.COATS]]
const PICTURE := 0.38 ## of the width
const TURN := PI / 4

signal chosen(look: Dictionary)

var look := {}
var _room: Vector2
var _figure: HeroFigure
var _picture: Control
var _facing := 0.35
var _rows := {} ## the changing rows by name
var _board: PadBoard
var _sides := HBoxContainer.new()
## The way the stick has already been taken, until it comes back.
var _pushed := ""


static func make(start: Dictionary, room: Vector2) -> HeroScreen:
	var s := HeroScreen.new()
	s.look = PersonLook.kept(start if start else {"who": PersonLook.PEOPLE[0]})
	s._room = room
	return s


func _ready() -> void:
	size_flags_horizontal = Control.SIZE_EXPAND_FILL
	add_child(_sides)
	_sides.add_theme_constant_override("separation", 18)
	_picture = _stage()
	_sides.add_child(_picture)
	var list := VBoxContainer.new()
	list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	list.add_theme_constant_override("separation", 6)
	_sides.add_child(list)
	var about := Label.new()
	about.text = ABOUT
	about.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	list.add_child(about)
	list.add_child(_changing("who", "Hero"))
	for c: Array in COLOURS:
		list.add_child(_changing(c[0], c[1]))
	_rows["name"] = row("Name", Net.my_name, Ui.BONE, _write)
	list.add_child(_rows["name"])
	_rows["done"] = row(CONFIRM, "", Ui.GOLD, func() -> void: chosen.emit(look))
	list.add_child(_rows["done"])
	MenuFocus.chain(MenuFocus.buttons(list))
	_tell()
	_light("who")


func title() -> String:
	return TITLE if not _board else "Your name"


func hints() -> Array:
	if _board:
		return [[0, "Enter", "Type"], [Pad.MENU, "Escape", _board.finish_word], [1, "", "Back"]]
	return [[0, "Enter", "Choose"], [14, "Left", ""], [15, "Right", "Change"], [Pad.LB, "[", ""], [5, "]", "Turn"]]


func takes(a: String) -> bool:
	if _board:
		if a == "dodge":
			_back()
		return true # the board hears the rest itself
	if a in ["hotNext", "hotPrevious"]:
		_facing += TURN if a == "hotNext" else -TURN
	elif a in ["dodge", "pause"]:
		_light("done") # somebody has to wake up: shown the way instead of let out
	else:
		return false
	return true


func _process(dt: float) -> void:
	if _pushed and not Input.is_action_pressed(_pushed):
		_pushed = ""
	# with large text the rows scroll: the hero stays in sight, head to foot
	var scroll := get_parent().get_parent() as ScrollContainer
	if scroll:
		_picture.position.y = clampf(scroll.scroll_vertical, 0.0, maxf(0.0, _sides.size.y - _picture.size.y))
	_figure.rotation.y = lerpf(_figure.rotation.y, _facing, 1.0 - exp(-10.0 * dt))


func _change(id: String, by: int) -> void:
	if id == "who":
		var at := PersonLook.PEOPLE.find(PersonLook.of(look))
		# each comes with their own colours
		look = PersonLook.kept({"who": PersonLook.PEOPLE[posmod(at + by, PersonLook.PEOPLE.size())]})
	else:
		look[id] = posmod(int(look[id]) + by, _colours(id).size())
	_figure.be(look)
	_tell()


func _colours(id: String) -> Array:
	for c: Array in COLOURS:
		if c[0] == id:
			return c[2]
	return []


func _tell() -> void:
	(_rows["who"].get_node("Value") as Label).text = "‹  %s  ›" % PersonLook.NAMES[PersonLook.of(look)]
	for c: Array in COLOURS:
		var b: Button = _rows[c[0]]
		var n := clampi(int(look[c[0]]), 0, c[2].size() - 1)
		(b.get_node("Value") as Label).text = "‹  %d of %d  ›" % [n + 1, c[2].size()]
		(b.get_node("Colour") as ColorRect).color = c[2][n]


func _changing(id: String, words: String) -> Button:
	var b := row(words, " ", Ui.BONE, _change.bind(id, 1))
	b.get_child(0).name = "Value"
	if id != "who":
		var colour := ColorRect.new()
		colour.name = "Colour"
		colour.mouse_filter = Control.MOUSE_FILTER_IGNORE
		b.add_child(colour)
		colour.set_anchors_and_offsets_preset(Control.PRESET_CENTER_LEFT)
		colour.offset_left = 92
		colour.offset_right = 140
		colour.offset_top = -11
		colour.offset_bottom = 11
		var edge := ReferenceRect.new() # dark hair on dark soot
		edge.editor_only = false
		edge.border_color = Ui.DUST
		edge.border_width = 2.0
		edge.mouse_filter = Control.MOUSE_FILTER_IGNORE
		edge.set_anchors_preset(Control.PRESET_FULL_RECT)
		colour.add_child(edge)
	b.gui_input.connect(func(e: InputEvent) -> void:
		for by: int in [-1, 1]:
			var way := "ui_left" if by < 0 else "ui_right"
			if e.is_action_pressed(way, true):
				# one push is one step: a held stick (MenuRepeat's InputEventAction) would spin past what was wanted
				if not e is InputEventAction and not (e is InputEventJoypadMotion and _pushed == way):
					_change(id, by)
				if e is InputEventJoypadMotion:
					_pushed = way
				b.accept_event())
	_rows[id] = b
	return b


func _light(id: String) -> void:
	(_rows[id] as Button).grab_focus()


# ------------------------------------------------------------------ the name, which is also the one friends read

func _write() -> void:
	_sides.hide()
	_board = PadBoard.make(Net.my_name, Net.NAME_MAX, "Keep", _room, PadBoard.NAME)
	_board.done.connect(func(t: String) -> void:
		Net.rename(t)
		_back())
	add_child(_board)
	turned.emit()


func _back() -> void:
	remove_child(_board)
	_board.queue_free()
	_board = null
	(_rows["name"].get_child(0) as Label).text = Net.my_name
	_sides.show()
	_light("name")
	turned.emit()


# ------------------------------------------------------------------ the hero, in a small world of their own

func _stage() -> Control:
	var box := SubViewportContainer.new()
	box.stretch = true
	box.custom_minimum_size = Vector2(floorf(_room.x * PICTURE), minf(_room.y, 420.0))
	box.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
	box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var view := SubViewport.new()
	view.own_world_3d = true
	view.transparent_bg = true
	view.msaa_3d = Viewport.MSAA_2X
	box.add_child(view)
	var air := WorldEnvironment.new()
	air.environment = Environment.new()
	air.environment.background_mode = Environment.BG_COLOR
	air.environment.background_color = Color(0, 0, 0, 0)
	air.environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	air.environment.ambient_light_color = Color("9a8fb8") # cool violet shadows, warm amber light
	air.environment.ambient_light_energy = 1.1
	view.add_child(air)
	var lamp := DirectionalLight3D.new()
	lamp.light_color = Color("ffdcae")
	lamp.light_energy = 1.3
	lamp.rotation = Vector3(-0.5, 0.25, 0)
	view.add_child(lamp)
	var eye := Camera3D.new()
	eye.fov = 28
	eye.position = Vector3(0, 0.93, 4.05)
	view.add_child(eye)
	_figure = HeroFigure.new(look)
	_figure.rotation.y = _facing
	view.add_child(_figure)
	return box
