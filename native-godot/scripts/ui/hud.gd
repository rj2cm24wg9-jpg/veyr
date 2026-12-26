class_name Hud
extends CanvasLayer
## Health, stamina, ember breath, the hotbar, the step to do now and the mark over it, what X would do here, the pay when
## something is finished, friends and what they write, and the screens that exist: bag, crafting, noticeboard, journal,
## playing together, pause and what pause leads to.
## Made for a television across a room: nothing under HudLayout.TEXT, words on a plate, all of it inside the safe area.
## While a screen is open the rest of the HUD is put away, so nothing shows through or beside it.

signal resumed
signal saved
signal restarted
signal crafted(recipe: Dictionary, times: int)

const INK := Ui.SOOT
const BONE := Ui.BONE
const GOLD := Ui.GOLD
const BRIGHT := Ui.GOLD
const PLATE_SIDE := 8
## How fast a stick reads on, pixels a second, as in the web game (padMenu.ts).
const READ_ON := 1100.0
## A short line stays this long (Notion, Systems 4.2).
const HAIL := 3.6
const LOST := "The controller was lost. Turn it on again to carry on."
## A screen opened from the pause menu, and the row there that leads to it. B goes back to that row.
const UNDER_PAUSE := {"options": 2, "controls": 3, "together": 4, "credits": 5, "again": 6}
## Written lines end at least this far above the foot of the page: over the hotbar and what X would do.
const LEGEND := 36.0 ## one line of buttons at the foot of a screen
const BESIDE := 14 ## between a list and the card next to it
const CHAT_ABOVE := 120.0
const AT_ONCE := 1000 ## letters of a long page made in one frame: the first of them more than fill it

var player: Player
## What the map is to show (Main.chart).
var chart: Callable
var story: Story ## null where there is nobody to talk to
var screen := ""
## The screen this one was opened from.
var came_from := ""
## Asked when crafting opens: where the hero stands and what can be made there (Builder.workplace). Unset: by hand.
var places := Callable()
var home: Home
## The chest that is open, by its place on the grid.
var chest := ""

var _health := ProgressBar.new()
var _breath := ProgressBar.new()
var _boss := ProgressBar.new()
var _boss_name := Label.new()
var _mana := ProgressBar.new()
var _xp := XpRow.new()
var _head := HeroHead.new()
var _card := StepCard.new()
var _mark := Waymark.new()
var _banner := PanelContainer.new()
var _banner_rows := VBoxContainer.new()
var _banner_left := 0.0
var _prompt := Label.new()
var _line := Label.new()
var _who := Label.new()
var _dot := Label.new()
var _slots := Hotbar.new()
var _panel := PanelContainer.new()
var _title := Label.new()
var _list := VBoxContainer.new()
var _pushed := "" ## the way a stick is held in the bag
var _item := ItemCard.new()
var _kinds := BagKinds.new()
var _rows: Array[int] = [] ## which stack each row of the bag is ## beside the list, in the bag
var _line_left := 0.0
var _prompt_row := HBoxContainer.new()
var _legend := HFlowContainer.new()
var _notice := Label.new()
var _shade := ColorRect.new()
var _page := Control.new()
var _line_plate := PanelContainer.new()
var _repeat := MenuRepeat.new()
var _scroll := ScrollContainer.new()
var _frame := SafeFrame.new()
var _was_focus: Control
var _safe := MarginContainer.new()
var _frame_safe := MarginContainer.new()
var _line_room := 760.0
var _boss_id := ""
## The recipe made last: crafting opens on it again.
var _made := ""
## Frames left in which the lit row is brought into sight: new rows have no place until they have been laid out.
var _bring := 0
var _list_room := Vector2(640, 470)
## Rows of ["head" or "line", words] that _write_on() has still to make, and the frame in which the screen was opened.
var _to_come: Array = []
var _opened := 0
var _left: VBoxContainer
var _party := VBoxContainer.new()
var _party_head := HBoxContainer.new()
var _party_note := Label.new()
var _party_rows := VBoxContainer.new()
## Somebody wants to come into our world, and which button leads to the answer.
var _door := PanelContainer.new()
var _door_who := Label.new()
var _chat := ChatLog.new()
var _middle := CenterContainer.new()
var _hints: FirstHints


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	var root := Control.new()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.theme = _theme()
	add_child(root)
	# a television may hide what is near its edges
	var safe := _safe
	safe.set_anchors_preset(Control.PRESET_FULL_RECT)
	safe.mouse_filter = Control.MOUSE_FILTER_IGNORE
	get_viewport().size_changed.connect(_edges)
	Settings.changed.connect(func(id: String) -> void:
		if id in ["safe_area", "hud_scale"]:
			_edges())
	var edge := HurtEdge.new()
	edge.hero = player
	root.add_child(edge) # under everything that is read
	root.add_child(safe)
	var page := _page
	page.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(_mark)
	_mark.from = player
	safe.add_child(page)
	_frame.visible = false
	_bar(_health, Ui.BLOOD, Vector2(260, 20))
	_bar(_breath, Ui.MOSS, Vector2(220, 16))
	_bar(_mana, Ui.VIOLET, Vector2(180, 16))
	_bar(_boss, Ui.BLOOD, Vector2(440, 16))
	BarMark.under(_health, true)
	BarMark.under(_breath)
	BarMark.under(_mana)
	add_child(BarFigures.on([_health, _breath, _mana], func() -> bool: return _boss.visible or Sound._combat > 0.0))
	var left := _stack(page, Control.PRESET_TOP_LEFT)
	left.add_theme_constant_override("separation", 10)
	left.add_child(_head)
	left.add_child(HeroHead.beside(_health, "hp"))
	left.add_child(HeroHead.beside(_breath, "stam"))
	left.add_child(HeroHead.beside(_mana, "mana"))
	_xp.progress = player.progress
	_xp.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	left.add_child(_xp)
	_head.take(_xp._level)
	_party.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN # as wide as the step below it: a name and a code have to fit
	left.add_child(_party)
	_make_party()
	_left = left
	page.add_child(_chat)
	_chat.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_LEFT)
	_chat.grow_vertical = Control.GROW_DIRECTION_BEGIN
	_card.add_theme_stylebox_override("panel", _box(0.5, 0.0, 0, PLATE_SIDE, 3))
	left.add_child(_card)
	var top := _stack(page, Control.PRESET_CENTER_TOP)
	for l: Label in [_boss_name, _who]:
		l.add_theme_font_override("font", Ui.SERIF)
	for l: Label in [_boss_name, _who, _line, _prompt]:
		l.add_theme_font_size_override("font_size", Ui.HUD)
	_boss_name.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	top.add_child(_boss_name)
	top.add_child(_boss)
	# until there is one: the deep has none, and never says so
	_boss_name.visible = false
	_boss.visible = false
	_banner.visible = false
	_banner_rows.alignment = BoxContainer.ALIGNMENT_CENTER
	_banner.add_theme_stylebox_override("panel", _box(0.74, 0.0, 0, PLATE_SIDE, 6)) # the ground the web game gives it
	_banner.add_child(_banner_rows)
	top.add_child(_banner)
	var door := HBoxContainer.new()
	door.add_theme_constant_override("separation", 10)
	door.add_child(_door_who)
	door.add_child(PadGlyph.fixed(Pad.NAMES.find("Menu"), "Escape"))
	var see := Label.new()
	see.text = "Answer"
	door.add_child(see)
	_plate(_door, door)
	_door.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	top.add_child(_door)
	_door.visible = false
	Net.changed.connect(_knock)
	var low := _stack(page, Control.PRESET_CENTER_BOTTOM)
	low.alignment = BoxContainer.ALIGNMENT_END
	_line.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_line.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_who.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_who.add_theme_color_override("font_color", BRIGHT)
	_who.visible = false
	var said := VBoxContainer.new()
	said.add_theme_constant_override("separation", 0)
	said.add_child(_who)
	said.add_child(_line)
	_plate(_line_plate, said)
	_line_plate.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	_line_plate.visible = false
	low.add_child(_line_plate)
	_prompt_row.alignment = BoxContainer.ALIGNMENT_CENTER
	_prompt_row.add_theme_constant_override("separation", 10)
	_prompt_row.add_child(PadGlyph.of("interact"))
	_prompt_row.add_child(_prompt)
	_prompt_row.visible = false
	low.add_child(_prompt_row)
	low.add_child(_slots.held)
	low.add_child(_slots)
	_dot.text = "·"
	_dot.add_theme_font_size_override("font_size", 34)
	_dot.set_anchors_and_offsets_preset(Control.PRESET_CENTER)
	root.add_child(_dot)
	_shade.set_anchors_preset(Control.PRESET_FULL_RECT)
	_shade.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_shade.visible = false
	root.add_child(_shade)
	# the edge marks stay over the shade
	root.move_child(_frame_holder(), -1)
	var middle := _middle
	middle.set_anchors_preset(Control.PRESET_FULL_RECT)
	middle.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(middle)
	middle.add_child(_panel)
	_panel.visible = false
	var inner := VBoxContainer.new()
	inner.add_theme_constant_override("separation", 10)
	_panel.add_child(inner)
	_title.add_theme_font_size_override("font_size", Ui.TITLE)
	_title.add_theme_font_override("font", Ui.SERIF)
	_title.add_theme_color_override("font_color", BRIGHT)
	var head := HBoxContainer.new()
	head.add_theme_constant_override("separation", 16)
	head.add_child(_title)
	_notice.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_notice.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	_notice.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	_notice.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_notice.max_lines_visible = 2
	_notice.add_theme_constant_override("line_spacing", -4)
	_notice.custom_minimum_size.y = 48 # two lines: the engine draws only those that fit in the height it has
	_notice.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	head.add_child(_notice)
	inner.add_child(head)
	_kinds.visible = false
	_kinds.chosen.connect(func() -> void:
		Sound.play(&"ui")
		open("bag"))
	inner.add_child(_kinds)
	var scroll := _scroll
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	scroll.follow_focus = true
	_list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	scroll.add_child(_list)
	var body := HBoxContainer.new()
	body.add_theme_constant_override("separation", BESIDE)
	body.add_child(scroll)
	_item.visible = false
	_item.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	body.add_child(_item)
	inner.add_child(body)
	_legend.add_theme_constant_override("h_separation", 26)
	_legend.add_theme_constant_override("v_separation", 6)
	inner.add_child(_legend)
	_edges()
	_slots.carry(player.bag)
	# the dark edge is for words over the world: on the panel's own soot nobody sees it, and each line of them is drawn twice
	_panel.theme = Theme.new()
	_panel.theme.set_constant("outline_size", "Label", 0)
	Plate.dress(root)
	finished("Done", "Pay", "Next", 0.0) # not shown: FirstLetters looks for the kinds of letters there are
	root.add_child(FirstLetters.new())


func _process(dt: float) -> void:
	if _pushed and not Input.is_action_pressed(_pushed):
		_pushed = ""
	(_mana.get_parent() as Control).visible = player.progress.max_mana() > 0
	_mana.max_value = maxi(1, player.progress.max_mana())
	_mana.value = player.mana
	if screen == "" and not _boss.visible: # what is hidden by a page or a fight is told after it
		_banner_left -= dt
	_banner.visible = _banner_left > 0.0 and screen == "" and not _boss.visible
	_banner.modulate.a = clampf(_banner_left, 0.0, 1.0)
	_mark.follow(player.camera, screen == "" and player.hp > 0.0)
	_health.max_value = player.progress.max_hp()
	_health.value = player.hp
	_breath.max_value = player.progress.max_stamina()
	_breath.value = player.stamina
	_line_left = maxf(0.0, _line_left - dt)
	_line_plate.modulate.a = minf(_line_left, 1.0)
	_line_plate.visible = _line_left > 0.0 and _line.text != ""
	# with the largest text there is not always room for both: what is being said goes first
	_fit_chat()
	var at := _card.get_global_rect()
	_card.modulate.a = 0.0 if _line_plate.visible and _line_plate.get_global_rect().intersects(at) or _chat.top() < at.end.y else 1.0
	_dot.visible = screen == "" and (player.first_person or player.holding_pick())
	if screen:
		# the line at the bottom is put away with the rest, so a screen carries the news itself; not what somebody is saying
		var news := _line_left > 0.0 and _who.text == ""
		_notice.text = LOST if Pad.missing else _door_who.text if _door_who.text and together() != "main" else (_line.text.get_slice("\n", 0) if news else (standing() if screen in ["bag", "craft", "journal"] else ""))
		_fit_list()
		if _opened != Engine.get_process_frames():
			_write_on()
		MenuFocus.keep(_list)
		if _asking():
			_repeat.rest()
		else:
			_repeat.run(get_viewport(), dt)
		_was_focus = get_viewport().gui_get_focus_owner()
		if _bring > 0 and _was_focus and _list.is_ancestor_of(_was_focus):
			_bring -= 1
			_scroll.ensure_control_visible(_was_focus)
		# either stick reads on where there is nothing to choose, and the camera stick everywhere
		var push := Pad.reading_on()
		if _was_focus == null:
			push = clampf(push + Input.get_axis("ui_up", "ui_down"), -1.0, 1.0)
		if push:
			_scroll.scroll_vertical += roundi(push * READ_ON * dt)


func _exit_tree() -> void:
	Pad.menu = false


func _knock() -> void:
	_door_who.text = "%s wants to join" % Net.asking.values()[0].name if not Net.asking.is_empty() else ""
	_door.visible = _door_who.text != ""


## A D-pad arrow that opened a screen also moves through it. It closes the screen only when it had nowhere to go.
func may_close() -> bool:
	return not Pad.from_arrow or get_viewport().gui_get_focus_owner() == _was_focus


func _edges() -> void:
	var fit := HudLayout.measure(get_viewport().get_visible_rect().size, Settings.part("safe_area"))
	var size: Vector2 = fit.edge
	_head.custom_minimum_size.x = minf(260.0, fit.side)
	_health.custom_minimum_size.x = minf(260.0, fit.side) - HeroHead.BESIDE
	_breath.custom_minimum_size.x = minf(220.0, fit.side - HeroHead.BESIDE)
	# narrow enough to stay clear of the boss bar in the middle
	_card.custom_minimum_size.x = fit.side
	_party.custom_minimum_size.x = fit.side
	_xp.custom_minimum_size.x = minf(260.0, fit.side)
	# the larger the text, the narrower that column, and a line of a friend's would be a tower of single words
	_chat.custom_minimum_size.x = maxf(fit.side, minf(320.0, get_viewport().get_visible_rect().size.x * 0.42 - size.x))
	_boss.custom_minimum_size.x = fit.boss
	_banner.custom_minimum_size.x = fit.boss
	_mark.margin = size.x
	_list_room = fit.list
	_fit_list()
	_slots.fit(fit.slot)
	_line_room = fit.line
	_fit_line()
	for side: String in ["left", "right", "top", "bottom"]:
		var margin := int(size.x if side in ["left", "right"] else size.y)
		_safe.add_theme_constant_override("margin_" + side, margin)
		_frame_safe.add_theme_constant_override("margin_" + side, margin)


## A short screen covers no more of the picture than it needs. One with pages keeps its size, so turning them moves nothing.
func _fit_list() -> void:
	# buttons that need a second line take it from the list
	var most := _list_room.y - maxf(0.0, _legend.size.y - LEGEND)
	if _kinds.visible:
		most -= _kinds.get_combined_minimum_size().y + _kinds.get_parent().get_theme_constant("separation")
	var tall := most if screen == "options" or _kinds.visible else clampf(_list.get_combined_minimum_size().y, 90.0, most)
	var wide := _list_room.x
	if _item.visible:
		wide = floorf(wide * 0.48)
		_item.custom_minimum_size.x = _list_room.x - wide - BESIDE
	_scroll.custom_minimum_size = Vector2(wide, tall)


## LB and RB in a screen with pages.
func turn(by: int) -> void:
	for c in _list.get_children():
		if c is SettingsPage:
			(c as SettingsPage).turn(by)


## A page with buttons of its own hears them first. True if it took this one.
func page_takes(a: String) -> bool:
	if screen == "bag" and a in ["kindPrevious", "kindNext"]:
		if _kinds.visible:
			_kinds.turn(1 if a == "kindNext" else -1)
		return true
	if screen == "bag" and a == "interact" and not _rows.is_empty():
		if player.bag.on_off_bar(player.bag.stacks[_bag_row()].def):
			_bar_changed(_rows.find(_bag_row()))
		return true
	for c in _list.get_children():
		if c is TogetherPage:
			return (c as TogetherPage).takes(a)
		if c is MenuPage:
			return (c as MenuPage).takes(a)
	return false


## A line a friend wrote, or news of them when `who` is empty.
func told(who: String, text: String) -> void:
	_chat.add(who, text)
	# behind a screen the log is not to be seen, and whether the world goes on hangs on who is here
	if who == "" and screen != "" and _who.text == "":
		say(text, 6.0)


## The world stopped, or went on, while the menu was open.
func held() -> void:
	if screen == "pause":
		_title.text = "The world goes on" if Net.shared() else "Paused"


## The view of Play together that is open, or "".
func together() -> String:
	for c in _list.get_children():
		if c is TogetherPage:
			return (c as TogetherPage).view
	return ""


## Written lines keep to the left edge: over the speech where that is wide enough to reach them, and never up into the step.
func _fit_chat() -> void:
	var foot := _page.size.y - CHAT_ABOVE
	var speech := _line_plate.get_global_rect()
	if _line_plate.visible and speech.position.x < _page.global_position.x + _chat.size.x + 8.0:
		foot = minf(foot, speech.position.y - _page.global_position.y - 8.0)
	_chat.offset_bottom = foot - _page.size.y
	_chat.room = foot - _left.size.y - 12.0


func _make_party() -> void:
	_party.add_theme_constant_override("separation", 3)
	_party_rows.add_theme_constant_override("separation", 3)
	for i in 2:
		var l := Label.new()
		l.add_theme_font_size_override("font_size", Ui.SMALL)
		l.add_theme_color_override("font_color", GOLD if i else Ui.DUST)
		l.add_theme_font_override("font", Ui.SERIF)
		if i == 0:
			l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			l.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
		_party_head.add_child(l)
	_party_note.add_theme_color_override("font_color", Ui.DUST)
	for c: Control in [_party_head, _party_note, _party_rows]:
		_party.add_child(c)
	party([])


## The world we share, under its name and code, and how the friends in it fare: a name, where they are, and their health.
func party(friends: Array, realm := "", code := "") -> void:
	_party.visible = realm != ""
	if realm == "":
		friends = []
	(_party_head.get_child(0) as Label).text = realm
	(_party_head.get_child(1) as Label).text = code
	_party_note.visible = friends.is_empty() and code == Net.code and Net.is_host()
	_party_note.text = "Alone here. Share code %s." % code
	if friends.size() != _party_rows.get_child_count():
		for c in _party_rows.get_children():
			_party_rows.remove_child(c)
			c.queue_free()
		for f in friends:
			_party_rows.add_child(_party_row())
	for i in friends.size():
		var f: Friend = friends[i]
		var row := _party_rows.get_child(i)
		var fares := f.fares()
		(row.get_node("Words/Who") as Label).text = f.who
		(row.get_node("Words/Where") as Label).text = fares if fares else "Hearthfen"
		row.modulate = Color(1, 1, 1, 0.5) if fares == "away" else Color("e8a08a") if fares == "down" else Color.WHITE
		var bar := row.get_node("Health") as ProgressBar
		bar.max_value = f.max_hp
		bar.value = f.hp


func _party_row() -> VBoxContainer:
	var row := VBoxContainer.new()
	row.add_theme_constant_override("separation", 3)
	var words := HBoxContainer.new()
	words.name = "Words"
	var who := Label.new()
	who.name = "Who"
	who.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	who.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	var where := Label.new()
	where.name = "Where"
	where.add_theme_color_override("font_color", Ui.DUST)
	for l: Label in [who, where]:
		l.add_theme_font_size_override("font_size", Ui.SMALL)
		l.add_theme_constant_override("line_spacing", -2)
		words.add_child(l)
	var b := ProgressBar.new()
	b.name = "Health"
	_bar(b, Color("9cc06a"), Vector2(90, 6))
	b.size_flags_horizontal = Control.SIZE_FILL
	row.add_child(words)
	row.add_child(b)
	return row


## `who` stands over it in gold when somebody is speaking.
func say(text: String, seconds := HAIL, who := "") -> void:
	_line.text = text
	_who.text = who
	_who.visible = who != ""
	_line_left = seconds
	_line_plate.visible = text != ""
	_line_plate.modulate.a = 1.0
	_fit_line()


## The plate is as wide as its words, up to the room there is.
func _fit_line() -> void:
	var f := _line.get_theme_font("font")
	var wide := f.get_multiline_string_size(_line.text, HORIZONTAL_ALIGNMENT_LEFT, -1, _line.get_theme_font_size("font_size")).x
	_line.custom_minimum_size.x = minf(wide + 12.0, _line_room)
	_line_plate.reset_size()


## What to do now: FirstLoop.card, or just a title and where.
func step(card: Dictionary) -> void:
	_card.tell(card)


## The signs of a fight lie under everything else on the HUD.
func add_sign(s: FightSigns) -> void:
	s.camera = player.camera
	s.over = _slots.get_parent()
	var root := _safe.get_parent()
	root.add_child(s)
	root.move_child(s, 0)


## The place the step is about, or null.
func mark(at: Variant) -> void:
	_mark.at = at


## Where that mark is, or null.
func goal() -> Variant:
	return _mark.at


## Something finished: what it was, what it paid, what is next.
func finished(title: String, pay: String, next: String, seconds := 9.0) -> void:
	for c in _banner_rows.get_children():
		_banner_rows.remove_child(c)
		c.queue_free()
	var room := _banner.custom_minimum_size.x - PLATE_SIDE * 2.0
	for r: Array in [[title, Ui.SERIF, Ui.TITLE, Ui.HEAD, BRIGHT], [pay, Ui.SANS, Ui.HUD, Ui.SMALL, BONE], [next, Ui.SANS, Ui.SMALL, Ui.SMALL, StepCard.DIM]]:
		if r[0] == "":
			continue
		# rather smaller letters than one more line: the box has to stay over the hero's head
		var letters: int = r[2]
		while letters > r[3] and (r[1] as Font).get_string_size(r[0], HORIZONTAL_ALIGNMENT_LEFT, -1, letters).x > room:
			letters -= 1
		var l := Label.new()
		l.text = r[0]
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		l.add_theme_font_override("font", r[1])
		l.add_theme_font_size_override("font_size", letters)
		l.add_theme_color_override("font_color", r[4])
		_banner_rows.add_child(l)
	_banner_left = seconds


## Takes down what is being said, and the pay too if `banner`.
func hush(banner := false) -> void:
	_line_left = 0.0
	if banner:
		_banner_left = 0.0


func quiet() -> bool:
	return _line_left <= 0.0


## What a scene without steps has to say: only where the hero is.
func objective(text: String) -> void:
	step({"title": text})


## How the hero stands, for the pages.
func standing() -> String:
	return "Level %d   %s   %d crowns" % [player.progress.level(), XpRow.counted(player.progress), player.progress.crowns]


## Something of its own at the right of the picture.
func pin(part: Control) -> void:
	_page.add_child(part)
	part.set_anchors_and_offsets_preset(Control.PRESET_CENTER_RIGHT)
	part.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	part.grow_vertical = Control.GROW_DIRECTION_BOTH


func prompt(text: String) -> void:
	if text != _prompt.text:
		_prompt.text = text
	_prompt_row.visible = text != "" and screen == ""


func boss(foe: SliceFoe) -> void:
	if _boss.visible != (foe != null):
		_boss.visible = foe != null
		_boss_name.visible = foe != null
	if foe:
		if foe.boss_id != _boss_id:
			_boss_id = foe.boss_id
			_boss_name.text = GameData.bosses[_boss_id].name
		_boss.max_value = foe.max_hp
		_boss.value = foe.hp


## B: one screen back where there is one. False when it should leave the menus.
func back() -> bool:
	if not UNDER_PAUSE.has(screen) or screen == "together" and came_from != "pause":
		return false
	open("pause")
	return true


## The buttons, once, for somebody whose journey has just begun. The rest of the HUD waits until they have been read.
func first_hints() -> void:
	if _hints or screen:
		return
	_hints = FirstHints.new()
	_hints.room = _list_room.x
	_hints.add_theme_stylebox_override("panel", _box(0.86, 0.4, 1, 20, 14))
	_hints.closed.connect(func() -> void:
		_hints = null
		_page.visible = screen == "")
	_page.visible = false
	_middle.add_child(_hints)


func open(which: String) -> void:
	if _hints:
		_hints.close()
	var from := screen
	var row := UNDER_PAUSE.get(from, 0) as int if which == "pause" else 0
	came_from = from
	screen = which
	if which:
		_prompt_row.visible = false # Main stands still behind a screen, so nobody else would take it down
	Pad.menu = which != ""
	if which == "bag":
		Pad.also = {2: "interact", 6: "kindPrevious", 7: "kindNext"} # X: on the hotbar, or off it
		if from != "bag":
			_kinds.kind = "all"
	elif from == "bag":
		Pad.also = {}
	_panel.visible = which != ""
	_page.visible = which == ""
	_shade.visible = which != ""
	_shade.color = Color(INK, 0.55)
	_repeat.rest()
	_frame.visible = false
	_scroll.scroll_vertical = 0
	_to_come = []
	_opened = Engine.get_process_frames()
	_scroll.follow_focus = true
	for c in _list.get_children():
		_list.remove_child(c)
		c.queue_free()
	_kinds.visible = which == "bag" and not player.bag.stacks.is_empty()
	_item.visible = false
	_rows.clear()
	match which:
		"bag":
			_title.text = "Backpack   %d / %d" % [player.bag.load_used(), GameData.load_limit]
			_kinds.tell(player.bag.stacks)
			for i in player.bag.stacks.size():
				var s := player.bag.stacks[i]
				if not _kinds.holds(s.def):
					continue
				var r := _rows.size()
				_rows.append(i)
				var name_ := Inventory.name_of(s)
				_button("%s%s%s" % [name_, "  x%d" % s.count if s.count > 1 else "", "   (in use)" if s.equipped else ""], func() -> void:
					if player.bag.equip(i) or player.use(s.def):
						open("bag")
						# still on the thing just used, not back at the top
						_light(r), s.def)
				var row_ := MenuFocus.buttons(_list)[r]
				row_.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
				row_.focus_entered.connect(func() -> void: _item.tell(s, player.bag.stacks, player.bag.bar(), "hunger" in player))
				row_.focus_entered.connect(_draw_legend, CONNECT_DEFERRED)
				row_.gui_input.connect(_along_the_bar.bind(r))
			if player.bag.stacks.is_empty():
				_text("Nothing yet.")
			elif _rows.is_empty():
				_text("Nothing of this kind.")
			_item.visible = not _rows.is_empty()
		"craft":
			var place: Dictionary = places.call() if places.is_valid() else {}
			_title.text = place.name if place.get("name", "") else "Crafting, by hand"
			var crafts := CraftPage.make(player.bag, Vector2(_list_room.x, _list_room.y - LEGEND - 6.0), _made, place)
			_made = ""
			crafts.turned.connect(_draw_legend)
			crafts.wanted.connect(func(r: Dictionary, times: int) -> void:
				_made = r.id
				crafted.emit(r, times))
			_scroll.follow_focus = false # its own list moves
			_list.add_child(crafts)
		"chest":
			var store := ChestPage.make(home, chest, player.bag, _list_room)
			store.turned.connect(func() -> void:
				_title.text = store.title()
				_draw_legend())
			store.refused.connect(say)
			_list.add_child(store)
		"board":
			_title.text = "Hearthfen noticeboard"
			var bell: Dictionary = FirstLoop.data().BELL
			var note: Dictionary = GameData.table("loops").first_ten.ORDER[0]
			_text("%s%s" % [bell.name, "   (answered)" if player.progress.marks.has("ember") else ""])
			if not player.progress.marks.has("ember"):
				_text("“%s”\n%s. %s." % [note.plea, note.who, note.where])
				_text("Make a Stone Knife: two flint from the creek banks, and wood from the fallen limbs by the forest path.")
				_text("Pays %d XP, %d crowns and the ember." % [bell.rewards.xp, bell.rewards.crowns])
			if story:
				var later := 0
				for n in story.notices():
					if n.state == "after Tanic's notice":
						later += 1
						continue
					if n.state == "answered":
						_text("%s   (answered)" % n.name)
						continue
					_text("%s%s\n%s" % [n.name, "   (%s)" % n.state if n.state else "", n.about])
				if later:
					_text("%d more once Tanic's is answered." % later)
			_button("Back to the road", resumed.emit)
		"journal":
			_title.text = "Journal"
			if story and not player.progress.quests.is_empty():
				_follow_row("", "The road", "Cookie, and what comes after him" if player.progress.marks.has("ember") else "Tanic's notice, and what comes after it")
				for n in story.notices():
					if n.state == "taken":
						_follow_row(n.id, n.name, n.about)
				for n in story.notices():
					if n.state == "answered":
						_text("%s   (answered)" % n.name)
			_text("The Second Bell")
			for e in player.progress.journal():
				_text("%s\n%s" % [e.name, e.text])
			if player.progress.beats.is_empty():
				_text("Nothing yet.")
			_text("Bosses")
			for id in GameData.boss_order:
				var d: Dictionary = GameData.bosses[id]
				_text(d.name + ("   (fallen)" if player.progress.flags.has(d.flag) else ""))
		"pause":
			held()
			_button("Return", resumed.emit)
			_button("Save", saved.emit)
			_button("Settings", open.bind("options"))
			_button("Controls", open.bind("controls"))
			_button("Play together", open.bind("together"))
			_button("Credits", open.bind("credits"))
			_button("Start again", open.bind("again"))
		"controls":
			_title.text = "Controls"
			_controls()
		"credits":
			_title.text = "Credits"
			_to_come = Credits.rows()
			_write_on()
		"again":
			_title.text = "Start again?"
			_text("A new journey starts from nothing. This one is saved first and set aside.")
			_button("Keep this journey", back)
			_button("Begin a new journey", restarted.emit)
		"options":
			_title.text = "Settings"
			var options := SettingsPage.new()
			options.turned.connect(func() -> void:
				_frame.visible = Settings.PAGES[options.page] == "Interface"
				# brightness and the rest are chosen by looking at the picture
				_shade.color.a = 0.0 if Settings.PAGES[options.page] == "Picture" else 0.55)
			options.told.connect(func(text: String) -> void: say(text, 6.0))
			_list.add_child(options)
		"gear", "map":
			var page: MenuPage = GearScreen.make(player) if which == "gear" else MapScreen.make(chart, Vector2(_list_room.x, _list_room.y - LEGEND))
			page.turned.connect(func() -> void:
				_title.text = page.title()
				_scroll.scroll_vertical = 0
				_draw_legend())
			page.drawn.connect(func(anew: bool) -> void:
				_scroll.follow_focus = not anew
				_bring = 0 if anew else 3)
			_title.text = page.title()
			_list.add_child(page)
		"together", "talk":
			var page := TogetherPage.make("main" if which == "together" else "talk", Vector2(_list_room.x, _list_room.y - LEGEND - 6.0))
			page.at_door = which == "together" and from == "" and not Net.asking.is_empty()
			page.done.connect(resumed.emit)
			page.turned.connect(func() -> void:
				_title.text = page.title()
				_scroll.scroll_vertical = 0
				_draw_legend())
			page.drawn.connect(func(anew: bool) -> void:
				# new rows have no place yet: followed at once, the lit one would take the list back to the top
				_scroll.follow_focus = not anew
				_bring = 3)
			_list.add_child(page)
	if not which in ["options", "together", "talk", "craft", "chest", "gear", "map"]:
		var rows := MenuFocus.buttons(_list)
		MenuFocus.chain(rows, which == "pause")
		if not rows.is_empty():
			_light(row)
	_was_focus = get_viewport().gui_get_focus_owner()
	_fit_list()
	_draw_legend()


## A quest in the journal: choosing it puts the card and the mark on it.
func _follow_row(id: String, name_: String, about: String) -> void:
	_button("%s%s\n%s" % [name_, "   (following)" if player.progress.follow == id else "", about], func() -> void:
		story.follow(id)
		resumed.emit())


func _light(row: int) -> void:
	var rows := MenuFocus.buttons(_list)
	if rows.is_empty(): # the last of the last thing
		return
	rows[clampi(row, 0, rows.size() - 1)].grab_focus()
	_bring = 3


## A row in the options is waiting for a button: whatever is held is the answer, not a way through the list.
func _asking() -> bool:
	for c in _list.get_children():
		if c is SettingsPage and (c as SettingsPage)._waiting:
			return true
	return false


func _draw_legend() -> void:
	for c in _legend.get_children():
		_legend.remove_child(c)
		c.queue_free()
	var says: Array = [[1, "Escape", "Back"]]
	if screen == "options" or not MenuFocus.buttons(_list).is_empty():
		var does := _bag_does() if screen == "bag" else "Choose"
		if does:
			says.push_front([0, "Enter", does])
		if screen == "bag":
			var id: String = player.bag.stacks[_bag_row()].def
			if player.bag.bar().has(id):
				says.insert(says.size() - 1, [14, "Left", ""])
				says.insert(says.size() - 1, [15, "Right", "Hotbar place"])
				says.insert(says.size() - 1, [2, "E", "Off hotbar"])
			elif Inventory.for_bar(GameData.item(id)):
				says.insert(says.size() - 1, [2, "E", "Put on hotbar"])
	elif screen in ["journal", "controls", "credits"]:
		says.append_array([[12, "Up", ""], [13, "Down", "Read on"]])
	if screen == "options":
		says.append_array([[14, "Left", ""], [15, "Right", "Change"]])
	for c in _list.get_children():
		if c is TogetherPage:
			says = (c as TogetherPage).hints()
		elif c is CraftPage:
			says = (c as CraftPage).hints()
		elif c is ChestPage:
			says = (c as ChestPage).hints()
		elif c is MenuPage:
			says = (c as MenuPage).hints()
	# a button and its word stay together when there are too many for one line
	for s: Array in says:
		var pair := HBoxContainer.new()
		pair.add_theme_constant_override("separation", 10)
		pair.add_child(PadGlyph.fixed(s[0], s[1]))
		if s[2]:
			var l := Label.new()
			l.text = s[2]
			pair.add_child(l)
		_legend.add_child(pair)


## Which stack is lit.
func _bag_row() -> int:
	return _rows[maxi(0, MenuFocus.buttons(_list).find(get_viewport().gui_get_focus_owner()))]


## Left and right in the bag: the lit thing goes a place along the hotbar, and stays lit.
func _along_the_bar(e: InputEvent, row: int) -> void:
	for by: int in [-1, 1]:
		var way := "ui_left" if by < 0 else "ui_right"
		if e.is_action_pressed(way, true):
			get_viewport().set_input_as_handled()
			# a stick tells every small move of its way across: one push is one place
			if e is InputEventJoypadMotion:
				if _pushed == way:
					return
				_pushed = way
			if player.bag.shift(player.bag.stacks[_rows[row]].def, by):
				_bar_changed(row)
			return


func _bar_changed(row: int) -> void:
	Sound.play(&"ui")
	open("bag")
	_light(row)


## What A does to the lit thing in the bag, in the live game's words. "" for what is only carried, or is in use already.
func _bag_does() -> String:
	var s: Dictionary = player.bag.stacks[_bag_row()]
	var d := GameData.item(s.def)
	if Inventory.heals(d):
		return "Eat" if GameData.table("hunger").hunger.FOODS.has(s.def) else "Use"
	return "" if s.equipped or d.slot == "none" else "Equip"


## Every action that leads somewhere, on the player's own buttons.
func _controls() -> void:
	var grid := GridContainer.new()
	grid.columns = 2
	grid.add_theme_constant_override("h_separation", 24)
	for a: String in GameData.pad:
		if Main.NOT_YET.has(a):
			continue
		var row := HBoxContainer.new()
		row.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_theme_constant_override("separation", 10)
		row.add_child(PadGlyph.of(a))
		var l := Label.new()
		l.text = str(GameData.pad[a].label)
		l.add_theme_font_size_override("font_size", HudLayout.TEXT)
		row.add_child(l)
		grid.add_child(row)
	_list.add_child(grid)


func _button(text: String, act: Callable, item := "") -> void:
	var b := Button.new()
	b.text = text
	b.custom_minimum_size.y = 46
	b.alignment = HORIZONTAL_ALIGNMENT_LEFT
	b.pressed.connect(act)
	if item:
		ItemIcon.on(b, item)
	_list.add_child(b)


func _text(text: String) -> void:
	var l := Label.new()
	l.text = text
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.size.x = _list.size.x # without a width it would be wrapped twice: at none, and then at its own
	_list.add_child(l)


## The next rows of a page too long to be made at once: opening it would hold the game still.
func _write_on() -> void:
	var letters := 0
	while letters < AT_ONCE and not _to_come.is_empty():
		var part: Array = _to_come.pop_front()
		_text(part[1])
		if part[0] == "head":
			(_list.get_child(-1) as Label).add_theme_color_override("font_color", BRIGHT)
		letters += part[1].length()


## The seven plates are made once. Only what is written on them changes, so picking up ore builds nothing.
## Words over the world: a soft plate, so they read against sky, snow or fire.
func _plate(plate: PanelContainer, words: Control) -> void:
	plate.mouse_filter = Control.MOUSE_FILTER_IGNORE
	plate.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	plate.add_theme_stylebox_override("panel", _box(0.5, 0.0, 0, PLATE_SIDE, 3))
	plate.add_child(words)


static func _box(dark: float, gold: float, edge: int, side: int, top: int) -> StyleBoxFlat:
	var b := StyleBoxFlat.new()
	b.bg_color = Color(INK, dark)
	b.border_color = Color(Ui.COPPER.lerp(GOLD, gold), minf(1.0, gold + 0.25) if gold > 0.0 else 0.0)
	b.set_border_width_all(edge)
	b.set_corner_radius_all(4)
	b.content_margin_left = side
	b.content_margin_right = side
	b.content_margin_top = top
	b.content_margin_bottom = top
	return b


## The edge marks sit in a safe area of their own, over the shade.
func _frame_holder() -> Control:
	_frame_safe.set_anchors_preset(Control.PRESET_FULL_RECT)
	_frame_safe.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_frame_safe.add_child(_frame)
	_safe.get_parent().add_child(_frame_safe)
	return _frame_safe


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
	back.bg_color = Color(INK, 0.8)
	back.set_corner_radius_all(4)
	# a dark edge all round, so a full bar stands off a sky of its own colour
	back.set_expand_margin_all(3)
	b.add_theme_stylebox_override("fill", fill)
	b.add_theme_stylebox_override("background", back)


func _theme() -> Theme:
	var t := Ui.theme().duplicate() as Theme
	t.default_font_size = Ui.BODY
	t.set_stylebox("panel", "PanelContainer", _box(0.95, 0.55, 1, 14, 12))
	var lit := _box(1.0, 1.0, 2, 12, 6)
	lit.bg_color = Ui.SOOT_LIT
	for state: String in ["normal", "hover", "pressed"]:
		t.set_stylebox(state, "Button", _box(0.5, 0.22, 1, 12, 6) if state == "normal" else lit)
	# the lit row has to be found at a glance from across the room: filled, with a thick edge
	var ring := _box(1.0, 1.0, 3, 12, 6)
	ring.bg_color = Color("54402f")
	ring.border_color = BRIGHT
	t.set_stylebox("focus", "Button", ring)
	for kind: String in ["Label", "Button"]:
		t.set_color("font_color", kind, BONE)
	t.set_color("font_outline_color", "Label", Color(INK, 0.9))
	t.set_constant("outline_size", "Label", 6)
	for state: String in ["font_focus_color", "font_hover_color", "font_pressed_color"]:
		t.set_color(state, "Button", Color.WHITE)
	return t
