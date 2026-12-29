class_name FriendHud
extends CanvasLayer
## What the screen shows of friends beside the HUD: the card of whoever lies there and how long they have, the bar of whoever
## pulls somebody up, and which way a friend out of sight is. Words are the web game's (DeathScreen in App.tsx, and the
## marker in web/src/game/play/remote.ts); the notes ask that whoever is down sees who comes and how long is left.

## The web's marker: shown from this far on, on an egg round the middle of the picture.
const MARK_FROM := 4.0
const MARK_ROUND := Vector2(0.16, 0.23)
const MARK_MIDDLE := 0.43
const SEEN := 0.95
## What the HUD has inside the safe area: a boss's name and bar at the top, the hotbar and a line over it at the foot.
const TOP := 58.0
const FOOT := 104.0
const CLEAR := 8.0 ## between two plates
const APART := 5.0 ## between two marks

var rescue: Rescue

var _root := Control.new()
var _card := PanelContainer.new()
var _says := Ui.words("", Ui.BODY, Ui.BONE)
var _who := Ui.words("", Ui.HUD, Ui.GOLD)
var _time := Ui.words("", Ui.HUD, Ui.BONE)
var _bleed := ProgressBar.new()
var _pull := ProgressBar.new()
var _help := PanelContainer.new()
var _help_says := Ui.words("", Ui.HUD, Ui.BONE)
var _help_bar := ProgressBar.new()
var _marks: Dictionary[int, Mark] = {}


func _ready() -> void:
	_root.set_anchors_preset(Control.PRESET_FULL_RECT)
	_root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_root.theme = Ui.theme()
	add_child(_root)
	for b: Array in [[_bleed, Ui.BLOOD], [_pull, Ui.GOLD], [_help_bar, Ui.GOLD]]:
		_dress(b[0], b[1])
	var rows := Ui.column(8)
	var title := Ui.words("You fell", Ui.TITLE, Ui.BONE, Ui.SERIF)
	_says.text = "A companion can reach you and pull you up, or you can wake now."
	for l: Label in [title, _says, _who, _help_says]:
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_says.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	var clock := Ui.row(12)
	_bleed.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	clock.add_child(_bleed)
	clock.add_child(_time)
	var wake := Ui.row(10)
	wake.alignment = BoxContainer.ALIGNMENT_CENTER
	wake.add_child(PadGlyph.fixed(0, "E"))
	wake.add_child(Ui.words("Wake", Ui.HUD))
	for c: Control in [title, _says, clock, _who, _pull, wake]:
		rows.add_child(c)
	_card.add_child(rows)
	var help := Ui.column(8)
	var hold := Ui.row(10)
	hold.alignment = BoxContainer.ALIGNMENT_CENTER
	hold.add_child(PadGlyph.of("interact"))
	hold.add_child(_help_says)
	help.add_child(hold)
	help.add_child(_help_bar)
	_help.add_child(help)
	for p: PanelContainer in [_card, _help]:
		p.add_theme_stylebox_override("panel", Ui.plate(0.86, 18))
		p.visible = false
		_root.add_child(p)


func _process(_dt: float) -> void:
	var main := rescue.coop.main
	visible = main.hud.screen == ""
	if not visible:
		return
	var view := get_viewport().get_visible_rect().size
	var fit := HudLayout.measure(view, Settings.part("safe_area"))
	var wide: float = fit.boss
	var side: float = fit.edge.x + fit.side + HudLayout.GAP
	# the middle of the picture, clear of the HUD on all four sides
	var room := Rect2(side, fit.edge.y + TOP, view.x - side * 2.0, view.y - fit.edge.y * 2.0 - TOP - FOOT)
	var door := main.hud._door
	if door.is_visible_in_tree(): # somebody asks to come in: that is read first
		room = room.grow_side(SIDE_TOP, minf(0.0, room.position.y - door.get_global_rect().end.y - CLEAR))
	_card.visible = rescue.down
	_help.visible = rescue.helping != 0
	if _card.visible:
		_tell_card()
		_says.visible = wide > 400.0 # with large text there is only room for what changes
		_put(_card, wide, room, view.x - fit.edge.x)
	if _help.visible:
		_help_says.text = "Pulling %s up. Hold still." % Net.name_of(rescue.helping)
		_help_bar.value = rescue.done()
		_put(_help, wide, room, view.x - fit.edge.x)
	_point(view, room)


func reads() -> String:
	if _card.visible and rescue.down:
		_tell_card() # the card tells what is true now, not last frame's helper
	return "%s %s" % [_time.text, _who.text] if _card.visible else _help_says.text if _help.visible else ""


func _tell_card() -> void:
	_bleed.max_value = rescue.whole
	_bleed.value = rescue.left()
	_time.text = "%d s" % ceili(rescue.left())
	var by := rescue.by()
	_pull.modulate.a = 1.0 if by else 0.0 # it keeps its room, so the card does not jump
	if by:
		var mine: Array = rescue.lying[Net.me()]
		_pull.value = clampf(mine[2] / maxf(mine[3], 0.1), 0.0, 1.0)
		_who.text = "%s is pulling you up." % Net.name_of(by)
		return
	_who.text = ""
	var far := INF
	for f: Friend in rescue.coop.friends.values():
		var d := f.global_position.distance_to(rescue.coop.main.player.global_position)
		if f.live() and f.alive() and d < far:
			far = d
			_who.text = "%s is %d m away." % [f.who, roundi(d)]


## High up, so that the heroes on the ground are seen under it. In the middle, or as far right of it as what friends have written
## reaches, up to `end`.
func _put(c: Control, wide: float, room: Rect2, end: float) -> void:
	c.custom_minimum_size.x = wide
	c.reset_size()
	var at := Vector2(room.get_center().x - c.size.x / 2.0, minf(room.position.y + 6.0, room.end.y - c.size.y))
	var written := _written()
	if written.has_area() and written.grow(CLEAR).intersects(Rect2(at, c.size)):
		at.x = minf(written.end.x + CLEAR, end - c.size.x)
	c.position = at.round()


## Where the lines are that friends have written.
func _written() -> Rect2:
	var out := Rect2()
	for l: Control in rescue.coop.main.hud._chat.get_children():
		if l.is_visible_in_tree():
			out = out.merge(l.get_global_rect()) if out.has_area() else l.get_global_rect()
	return out


func _dress(b: ProgressBar, color: Color) -> void:
	b.show_percentage = false
	b.max_value = 1.0
	b.step = 0.0
	b.custom_minimum_size.y = 12
	b.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	b.add_theme_stylebox_override("fill", Ui.box(color, Color.TRANSPARENT, 0, 0))
	b.add_theme_stylebox_override("background", Ui.box(Color(Ui.SOOT, 0.8), Color(Ui.COPPER, 0.6), 1, 0))


# ------------------------------------------------------------------ which way a friend is

func _point(view: Vector2, room: Rect2) -> void:
	var friends := rescue.coop.friends
	for id: int in _marks.keys():
		if not friends.has(id):
			_marks[id].queue_free()
			_marks.erase(id)
	var eye := rescue.coop.main.player.camera
	var taken: Array[Rect2] = [_written()]
	for p: PanelContainer in [_card, _help]:
		if p.visible:
			taken.append(p.get_global_rect())
	for id in _by_need():
		var f: Friend = friends[id]
		if not _marks.has(id):
			_marks[id] = Mark.new()
			_root.add_child(_marks[id])
			_root.move_child(_marks[id], 0) # under the cards
		var m := _marks[id]
		var to := f.global_position - eye.global_position
		var far := Vector2(to.x, to.z).length()
		if rescue.down: # as the card measures, which is read beside it
			far = f.global_position.distance_to(rescue.coop.main.player.global_position)
		m.visible = f.visible and far >= MARK_FROM and not _seen(f, eye, view) and id != rescue.by()
		if m.visible:
			var a := bearing(to, -eye.global_basis.z)
			m.tell("%s · %d m" % [f.who, roundi(far)], f.cue(), a, not f.alive())
			var at := Vector2(0.5 + MARK_ROUND.x * sin(a), MARK_MIDDLE - MARK_ROUND.y * cos(a)) * view - m.size / 2.0
			at = _clear(at.clamp(room.position, room.end - m.size), m.size, room, taken)
			m.visible = at.is_finite()
			if m.visible:
				m.position = at.round()
				taken.append(Rect2(m.position, m.size))


## Whoever lies there is placed first. Otherwise always in the same order, or marks would change places all the time.
func _by_need() -> Array[int]:
	var out: Array[int] = []
	out.assign(rescue.coop.friends.keys())
	var last := func(id: int) -> int: return id + (0x100000000 if (rescue.coop.friends[id] as Friend).alive() else 0) # ids have 32 bits
	out.sort_custom(func(a: int, b: int) -> bool: return last.call(a) < last.call(b))
	return out


## Two friends the same way would share one spot: the nearest place beside what is there already, as on the web (plateY in
## web/src/game/play/doing.ts), but to the left and right as well. Vector2.INF if there is none.
static func _clear(at: Vector2, size: Vector2, room: Rect2, taken: Array[Rect2]) -> Vector2:
	var free := func(to: Vector2) -> bool:
		var there := Rect2(to, size)
		return room.grow(0.5).encloses(there) and not taken.any(func(b: Rect2) -> bool: return b.has_area() and b.grow(APART - 1.0).intersects(there))
	if free.call(at):
		return at
	var best := Vector2.INF
	var ways: Array[Vector2] = []
	for b in taken:
		var over := b.position.y - APART - size.y
		var under := b.end.y + APART
		ways.append_array([Vector2(at.x, over), Vector2(at.x, under)])
		for x: float in [b.position.x - APART - size.x, b.end.x + APART]:
			ways.append_array([Vector2(x, at.y), Vector2(x, over), Vector2(x, under)])
	for to in ways:
		if to.distance_to(at) < best.distance_to(at) and free.call(to):
			best = to
	return best


## Behind the card of a hero who lies there they are not to be seen either.
func _seen(f: Friend, eye: Camera3D, view: Vector2) -> bool:
	var at := f.global_position + Vector3(0, 1.1, 0)
	if eye.is_position_behind(at):
		return false
	var spot := eye.unproject_position(at)
	if _card.visible and _card.get_global_rect().has_point(spot):
		return false
	spot = (spot / view - Vector2(0.5, 0.5)) * 2.0
	return absf(spot.x) < SEEN and absf(spot.y) < SEEN


## Radians from the way we look to the way they are: 0 ahead, positive to the right.
static func bearing(to: Vector3, look: Vector3) -> float:
	return atan2(look.x * to.z - look.z * to.x, look.x * to.x + look.z * to.z)


class Mark:
	extends PanelContainer
	var _arrow := Arrow.new()
	var _line := Ui.words("", Ui.SMALL, Ui.BONE)
	var _tag := Ui.words("", Ui.SMALL, Ui.GOLD)
	var _was := ""

	func _init() -> void:
		var rows := Ui.column(0)
		rows.add_child(_arrow)
		for l: Label in [_line, _tag]:
			l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
			rows.add_child(l)
		add_child(rows)

	func tell(line: String, tag: String, turn: float, down: bool) -> void:
		_arrow.turn = turn
		_arrow.queue_redraw()
		if line + tag == _was:
			return
		_was = line + tag
		_line.text = line
		_tag.text = tag
		_tag.visible = tag != ""
		_tag.add_theme_color_override("font_color", Ui.WORSE if down else Ui.GOLD)
		add_theme_stylebox_override("panel", Ui.box(Color(Ui.SOOT, 0.82), Color(FriendRing.DOWN if down else Ui.COPPER, 0.95), 2 if down else 1, 9))
		reset_size()


class Arrow:
	extends Control
	var turn := 0.0

	func _init() -> void:
		custom_minimum_size = Vector2(20, 20)

	func _draw() -> void:
		draw_set_transform(size / 2.0, turn)
		# not a plain triangle: a third of a turn later that one looks the same
		draw_colored_polygon(PackedVector2Array([Vector2(0, -10), Vector2(7, 8), Vector2(0, 3.5)]), Ui.GOLD)
		draw_colored_polygon(PackedVector2Array([Vector2(0, -10), Vector2(0, 3.5), Vector2(-7, 8)]), Ui.GOLD)
