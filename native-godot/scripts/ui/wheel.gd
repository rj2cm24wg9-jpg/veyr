class_name Wheel
extends CanvasLayer
## The ring of weapons and tools: hold the button that changes weapon, lean the right stick at one, let go. Time does not
## stop and the left stick still walks. A quick press is still a plain change.

const HOLD := 0.28
const PLACES := 8
const R := 172.0

var open := false

var _face := Control.new()
var _icons: Array[ItemIcon] = []
var _held := 0.0
var _down := false
var _stacks: Array[Dictionary] = []
var _at := -1


func _ready() -> void:
	layer = 15
	_face.theme = Ui.theme()
	_face.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_face.visible = false
	add_child(_face)
	Ui.fill(_face)
	_face.draw.connect(_draw_ring)
	for i in PLACES:
		var icon := ItemIcon.make(64)
		_icons.append(icon)
		_face.add_child(icon)
	Pad.action.connect(func(a: String, down: bool) -> void:
		if a == "swap":
			_down = down
			_held = 0.0
			if not down and open:
				_choose())
	Events.screen_opened.connect(func(_s: String) -> void: _shut())


func _process(dt: float) -> void:
	if not _down or not Game.playing or Game.hero == null:
		return
	_held += dt
	if not open:
		if _held > HOLD:
			_open()
		return
	var v := Input.get_vector("look_left", "look_right", "look_up", "look_down", 0.0)
	if v.length() > 0.5:
		var to := posmod(roundi((v.angle() + PI / 2) / TAU * PLACES), PLACES)
		if to != _at and to < _stacks.size():
			_at = to
			Pad.rumble(0.0, 0.25, 0.04)
			_face.queue_redraw()


func _open() -> void:
	_stacks.clear()
	_at = -1
	for s: Dictionary in Game.items():
		if GameData.item(s.def).get("slot", "") == "main" and _stacks.size() < PLACES:
			if s.equipped:
				_at = _stacks.size()
			_stacks.append(s)
	if _stacks.size() < 2:
		_down = false
		return
	open = true
	Pad.look_taken = true
	_face.visible = true
	for i in PLACES:
		_icons[i].visible = i < _stacks.size()
		if i < _stacks.size():
			_icons[i].show_item(_stacks[i].def)
			_icons[i].size = Vector2(64, 64)
			_icons[i].position = _face.size * 0.5 + _way(i) * R - Vector2(32, 32)
	_face.queue_redraw()


func _way(i: int) -> Vector2:
	return Vector2.UP.rotated(i * TAU / PLACES)


func _choose() -> void:
	var s: Dictionary = _stacks[_at] if _at >= 0 else {}
	_shut()
	if not s.is_empty() and not s.equipped:
		var r: Dictionary = await Game.ask("equip", {"uid": s.uid})
		if r.has("error"):
			Game.say(r.error, "bad")


func _shut() -> void:
	open = false
	_down = false
	Pad.look_taken = false
	_face.visible = false


func _exit_tree() -> void:
	Pad.look_taken = false


func _draw_ring() -> void:
	var mid := _face.size * 0.5
	for i in PLACES:
		var a := i * TAU / PLACES - PI / 2
		var lit := i == _at
		var there := i < _stacks.size()
		_face.draw_arc(mid, R, a - 0.36, a + 0.36, 20, Color(Ui.SOOT_LIT if lit else Ui.SOOT, 0.92 if there else 0.5), 96.0, true)
		_face.draw_arc(mid, R - 48, a - 0.36, a + 0.36, 20, Ui.GOLD if lit else Color(Ui.COPPER, 0.6 if there else 0.25), 4.0 if lit else 1.5, true)
		_face.draw_arc(mid, R + 48, a - 0.36, a + 0.36, 20, Ui.GOLD if lit else Color(Ui.COPPER, 0.6 if there else 0.25), 4.0 if lit else 1.5, true)
	if _at < 0:
		return
	var d := GameData.item(_stacks[_at].def)
	_word(str(d.name), mid + Vector2(0, -6), Ui.HEAD, Ui.rarity(d))
	_word("Tier %d pick" % int(d.tier) if d.family == "pick" else "Damage %d" % int(d.damage), mid + Vector2(0, 20), Ui.HUD, Ui.DUST)


func _word(text: String, at: Vector2, size: int, color: Color) -> void:
	var wide := (R - 50.0) * 2.0
	while size > Ui.SMALL and Ui.BOLD.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, size).x > wide:
		size -= 1
	var from := at - Vector2(wide * 0.5, 0)
	_face.draw_string_outline(Ui.BOLD, from, text, HORIZONTAL_ALIGNMENT_CENTER, wide, size, 7, Color(Ui.SOOT, 0.92))
	_face.draw_string(Ui.BOLD, from, text, HORIZONTAL_ALIGNMENT_CENTER, wide, size, color)
