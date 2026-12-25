class_name Hud
extends CanvasLayer
## What a player needs to see while playing, and only while they need it: health, stamina and hunger, the hotbar, what the
## interact button would do, the objective, a boss, words and gains. Everything sits inside the safe area and grows with
## the player's HUD size. Nothing is built here during play.

const GAINS := 5
const HOTBAR_SHOWN := 5.0
const VITALS_SHOWN := 4.0

## the menu screen showing, or ""
var screen := ""

var _root := Control.new()
var _page := Control.new()
var _vitals := HudVitals.new()
var _slots: Array[ItemSlot] = []
var _hotbar := Ui.row(5)
var _held := Ui.bare("", Ui.HUD, Ui.BONE)
var _prompt_box := PanelContainer.new()
var _prompt := Ui.words("", Ui.HEAD)
var _line := Ui.bare("", Ui.HEAD)
var _subtitle := PanelContainer.new()
var _speaker := Ui.words("", Ui.HUD, Ui.GOLD, Ui.BOLD)
var _spoken := Ui.words("", Ui.HUD)
var _objective := Ui.bare("", Ui.HUD, Ui.GOLD)
var _boss := HudFoeBar.new()
var _target := HudFoeBar.new()
var _hurt := HudHurt.new()
var _level := Ui.column(0)
var _level_words := Ui.bare("", Ui.HEAD, Ui.BONE)
var _gains: Array[Dictionary] = []
var _dot := Ui.bare("·", 34)
var _low := Ui.column(8)
var _line_left := 0.0
var _subtitle_left := 0.0
var _level_left := 0.0
var _hotbar_left := HOTBAR_SHOWN
var _vitals_left := VITALS_SHOWN
var _objective_left := 0.0
var _was := Vector3(-1, -1, -1)
var _prompt_was := ""
var _worn_was := ""


func _ready() -> void:
	layer = 10
	process_mode = Node.PROCESS_MODE_ALWAYS
	_root.theme = Ui.theme()
	_root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_root)
	Ui.fill(_root)
	_root.add_child(_hurt)
	Ui.fill(_hurt)
	_root.add_child(_dot)
	_dot.set_anchors_and_offsets_preset(Control.PRESET_CENTER)
	_page.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_root.add_child(_page)
	_page.add_child(_vitals)
	_build_right()
	_build_low()
	_build_middle()
	_connect()
	_fit()
	_draw_slots()
	Tick.add(self, 12.0)


func _build_right() -> void:
	var right := Ui.column(8)
	_page.add_child(right)
	right.set_anchors_and_offsets_preset(Control.PRESET_TOP_RIGHT)
	right.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	right.custom_minimum_size.x = 250
	_objective.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_objective.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	_objective.custom_minimum_size.x = 250
	right.add_child(_objective)
	for i in GAINS:
		var row := Ui.row(6)
		row.alignment = BoxContainer.ALIGNMENT_END
		var icon := ItemIcon.make(30)
		var words := Ui.bare("", Ui.HUD)
		row.add_child(words)
		row.add_child(icon)
		row.visible = false
		right.add_child(row)
		_gains.append({"row": row, "icon": icon, "words": words, "left": 0.0, "id": "", "n": 0})


func _build_low() -> void:
	_page.add_child(_low)
	_low.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM)
	_low.grow_horizontal = Control.GROW_DIRECTION_BOTH
	_low.grow_vertical = Control.GROW_DIRECTION_BEGIN
	_low.alignment = BoxContainer.ALIGNMENT_END
	_line.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_line.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_line.custom_minimum_size.x = 640
	_low.add_child(_line)
	_subtitle.add_theme_stylebox_override("panel", Ui.box(Color(Ui.SOOT, 0.78), Color.TRANSPARENT, 0, 12))
	_subtitle.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	var talk := Ui.column(0)
	_spoken.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_spoken.custom_minimum_size.x = 600
	talk.add_child(_speaker)
	talk.add_child(_spoken)
	_subtitle.add_child(talk)
	_subtitle.visible = false
	_low.add_child(_subtitle)
	_prompt_box.add_theme_stylebox_override("panel", Ui.box(Color(Ui.SOOT, 0.72), Color(Ui.COPPER, 0.7), 1, 10))
	_prompt_box.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	var row := Ui.row(10)
	row.add_child(Glyph.make("interact", "play", 32))
	row.add_child(_prompt)
	_prompt_box.add_child(row)
	_prompt_box.visible = false
	_low.add_child(_prompt_box)
	_held.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_low.add_child(_held)
	_hotbar.alignment = BoxContainer.ALIGNMENT_CENTER
	_low.add_child(_hotbar)
	for i in Inventory.HOTBAR:
		var s := ItemSlot.make(56, false)
		_slots.append(s)
		_hotbar.add_child(s)


func _build_middle() -> void:
	for b: HudFoeBar in [_boss, _target]:
		_page.add_child(b)
		b.visible = false
	_boss.big = true
	var up := Ui.bare("Level up", 46, Ui.GOLD, Ui.SERIF)
	for l: Label in [up, _level_words]:
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		_level.add_child(l)
	_page.add_child(_level)
	_level.set_anchors_and_offsets_preset(Control.PRESET_CENTER)
	_level.grow_horizontal = Control.GROW_DIRECTION_BOTH
	_level.grow_vertical = Control.GROW_DIRECTION_BEGIN
	_level.visible = false


func _connect() -> void:
	Events.view_changed.connect(func(_what: String) -> void: _draw_slots())
	Events.said.connect(func(text: String, seconds: float, kind: String) -> void: say(text, seconds, kind))
	Events.subtitle.connect(subtitle)
	Events.objective.connect(objective)
	Events.got.connect(gain)
	Events.levelled.connect(func(n: int) -> void:
		_level_words.text = "You are level %d" % n
		_level_left = 3.5
		_vitals_left = VITALS_SHOWN)
	Events.hero_struck.connect(func(amount: int, how: String, from: Vector3) -> void:
		_vitals_left = VITALS_SHOWN
		_hurt.show_blow(amount, how, from))
	Events.screen_opened.connect(func(which: String) -> void:
		screen = which
		_page.visible = false)
	Events.screen_closed.connect(func(which: String) -> void:
		if screen == which:
			screen = ""
			_page.visible = true
			wake())
	Settings.changed.connect(func(key: String) -> void:
		if key in ["hud_scale", "safe_area", "subtitle_size", "high_contrast"]:
			_fit())
	_root.get_viewport().size_changed.connect(_fit)


## Shows everything again for a moment.
func wake() -> void:
	_hotbar_left = HOTBAR_SHOWN
	_vitals_left = VITALS_SHOWN
	_objective_left = 12.0


## The size and the safe area the player chose. The long bars give way before anything can overlap.
func _fit() -> void:
	var r := Ui.safe_rect(_root.get_viewport_rect().size)
	var k := Settings.num("hud_scale") / 100.0
	_page.scale = Vector2(k, k)
	_page.position = r.position
	_page.size = r.size / k
	var wide := clampf(_page.size.x - 2.0 * 268.0, 180.0, 460.0)
	_boss.set_wide(wide)
	_target.set_wide(minf(wide, 260.0))
	for b: HudFoeBar in [_boss, _target]:
		b.position = Vector2((_page.size.x - b.size.x) * 0.5, 0)
	var dark := 0.97 if Settings.on("high_contrast") else 0.75
	(_subtitle.get_theme_stylebox("panel") as StyleBoxFlat).bg_color.a = dark
	(_prompt_box.get_theme_stylebox("panel") as StyleBoxFlat).bg_color.a = dark
	var words := int(Ui.HUD * Settings.num("subtitle_size") / 100.0)
	for l: Label in [_speaker, _spoken]:
		l.add_theme_font_size_override("font_size", words)
	_spoken.custom_minimum_size.x = minf(600.0, _page.size.x - 60.0)
	_line.custom_minimum_size.x = minf(640.0, _page.size.x - 40.0)
	_low.reset_size()


# ------------------------------------------------------------------ every frame: only what moves

func _process(dt: float) -> void:
	var hero := Play.hero
	if hero == null or screen:
		return
	var now := Vector3(hero.hp, hero.stamina, float(Play.view.get("food", 100.0)))
	if now != _was:
		if now.x < _was.x or now.y < _was.y:
			_vitals_left = VITALS_SHOWN
		_was = now
		_vitals.put(hero.hp, hero.max_hp(), hero.stamina, hero.max_stamina(), now.z)
	if hero.hp < hero.max_hp() * 0.6 or now.z < 25.0:
		_vitals_left = VITALS_SHOWN
	_vitals_left -= dt
	_vitals.modulate.a = move_toward(_vitals.modulate.a, 1.0 if _vitals_left > 0.0 else 0.0, dt * 4.0)
	_hotbar_left -= dt
	_hotbar.modulate.a = move_toward(_hotbar.modulate.a, 1.0 if _hotbar_left > 0.0 else 0.35, dt * 4.0)
	_held.modulate.a = clampf(_hotbar_left - 2.0, 0.0, 1.0)
	_objective_left -= dt
	_objective.modulate.a = move_toward(_objective.modulate.a, 1.0 if _objective_left > 0.0 else 0.55, dt * 3.0)
	_line_left -= dt
	_line.modulate.a = clampf(_line_left * 2.0, 0.0, 1.0)
	_line.visible = _line_left > 0.0
	_subtitle_left -= dt
	_subtitle.visible = _subtitle_left > 0.0 and Settings.on("subtitles")
	_level_left -= dt
	_level.visible = _level_left > 0.0
	_level.modulate.a = clampf(_level_left, 0.0, 1.0)
	for g in _gains:
		if g.left > 0.0:
			g.left -= dt
			g.row.modulate.a = clampf(g.left * 2.0, 0.0, 1.0)
			if g.left <= 0.0:
				g.row.visible = false
	_boss.follow(dt)
	_target.follow(dt)


## Twelve times a second: what is worth reading again.
func think(_dt: float) -> void:
	var hero := Play.hero
	if hero == null:
		return
	# talk and trade put their own panel where the hotbar is
	_low.visible = Pad.mode != "menu"
	if Play.prompt != _prompt_was:
		_prompt_was = Play.prompt
		_prompt.text = _prompt_was
		_prompt_box.visible = _prompt_was != ""
	var boss: Node3D
	for f in Play.foes:
		if is_instance_valid(f) and f is Foe and f.boss_id != "" and f.state != Foe.IDLE and f.alive():
			boss = f
	_boss.show_foe(boss)
	var locked: Node3D = hero.lock_on if is_instance_valid(hero.lock_on) else null
	_target.show_foe(locked if locked != boss else null)
	_target.position.y = _boss.size.y + 8.0 if _boss.visible else 0.0
	_dot.visible = screen == "" and not Pad.look_taken and (hero.first_person or hero.holding_pick())


# ------------------------------------------------------------------ things that happen

func say(text: String, seconds := 4.0, kind := "plain") -> void:
	_line.text = text
	_line.add_theme_color_override("font_color", {"bad": Ui.WORSE, "good": Ui.BETTER, "item": Ui.GOLD}.get(kind, Ui.BONE))
	_line_left = seconds


func subtitle(speaker: String, text: String, seconds: float) -> void:
	_speaker.text = speaker
	_speaker.visible = speaker != ""
	_spoken.text = text
	_subtitle_left = seconds if text else 0.0


func objective(text: String) -> void:
	_objective.text = text
	_objective_left = 12.0


## The same thing won twice while its line is still up is counted on that line.
func gain(id: String, n: int) -> void:
	var to: Dictionary = {}
	for g in _gains:
		if g.left > 0.0 and g.id == id:
			to = g
	if to.is_empty():
		to = _gains[0]
		for g in _gains:
			if g.left < to.left:
				to = g
		to.id = id
		to.n = 0
	to.n += n
	to.left = 4.0
	var d := GameData.item(id)
	to.words.text = "%s  +%d" % [d.get("name", id), to.n]
	to.words.add_theme_color_override("font_color", Ui.rarity(d))
	to.icon.show_item(id)
	to.row.visible = true
	_hotbar_left = HOTBAR_SHOWN


func _draw_slots() -> void:
	var items := Play.items()
	var worn := ""
	for i in _slots.size():
		var s: Dictionary = items[i] if i < items.size() else {}
		_slots[i].show_stack(s)
	for s: Dictionary in items:
		if s.equipped and GameData.item(s.def).get("slot", "") == "main":
			worn = s.def
	if worn != _worn_was:
		_worn_was = worn
		_held.text = str(GameData.item(worn).get("name", "")) if worn else ""
		_hotbar_left = HOTBAR_SHOWN
	_vitals.level(Play.level(), int(Play.view.get("xp", 0)), int(Play.view.get("xp_lo", 0)), int(Play.view.get("xp_hi", 1)))
