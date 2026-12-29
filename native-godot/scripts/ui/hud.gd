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
## From the title: carry on with the journey that is kept, or the one just begun.
signal continued
## From the title, by way of choosing: one of PersonLook.PEOPLE.
signal chose_hero(who: StringName)
## From pause: put the journey away and stand at the title again.
signal to_title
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
## The world's running hour (Main.hour), for the clock at the top right. Unset: no clock is shown.
var world_hour := Callable()
## The shared world's day (Main.day, only while shared), for the clock's Day N. Unset or 0: time alone.
var world_day := Callable()
## What stands round the hero (Main.radar): {place, yaw, pts} for the minimap and the place name under it.
## Unset: neither is shown, and the clock stands alone as it did.
var radar := Callable()
## The journey the title offers to continue, in words; empty where there is none kept yet.
var journey := ""
var journey_kept := false
## The chest that is open, by its place on the grid.
var chest := ""

var _health := ProgressBar.new()
var _breath := ProgressBar.new()
var _boss := ProgressBar.new()
var _boss_name := Label.new()
var _mana := ProgressBar.new()
var _worth := Label.new()
## Seconds left of showing level and crowns: when they change, not all the time. The bag, crafting and journal show them too.
var _worth_left := 0.0
var _card := StepCard.new()
var _mark := Waymark.new()
var _banner := PanelContainer.new()
var _banner_rows := VBoxContainer.new()
var _banner_left := 0.0
var _prompt := Label.new()
var _line := Label.new()
var _who := Label.new()
var _dot := Label.new()
var _slots := HBoxContainer.new()
var _panel := PanelContainer.new()
var _title := Label.new()
var _list := VBoxContainer.new()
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
var _slot_width := 100.0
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
var _slot_style := Plate.of(_box(0.62, 0.3, 1, 4, 2))
var _held_style := Plate.of(_box(0.72, 1.0, 2, 4, 2))
var _empty_style := Plate.of(_box(0.4, 0.25, 1, 0, 0))
var _left: VBoxContainer
var _party := VBoxContainer.new()
var _party_head := HBoxContainer.new()
var _party_note := Label.new()
var _party_rows := VBoxContainer.new()
## Somebody wants to come into our world, and which button leads to the answer.
var _door := PanelContainer.new()
var _door_who := Label.new()
var _chat := ChatLog.new()
var _clock := Label.new()
var _clock_plate := PanelContainer.new()
var _clock_minute := -1 ## the minute last written, so the words are not remade every frame
var _clock_day := -1 ## and the day last written with it
var _corner := VBoxContainer.new() ## minimap, place and clock, top right as the web game stacks them
var _minimap := Minimap.new()
var _place := Label.new()
var _radar_left := 0.0 ## seconds until the minimap is asked again: four times a second is plenty for blips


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
	_bar(_breath, Ui.MOSS, Vector2(220, 12))
	_bar(_mana, Ui.VIOLET, Vector2(180, 10))
	_bar(_boss, Ui.BLOOD, Vector2(440, 16))
	var left := _stack(page, Control.PRESET_TOP_LEFT)
	left.add_theme_constant_override("separation", 10)
	left.add_child(_health)
	left.add_child(_breath)
	left.add_child(_mana)
	_party.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN # as wide as the step below it: a name and a code have to fit
	left.add_child(_party)
	_make_party()
	_left = left
	page.add_child(_chat)
	_chat.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_LEFT)
	_chat.grow_vertical = Control.GROW_DIRECTION_BEGIN
	_worth.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_worth.add_theme_font_size_override("font_size", HudLayout.TEXT)
	_worth.add_theme_constant_override("line_spacing", -2)
	_worth.visible = false
	_card.add_theme_stylebox_override("panel", _box(0.5, 0.0, 0, PLATE_SIDE, 3))
	left.add_child(_card)
	left.add_child(_worth)
	# the minimap, the place under it and the world clock under that, top right inside the safe area,
	# as the web game stacks them in its one button
	_clock.add_theme_font_override("font", Ui.SERIF)
	_clock.add_theme_font_size_override("font_size", Ui.HUD)
	_clock.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_plate(_clock_plate, _clock)
	_place.add_theme_font_override("font", Ui.SERIF)
	_place.add_theme_font_size_override("font_size", Ui.SMALL)
	_place.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_minimap.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	_corner.add_theme_constant_override("separation", 2)
	_corner.add_child(_minimap)
	_corner.add_child(_place)
	_corner.add_child(_clock_plate)
	_corner.set_anchors_and_offsets_preset(Control.PRESET_TOP_RIGHT)
	_corner.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	_corner.visible = false
	page.add_child(_corner)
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
	_slots.alignment = BoxContainer.ALIGNMENT_CENTER
	_slots.add_theme_constant_override("separation", 4) # as HudLayout reckons
	_make_slots()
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
	var middle := CenterContainer.new()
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
	var scroll := _scroll
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	scroll.follow_focus = true
	_list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	scroll.add_child(_list)
	inner.add_child(scroll)
	_legend.add_theme_constant_override("h_separation", 26)
	_legend.add_theme_constant_override("v_separation", 6)
	inner.add_child(_legend)
	_edges()
	player.bag.changed.connect(_draw_slots)
	_draw_slots()
	player.progress.changed.connect(_draw_worth)
	_draw_worth()
	# the dark edge is for words over the world: on the panel's own soot nobody sees it, and each line of them is drawn twice
	_panel.theme = Theme.new()
	_panel.theme.set_constant("outline_size", "Label", 0)
	Plate.dress(root)
	finished("Done", "Pay", "Next", 0.0) # not shown: FirstLetters looks for the kinds of letters there are
	root.add_child(FirstLetters.new())


func _process(dt: float) -> void:
	_draw_clock(dt)
	_mana.visible = player.progress.max_mana() > 0
	_mana.max_value = maxi(1, player.progress.max_mana())
	_mana.value = player.mana
	if screen == "":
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
	if screen == "":
		_worth_left = maxf(0.0, _worth_left - dt)
	_worth.visible = _worth_left > 0.0
	# with the largest text there is not always room for both: what is being said goes first
	_fit_chat()
	for c: Control in [_card, _worth]:
		var at := c.get_global_rect()
		c.modulate.a = 0.0 if _line_plate.visible and _line_plate.get_global_rect().intersects(at) or _chat.top() < at.end.y else 1.0
	_dot.visible = screen == "" and (player.first_person or player.holding_pick())
	if screen:
		# the line at the bottom is put away with the rest, so a screen carries the news itself; not what somebody is saying
		var news := _line_left > 0.0 and _who.text == ""
		_notice.text = LOST if Pad.missing else _door_who.text if _door_who.text and together() != "main" else (_line.text.get_slice("\n", 0) if news else (_worth.text if screen in ["bag", "craft", "journal"] else ""))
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


## The web game's clockLabel (ui/hudClock.ts), word for word: HH:MM alone, and Day N only
## where a real count is kept — the shared world's, never a solo game's.
static func clock_label(hour: float, day: float = 0.0) -> String:
	var safe := hour if is_finite(hour) else 0.0
	var minutes := int(floor(fposmod(safe, 24.0) * 60.0))
	var time := "%02d:%02d" % [minutes / 60, minutes % 60]
	var whole_day := int(floor(day)) if is_finite(day) else 0
	return "Day %d – %s" % [whole_day, time] if whole_day > 0 else time


## The running hour, not the title's morning light, with the minimap and place over it: hidden with the rest
## of the page behind any screen, title and heroes included, and while a boss's bar stands, as the web game
## puts its minimap button away then. Shown in the deep as on the surface, as the web HUD shows it in play.
func _draw_clock(dt: float) -> void:
	if not world_hour.is_valid():
		if _corner.visible:
			_corner.visible = false
		return
	var hour := float(world_hour.call())
	var day := int(world_day.call()) if world_day.is_valid() else 0
	var minutes := int(floor(fposmod(hour if is_finite(hour) else 0.0, 24.0) * 60.0))
	if minutes != _clock_minute or day != _clock_day:
		_clock_minute = minutes
		_clock_day = day
		_clock.text = clock_label(hour, day)
	var shown := screen == "" and not _boss.visible
	_radar_left -= dt
	if shown and radar.is_valid() and _radar_left <= 0.0:
		_radar_left = 0.25
		var now: Dictionary = radar.call()
		_minimap.show_radar(now.pts, float(now.yaw))
		if _place.text != str(now.place): # the words are remade only when the place changes
			_place.text = str(now.place)
	if _minimap.visible != radar.is_valid():
		_minimap.visible = radar.is_valid()
		_place.visible = radar.is_valid()
	if _corner.visible != shown: # assigning every frame redraws the plate and its words
		_corner.visible = shown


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
	_health.custom_minimum_size.x = minf(260.0, fit.side)
	_breath.custom_minimum_size.x = minf(220.0, fit.side)
	# narrow enough to stay clear of the boss bar in the middle
	_worth.custom_minimum_size.x = fit.side
	_card.custom_minimum_size.x = fit.side
	_party.custom_minimum_size.x = fit.side
	# the larger the text, the narrower that column, and a line of a friend's would be a tower of single words
	_chat.custom_minimum_size.x = maxf(fit.side, minf(320.0, get_viewport().get_visible_rect().size.x * 0.42 - size.x))
	_boss.custom_minimum_size.x = fit.boss
	_banner.custom_minimum_size.x = fit.boss
	_mark.margin = size.x
	_list_room = fit.list
	_fit_list()
	_slot_width = fit.slot
	_line_room = fit.line
	_fit_line()
	if player.bag:
		_draw_slots()
	for side: String in ["left", "right", "top", "bottom"]:
		var margin := int(size.x if side in ["left", "right"] else size.y)
		_safe.add_theme_constant_override("margin_" + side, margin)
		_frame_safe.add_theme_constant_override("margin_" + side, margin)


## A short screen covers no more of the picture than it needs. One with pages keeps its size, so turning them moves nothing.
func _fit_list() -> void:
	# buttons that need a second line take it from the list
	var most := _list_room.y - maxf(0.0, _legend.size.y - LEGEND)
	var tall := most if screen == "options" else clampf(_list.get_combined_minimum_size().y, 90.0, most)
	_scroll.custom_minimum_size = Vector2(_list_room.x, tall)


## LB and RB in a screen with pages.
func turn(by: int) -> void:
	for c in _list.get_children():
		if c is SettingsPage:
			(c as SettingsPage).turn(by)


## A page with buttons of its own hears them first. True if it took this one.
func page_takes(a: String) -> bool:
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


func _draw_worth() -> void:
	var p := player.progress
	var next: int = GameData.level_xp[p.level()] if p.level() < GameData.level_xp.size() else 0
	var was := _worth.text
	_worth.text = "Level %d   %s   %d crowns" % [p.level(), "%d / %d XP" % [p.xp, next] if next else "%d XP" % p.xp, p.crowns]
	if was and was != _worth.text:
		_worth_left = 6.0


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
	if screen == "heroes" or screen in ["options", "credits", "together"] and came_from == "title":
		open("title")
		return true
	if not UNDER_PAUSE.has(screen) or screen == "together" and came_from != "pause":
		return false
	open("pause")
	return true


func open(which: String) -> void:
	var from := screen
	var row := UNDER_PAUSE.get(from, 0) as int if which == "pause" else 0
	came_from = from
	screen = which
	if which:
		_prompt_row.visible = false # Main stands still behind a screen, so nobody else would take it down
	Pad.menu = which != ""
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
	match which:
		"title":
			_title.text = "Veyrmarch"
			_text(journey if journey_kept else "A new journey waits in Hearthfen.")
			_button("Continue" if journey_kept else "Begin", continued.emit)
			_button("New journey", open.bind("heroes"))
			_button("Play together", open.bind("together"))
			_button("Settings", open.bind("options"))
			_button("Credits", open.bind("credits"))
		"heroes":
			_title.text = "Choose your hero"
			_text("A new journey starts from nothing. This one is saved first and set aside." if journey_kept else "Who walks into Hearthfen? Every one of them can wear, wield and learn everything.")
			for who: StringName in PersonLook.PEOPLE:
				_button("%s — %s" % [str(who).capitalize(), PersonLook.NAMES[who]], chose_hero.emit.bind(who))
			_button("Keep this journey" if journey_kept else "Back", open.bind("title"))
		"bag":
			_title.text = "Backpack   %d / %d" % [player.bag.load_used(), GameData.load_limit]
			for i in player.bag.stacks.size():
				var s := player.bag.stacks[i]
				var name_: String = GameData.item(s.def).get("name", s.def)
				_button("%s%s%s" % [name_, "  x%d" % s.count if s.count > 1 else "", "   (in use)" if s.equipped else ""], func() -> void:
					if player.bag.equip(i):
						open("bag")
						# still on the thing just used, not back at the top
						_light(i))
			if player.bag.stacks.is_empty():
				_text("Nothing yet.")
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
			if story:
				var t := story.tally()
				_text("Every notice here is answered. The road is yours." if t[0] == t[1] else "Work for a newcomer, in the order it is best done. %d of %d done." % t)
			_text("%s   (%s)" % [bell.name, "Done" if player.progress.marks.has("ember") else "Start here"])
			if not player.progress.marks.has("ember"):
				_text("“%s”\n%s. %s." % [note.plea, note.who, note.where])
				_text("Make a Stone Knife: two flint from the creek banks, and wood from the fallen limbs by the forest path.")
				_text(_needs_line(GameData.table("loops").first_ten.KNIFE.inputs.map(func(i: Dictionary) -> Dictionary: return {"name": GameData.item(i.id).name, "have": mini(player.bag.count_of(i.id), int(i.n)), "n": int(i.n)})))
				_text("Pays %d XP, %d crowns and the ember." % [bell.rewards.xp, bell.rewards.crowns])
			if story:
				var later := 0
				for n in story.notices():
					if n.state == "after Tanic's notice":
						later += 1
						continue
					_text("%s   (%s)" % [n.name, n.stamp])
					if n.state == "answered":
						continue
					if n.state != "taken":
						_text(n.about)
						if n.state:
							_text(n.state.left(1).to_upper() + n.state.substr(1))
					if n.stamp in ["Start here", "Under way", "Picked"]:
						for s: Dictionary in n.steps:
							match s.state:
								"done":
									_text("  - %s (done)" % s.text)
								"now":
									_text("  > %s%s%s" % [s.text, "   " + s.progress if s.progress else "", "\n    " + s.where if s.where else ""])
								_:
									_text("  - %s" % s.text)
					if n.stamp == "Under way" and not n.needs.is_empty():
						_text("    " + _needs_line(n.needs))
					if n.state == "taken":
						if n.following:
							_text("On your objective line")
						else:
							_button("Show on objective line: " + n.name, func() -> void:
								story.follow(n.id)
								open("board"))
					elif n.picked:
						_text("On your objective line")
						_button("Put it back: " + n.name, func() -> void:
							story.pick(n.id, false)
							open("board"))
					elif n.pickable:
						_button("Show on objective line: " + n.name, func() -> void:
							story.pick(n.id, true)
							open("board"))
				if later:
					_text("%d more once Tanic's is answered." % later)
			_button("Back to the road", resumed.emit)
		"earth":
			_title.text = "Earthworks"
			_text("%d soil · %d stone" % [player.progress.soil, player.bag.count_of("mat_stone")])
			_text("Digging soil banks it. Backfill puts it back where you dug; stone builds against the rock ahead.")
			_text(player.earth_preview("soil"))
			_text(player.earth_preview("stone"))
			_button("Backfill · Soil (%d)" % player.progress.soil, func() -> void:
				resumed.emit()
				player.lay_earth("soil"))
			_button("Lay · Stone (%d)" % player.bag.count_of("mat_stone"), func() -> void:
				resumed.emit()
				player.lay_earth("stone"))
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
			_button("Leave to title", to_title.emit)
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


## The live board's need chips in words: what is wanted, how much is held, how much is still wanted.
func _needs_line(needs: Array) -> String:
	return " · ".join(needs.map(func(i: Dictionary) -> String:
		return "%s %d/%d, %s" % [i.name, i.have, i.n, "enough gathered" if i.have >= i.n else "still need %d more" % (i.n - i.have)]))


## A quest in the journal: choosing it puts the card and the mark on it.
func _follow_row(id: String, name_: String, about: String) -> void:
	_button("%s%s\n%s" % [name_, "   (following)" if player.progress.follow == id else "", about], func() -> void:
		story.follow(id)
		resumed.emit())


func _light(row: int) -> void:
	var rows := MenuFocus.buttons(_list)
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
	var says: Array = [] if screen == "title" else [[1, "Escape", "Back"]]
	if screen == "options" or not MenuFocus.buttons(_list).is_empty():
		says.push_front([0, "Enter", "Choose"])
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


func _button(text: String, act: Callable) -> void:
	var b := Button.new()
	b.text = text
	b.custom_minimum_size.y = 46
	b.alignment = HORIZONTAL_ALIGNMENT_LEFT
	b.pressed.connect(act)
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
func _make_slots() -> void:
	for i in Inventory.HOTBAR:
		var p := PanelContainer.new()
		var l := Label.new()
		l.name = "Name"
		l.add_theme_font_size_override("font_size", HudLayout.TEXT)
		l.add_theme_constant_override("line_spacing", -4)
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		l.max_lines_visible = 2
		l.custom_minimum_size.y = 50
		l.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
		l.z_index = 1 # after all the plates, which then go to the card as one
		p.add_child(l)
		_slots.add_child(p)


## A full place shows its name. An empty one is a small mark: it is still counted, and hides nothing of the ground.
func _draw_slots() -> void:
	for i in Inventory.HOTBAR:
		var p := _slots.get_child(i) as PanelContainer
		var l := p.get_node("Name") as Label
		var full := i < player.bag.stacks.size()
		l.visible = full
		p.size_flags_vertical = Control.SIZE_FILL if full else Control.SIZE_SHRINK_END
		p.custom_minimum_size = Vector2(_slot_width, 56) if full else Vector2(22, 10)
		p.add_theme_stylebox_override("panel", _slot_style if full else _empty_style)
		if full:
			var s := player.bag.stacks[i]
			l.text = str(GameData.item(s.def).get("name", s.def)) + (" %d" % s.count if s.count > 1 else "")
			l.add_theme_color_override("font_color", BRIGHT if s.equipped else BONE)
			if s.equipped:
				p.add_theme_stylebox_override("panel", _held_style)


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
