class_name Menus
extends CanvasLayer
## The shell all menus live in: tabs along the top changed with LB and RB, one screen in the middle, and what the buttons
## do along the bottom. B always goes back one step and never leaves the game.
##
## Another part of the game can add a screen of its own:
##   Main.systems.menus.register("shop", my_control)        # then Events.screen_wanted.emit("shop", {"id": "hv_market"})
## The control may have any of MenuScreen's methods and properties: title, open(args), close(), hints(), on_menu(action), first().

const TABS := [["bag", "Bag"], ["gear", "Gear"], ["craft", "Crafting"], ["journal", "Journal"], ["map", "Map"], ["pause", "Menu"]]
const MOVE := 0.12

## the name of the screen showing, or ""
var screen := ""
## the title page turns this off: there is no world to stop there
var stops_time := true

var _screens: Dictionary = {}
## what B goes back to: [name, args], the last one is showing
var _stack: Array[Array] = []
var _root := Control.new()
var _shade := ColorRect.new()
var _frame := Control.new()
var _top := Ui.row(4)
var _tabs: Array[Button] = []
var _title := Ui.words("", Ui.TITLE, Ui.GOLD, Ui.SERIF)
var _crowns := Ui.words("", Ui.HEAD, Ui.GOLD)
var _body := MarginContainer.new()
var _hints := Ui.row(8)
var _note := Ui.words("", Ui.HEAD, Ui.BONE)
var _note_box := PanelContainer.new()
var _note_left := 0.0
var _tween: Tween


func _ready() -> void:
	layer = 20
	process_mode = Node.PROCESS_MODE_ALWAYS
	# every button goes through Pad, so nothing is pressed twice
	for a: StringName in InputMap.get_actions():
		if a.begins_with("ui_"):
			InputMap.action_erase_events(a)
	_root.theme = Ui.theme()
	add_child(_root)
	Ui.fill(_root)
	_root.visible = false
	_shade.color = Color(0.075, 0.055, 0.095, 0.86)
	_root.add_child(_shade)
	Ui.fill(_shade)
	_root.add_child(_frame)
	var page := Ui.column(8)
	_frame.add_child(page)
	Ui.fill(page)
	_build_top(page)
	page.add_child(Ui.rule())
	_body.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_body.mouse_filter = Control.MOUSE_FILTER_IGNORE
	page.add_child(_body)
	page.add_child(Ui.rule())
	_hints.custom_minimum_size.y = 32
	_hints.alignment = BoxContainer.ALIGNMENT_END
	page.add_child(_hints)
	for i in 6:
		_hints.add_child(Glyph.make("back"))
		_hints.add_child(Ui.words("", Ui.BODY, Ui.DUST))
	_note_box.add_child(_note)
	_note_box.visible = false
	_root.add_child(_note_box)
	for pair: Array in [["bag", "bag_screen"], ["gear", "gear_screen"], ["craft", "craft_screen"], ["journal", "journal_screen"], ["map", "map_screen"],
			["pause", "pause_screen"], ["settings", "settings_screen"], ["controls", "controls_screen"], ["confirm", "confirm_screen"], ["credits", "credits_screen"]]:
		var path := "res://scripts/ui/screens/%s.gd" % pair[1]
		if ResourceLoader.exists(path):
			register(pair[0], (load(path) as GDScript).new())
	Events.screen_wanted.connect(open)
	Events.said.connect(_on_said)
	Pad.menu.connect(_on_menu)
	Pad.method_changed.connect(func(_m: String) -> void: _mouse(screen != ""))
	Settings.changed.connect(func(key: String) -> void:
		if key in ["hud_scale", "safe_area", "high_contrast"]:
			_fit())
	_root.get_viewport().size_changed.connect(_fit)
	_fit()


func _exit_tree() -> void:
	if screen:
		Pad.mode = "play"


func _build_top(page: Control) -> void:
	_top.custom_minimum_size.y = 44
	page.add_child(_top)
	_top.add_child(Glyph.make("section_previous"))
	for t: Array in TABS:
		var b := Button.new()
		b.text = t[1]
		b.flat = true
		b.focus_mode = Control.FOCUS_NONE
		b.custom_minimum_size.x = 84
		b.add_theme_font_size_override("font_size", Ui.HEAD)
		b.pressed.connect(func() -> void: _to_tab(t[0]))
		b.draw.connect(func() -> void:
			if screen == t[0]:
				b.draw_line(Vector2(6, b.size.y - 2), Vector2(b.size.x - 6, b.size.y - 2), Ui.GOLD, 3.0))
		_tabs.append(b)
		_top.add_child(b)
	_top.add_child(Glyph.make("section_next"))
	_top.add_child(_title)
	_crowns.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_crowns.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	_top.add_child(_crowns)


## The menus take the player's size as far as a page of them still fits on the screen, and never shrink below reading size.
func _fit() -> void:
	var r := Ui.safe_rect(_root.get_viewport_rect().size)
	var k := maxf(minf(maxf(1.0, Settings.num("hud_scale") / 100.0), minf(r.size.x / 1010.0, r.size.y / 560.0)), 0.75)
	_frame.scale = Vector2(k, k)
	_shade.color = Color(0.075, 0.055, 0.095, shade())
	_frame.position = r.position
	_frame.size = r.size / k


## How dark it is behind a page.
static func shade() -> float:
	return 0.97 if Settings.on("high_contrast") else 0.86


# ------------------------------------------------------------------ screens

## Adds a screen under a name, or puts one in the place of another. It is hidden until it is asked for.
func register(name_: String, node: Control) -> void:
	if _screens.has(name_):
		_screens[name_].queue_free()
	_screens[name_] = node
	if &"menus" in node:
		node.set(&"menus", self)
	node.visible = false
	node.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_body.add_child(node)


func has(name_: String) -> bool:
	return _screens.has(name_)


## Opens a screen: over the one that is showing, if there is one, so that B comes back to it.
func open(name_: String, args: Dictionary = {}) -> void:
	if not _screens.has(name_) or name_ == screen:
		return
	var from := get_viewport().gui_get_focus_owner()
	if screen:
		_stack.back().append(from)
	_stack.append([name_, args])
	_show(name_, args)


## One step back: the screen before is told "again", so that it can stay as it was left. The last one closes the menus and gives the game its buttons again.
func back() -> void:
	if _stack.size() <= 1:
		close()
		return
	_stack.pop_back()
	var to: Array = _stack.back()
	_show(to[0], to[1].merged({"again": true}, true))
	if to.size() > 2:
		var was: Variant = to.pop_back()
		if is_instance_valid(was) and was is Control and was.is_visible_in_tree():
			was.grab_focus()


func close() -> void:
	if screen == "":
		return
	var was := screen
	_leave()
	_stack.clear()
	screen = ""
	_root.visible = false
	if stops_time:
		get_tree().paused = false
	Pad.mode = "play"
	_mouse(false)
	Events.screen_closed.emit(was)


func _show(name_: String, args: Dictionary) -> void:
	var was := screen
	_leave()
	if was:
		Events.screen_closed.emit(was)
	var node: Control = _screens[name_]
	screen = name_
	Pad.mode = "menu"
	if stops_time:
		get_tree().paused = not Game.online
	_mouse(true)
	_root.visible = true
	node.visible = true
	if node.has_method(&"open"):
		node.call(&"open", args)
	_dress()
	refocus()
	if _tween:
		_tween.kill()
	_body.modulate.a = 0.0
	_tween = create_tween().set_pause_mode(Tween.TWEEN_PAUSE_PROCESS)
	_tween.tween_property(_body, "modulate:a", 1.0, MOVE)
	Events.screen_opened.emit(name_)


func _leave() -> void:
	if screen:
		var node: Control = _screens[screen]
		if node.has_method(&"close"):
			node.call(&"close")
		node.visible = false


## The tabs, the title and the line of buttons for the screen that is showing.
func _dress() -> void:
	var node: Control = _screens[screen]
	var tabbed := _tab_of(screen) >= 0
	for i in _top.get_child_count():
		(_top.get_child(i) as Control).visible = tabbed
	for i in _tabs.size():
		_tabs[i].add_theme_color_override("font_color", Ui.GOLD if TABS[i][0] == screen else Ui.DUST)
		_tabs[i].queue_redraw()
	_title.visible = not tabbed
	_title.text = str(node.get(&"title")) if node.get(&"title") else ""
	_crowns.visible = tabbed
	_crowns.text = "%d crowns" % int(Game.view.get("crowns", 0)) if Game.playing else ""
	rehint()


## Draws the line of buttons again: a screen calls it when what is chosen changes what they do.
func rehint() -> void:
	if screen == "":
		return
	var node: Control = _screens[screen]
	var list: Array = (node.call(&"hints") as Array).duplicate() if node.has_method(&"hints") else []
	if not list.any(func(h: Array) -> bool: return h[0] == "back"):
		list.append(["back", "Back" if _stack.size() > 1 or not stops_time else "Return to the game"])
	for i in 6:
		var g: Glyph = _hints.get_child(i * 2)
		var l: Label = _hints.get_child(i * 2 + 1)
		g.visible = i < list.size() and list[i][1] != ""
		l.visible = g.visible
		if g.visible:
			g.show_action(list[i][0])
			l.text = str(list[i][1]) + "  "


func _tab_of(name_: String) -> int:
	for i in TABS.size():
		if TABS[i][0] == name_:
			return i if stops_time else -1
	return -1


func _to_tab(name_: String) -> void:
	if name_ == screen or not _screens.has(name_):
		return
	_stack.assign([[name_, {}]])
	_show(name_, {})


# ------------------------------------------------------------------ the controller

func _on_menu(a: String, down: bool) -> void:
	if not down or screen == "":
		return
	var node: Control = _screens[screen]
	if node.has_method(&"on_menu") and node.call(&"on_menu", a):
		return
	match a:
		"back": back()
		"pause": close() if stops_time else back()
		"accept":
			var at := get_viewport().gui_get_focus_owner()
			if at is Button and not at.disabled:
				at.pressed.emit()
		"up", "down", "left", "right": move(a)
		"section_next", "section_previous":
			var i := _tab_of(screen)
			if i >= 0:
				for k in range(1, TABS.size()):
					var to: String = TABS[posmod(i + (k if a == "section_next" else -k), TABS.size())][0]
					if _screens.has(to):
						_to_tab(to)
						break


## Moves what is chosen one step. At an edge it stays where it is.
func move(a: String) -> void:
	var at := get_viewport().gui_get_focus_owner()
	if at == null:
		refocus()
		return
	var to := at.find_valid_focus_neighbor({"up": SIDE_TOP, "down": SIDE_BOTTOM, "left": SIDE_LEFT, "right": SIDE_RIGHT}[a])
	if to and _screens[screen].is_ancestor_of(to):
		to.grab_focus()


## Gives the controller something to hold in the screen that is showing.
func refocus() -> void:
	var node: Control = _screens[screen]
	var to: Control = node.call(&"first") if node.has_method(&"first") else first_button(node)
	if to:
		to.grab_focus()
	else:
		get_viewport().gui_release_focus()


static func first_button(under: Node) -> Control:
	for c in under.get_children():
		if c is Control and not c.visible:
			continue
		if c is Button and c.focus_mode == Control.FOCUS_ALL and not c.disabled:
			return c
		var deeper := first_button(c)
		if deeper:
			return deeper
	return null


func _process(dt: float) -> void:
	if screen == "":
		return
	# what was chosen may have been used up or hidden
	var at := get_viewport().gui_get_focus_owner()
	if at == null or not at.is_visible_in_tree() or not _screens[screen].is_ancestor_of(at):
		refocus()
	if _note_left > 0.0:
		_note_left -= dt
		_note_box.modulate.a = clampf(_note_left * 3.0, 0.0, 1.0)
		_note_box.visible = _note_left > 0.0


## A line said while a menu is up is shown over the menu, where the player is looking.
func _on_said(text: String, seconds: float, kind: String) -> void:
	if screen == "" or text == "":
		return
	_note.text = text
	_note.add_theme_color_override("font_color", {"bad": Ui.WORSE, "good": Ui.BETTER, "item": Ui.GOLD}.get(kind, Ui.BONE))
	_note_left = seconds
	_note_box.visible = true
	_note_box.reset_size()
	var view := _root.get_viewport_rect().size
	_note_box.position = Vector2((view.x - _note_box.size.x) * 0.5, view.y * 0.80)


func _mouse(free: bool) -> void:
	if DisplayServer.get_name() != "headless":
		# with a controller in hand the arrow is put away, or it would light whatever it happens to lie on
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE if (free or not stops_time) and Pad.method == "keys" else Input.MOUSE_MODE_CAPTURED
