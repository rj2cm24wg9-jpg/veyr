class_name CraftPage
extends VBoxContainer
## Crafting, for a stick and four buttons: up and down choose, left and right say how many, A makes them, LB and RB turn to
## another kind of thing. What it says is the
## web game's (ui/Crafting.tsx). It decides nothing: Main makes the things, by the rules of the bag.

## So many of this, please.
signal wanted(recipe: Dictionary, times: int)
## Another row or number, so the buttons at the foot mean something else.
signal turned

const READY := Color("9fc27e")
const SHORT := Color("d08a60")

var _bag: Inventory
var _room := Vector2(600, 400)
## What can be made here, and of it what is listed: one kind, or all.
var _all: Array[Dictionary] = []
var _recipes: Array[Dictionary] = []
var kind := "all"
var _tabs := HFlowContainer.new()
var _left := VBoxContainer.new()
var _plate := PanelContainer.new()
## Where this is, as Builder.workplace tells it. Empty: by hand, anywhere.
var _place: Dictionary = {}
var _rows: Array[Button] = []
var _at := 0
var _times := 1
var _card := VBoxContainer.new()
## The way the stick has already been taken, until it comes back.
var _pushed := ""
var _stale := false
var _scroll := ScrollContainer.new()
## Frames left in which the lit row is brought into sight: rows have no place until they have been laid out.
var _bring := 3


## `lit`: the recipe to stand on, or "" for the first that can be made.
static func make(bag: Inventory, room: Vector2, lit := "", place := {}, of := "all") -> CraftPage:
	var p := CraftPage.new()
	p._bag = bag
	p._room = room
	p._place = place
	for r: Dictionary in place.get("recipes", GameData.rows("recipes")):
		if r.station == "hand" or place.has("recipes"):
			p._all.append(r)
	p._list(of, lit)
	return p


## What a recipe is sorted under, by the web game's own rule (ui/craftCategory.ts, written out by tools/export_data.mjs).
static func kind_of(r: Dictionary) -> String:
	return "structures" if r.has("improves") else GameData.table("craft_kinds").get(r.out, "misc")


## The kinds there is something of, in the web's order: [id, name, how many]. An empty one would leave nothing to light.
func kinds() -> Array:
	var out := []
	for c: Array in GameData.table("ui_rules").craftCategory.CRAFT_CATS:
		var n := _all.size() if c[0] == "all" else _all.filter(func(r: Dictionary) -> bool: return kind_of(r) == c[0]).size()
		if n:
			out.append([c[0], c[1], n])
	return out


func turn(by: int) -> void:
	var all := kinds()
	if all.size() < 3: # one kind alone is the same as all of it
		return
	_list(all[posmod(all.find_custom(func(k: Array) -> bool: return k[0] == kind) + by, all.size())][0])
	_times = 1
	_fill()


func _list(of: String, lit := "") -> void:
	kind = of if _all.any(func(r: Dictionary) -> bool: return kind_of(r) == of) else "all"
	_recipes = _all.filter(func(r: Dictionary) -> bool: return kind == "all" or kind_of(r) == kind)
	_at = maxi(_recipes.find_custom(func(r: Dictionary) -> bool: return r.id == lit if lit else _most(r) > 0), 0)


func _ready() -> void:
	size_flags_horizontal = Control.SIZE_EXPAND_FILL
	add_theme_constant_override("separation", 8)
	_tabs.alignment = FlowContainer.ALIGNMENT_CENTER
	_tabs.add_theme_constant_override("h_separation", 18)
	_tabs.add_theme_constant_override("v_separation", 0)
	add_child(_tabs)
	var both := HBoxContainer.new()
	both.add_theme_constant_override("separation", 14)
	add_child(both)
	_left.custom_minimum_size.x = _room.x * 0.44
	# a bench has more to make than fits: the list moves, and the card beside it stays
	_scroll.follow_focus = true
	_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	_scroll.vertical_scroll_mode = ScrollContainer.SCROLL_MODE_SHOW_NEVER
	_scroll.add_child(_left)
	both.add_child(_scroll)
	_plate.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var style := StyleBoxFlat.new()
	style.bg_color = Color(Hud.INK, 0.6)
	style.border_color = Color(Hud.GOLD, 0.4)
	style.set_border_width_all(1)
	style.set_corner_radius_all(4)
	style.set_content_margin_all(10)
	_plate.add_theme_stylebox_override("panel", Plate.of(style))
	both.add_child(_plate)
	_card.add_theme_constant_override("separation", 0)
	_plate.add_child(_card)
	_bag.changed.connect(func() -> void: _stale = true)
	_fill()


## The kinds above and the rows of the one that is lit.
func _fill() -> void:
	for old in _tabs.get_children() + _left.get_children():
		old.get_parent().remove_child(old)
		old.queue_free()
	_rows.clear()
	var room := _room.y
	var all := kinds()
	if all.size() > 2:
		_tabs.add_child(PadGlyph.fixed(Pad.LB, "["))
		for k: Array in all:
			var l := Label.new()
			l.text = "%s %d" % [k[1], k[2]]
			l.set_meta("kind", k[0])
			l.add_theme_color_override("font_color", Hud.BRIGHT if k[0] == kind else StepCard.DIM)
			_tabs.add_child(l)
		_tabs.add_child(PadGlyph.fixed(5, "]"))
		room -= _tabs_tall() + 8.0
	# always as tall, so that nothing moves when another row is lit
	_plate.custom_minimum_size.y = minf(room, 290.0)
	for i in _recipes.size():
		var b := Button.new()
		b.custom_minimum_size.y = 46
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		b.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
		b.pressed.connect(_press)
		b.gui_input.connect(_count.bind(b))
		b.focus_entered.connect(_stand.bind(i))
		_left.add_child(b)
		_rows.append(b)
	MenuFocus.chain(_rows)
	_draw_page()
	_scroll.custom_minimum_size.y = minf(room, _left.get_combined_minimum_size().y)
	# and as tall for a short kind as for all of it
	if _rows:
		var gap := _left.get_theme_constant("separation")
		_plate.custom_minimum_size.y = maxf(_plate.custom_minimum_size.y, minf(room, _all.size() * (_rows[0].get_combined_minimum_size().y + gap) - gap))
	_bring = 3
	if _rows:
		_rows[_at].grab_focus()


## How high the kinds stand, on as many lines as they need. They are laid out only later.
func _tabs_tall() -> float:
	var x := 0.0
	var line := 0.0
	var tall := 0.0
	for c: Control in _tabs.get_children():
		var s := c.get_combined_minimum_size()
		if x > 0.0 and x + s.x > _room.x:
			tall += line
			x = 0.0
			line = 0.0
		x += s.x + 18.0
		line = maxf(line, s.y)
	return tall + line


func _process(_dt: float) -> void:
	if _pushed and not Input.is_action_pressed(_pushed):
		_pushed = ""
	if _stale: # with friends the world goes on, and what they win is shared
		_draw_page()
	if _bring > 0 and _rows:
		_bring -= 1
		_scroll.ensure_control_visible(_rows[_at])


## The buttons and what they do now, as the foot of a screen takes them.
func hints() -> Array:
	var r := _recipes[_at]
	var says: Array = [[1, "Escape", "Back"]]
	var most := _most(r)
	if most > 0:
		if most > 1:
			says = [[14, "Left", ""], [15, "Right", "How many"]] + says
		says.push_front([0, "Enter", "Craft %d" % _times if _times > 1 else ("Improve" if r.has("improves") else "Craft")])
	elif _idle(r) >= 0:
		says.push_front([0, "Enter", "Equip"])
	return says


## Where a raw material grows or lies, or "" when nobody can fetch it by hand yet.
static func grows(id: String) -> String:
	var zones := GameData.table("zones")
	for zone: String in zones:
		for n: Dictionary in GameData.rows("gather_nodes"):
			if n.item == id and n.zone == zone and int(n.tier) < 2:
				var called := str(zones[zone].name).get_slice(" & ", 0)
				return "Gather in " + ("the " + called.substr(4) if called.begins_with("The ") else called)
	return ""


func _stand(i: int) -> void:
	if i != _at:
		_at = i
		_times = 1
		_draw_page()


func _press() -> void:
	var r := _recipes[_at]
	var i := _idle(r)
	if i >= 0:
		_bag.equip(i)
		_draw_page()
	else:
		wanted.emit(r, _times)


func _count(e: InputEvent, b: Button) -> void:
	for by: int in [-1, 1]:
		var way := "ui_left" if by < 0 else "ui_right"
		if e.is_action_pressed(way, true):
			# a stick tells every small move of its way across: one push is one more, and holding it is MenuRepeat's
			if not e is InputEventJoypadMotion or _pushed != way:
				_times = clampi(_times + by, 1, maxi(1, _most(_recipes[_at])))
				_draw_page()
			if e is InputEventJoypadMotion:
				_pushed = way
			b.accept_event()


func _worn(r: Dictionary) -> bool:
	return GameData.item(r.out).get("slot", "none") != "none"


## Why it cannot be made here yet, whatever is carried, or "".
func _lock(r: Dictionary) -> String:
	if Home.level_of(r) > int(_place.get("level", Home.level_of(r))):
		return "Unlocks at level %d" % Home.level_of(r)
	if int(r.get("stationTier", 1)) > int(_place.get("tiers", {}).get(r.station, 1)):
		return "Requires %s · Tier %d" % [GameData.table("station_rules").base_stations.BASE_STATIONS[r.station].name, int(r.stationTier)]
	return ""


## What there is of a material: a home station also takes from the chests.
func _have(r: Dictionary, id: String) -> int:
	return _bag.count_of(id) + (_place.home.stored(id) if r.has("stationTier") else 0)


## The most that can be made now, tried on a copy of the bag so that its rules stand in one place. What is worn is made once.
func _most(r: Dictionary) -> int:
	if _worn(r) and _bag.count_of(r.out) > 0:
		return 0
	if _lock(r):
		return 0
	if r.has("improves"):
		return 1 if r.inputs.all(func(i: Dictionary) -> bool: return _have(r, i.id) >= int(i.n)) else 0
	var copy := Inventory.new()
	copy.from_data(_bag.to_data())
	var stores: Home = _place.home.twin() if r.has("stationTier") else null
	var n := 0
	while n < (1 if _worn(r) else 99) and (stores.spend(r, copy) if stores else copy.craft(r)) == "":
		n += 1
	return n


## The place in the bag of what this makes, when it is carried and not in use. -1 otherwise.
func _idle(r: Dictionary) -> int:
	if not _worn(r) or _in_use(r):
		return -1
	return _bag.stacks.find_custom(func(s: Dictionary) -> bool: return s.def == r.out)


func _in_use(r: Dictionary) -> bool:
	return _bag.stacks.any(func(s: Dictionary) -> bool: return s.def == r.out and s.equipped)


func _draw_page() -> void:
	_stale = false
	if _recipes.is_empty():
		return
	for i in _rows.size():
		var needs: Array = _recipes[i].inputs.map(func(n: Dictionary) -> Dictionary:
			return {"name": GameData.item(n.id).name, "have": mini(int(n.n), _have(_recipes[i], n.id)), "n": int(n.n)})
		var ready_ := needs.all(func(n: Dictionary) -> bool: return n.have >= n.n)
		var under := ",  ".join(needs.map(func(n: Dictionary) -> String: return "%s %d / %d" % [n.name, n.have, n.n]))
		if _worn(_recipes[i]) and _bag.count_of(_recipes[i].out) > 0:
			under = _whose(_recipes[i])
			ready_ = false
		elif _lock(_recipes[i]):
			under = _lock(_recipes[i])
			ready_ = false
		_rows[i].text = "%s%s\n%s" % [_recipes[i].name, "   ready" if ready_ else "", under]
		if ready_:
			_rows[i].remove_theme_color_override("font_color")
		else:
			_rows[i].add_theme_color_override("font_color", StepCard.DIM)
	var r := _recipes[_at]
	var most := _most(r)
	_times = clampi(_times, 1, maxi(1, most))
	_draw_card(r, most)
	turned.emit()


func _whose(r: Dictionary) -> String:
	return "Yours: in your hand" if _in_use(r) else "Yours: in your bag"


func _draw_card(r: Dictionary, most: int) -> void:
	for c in _card.get_children():
		_card.remove_child(c)
		c.queue_free()
	var d := GameData.item(r.out)
	var mine := _worn(r) and _bag.count_of(r.out) > 0
	_say(r.name, Hud.BONE, 22)
	_say(_whose(r) if mine else ("This station, tier 2" if d.is_empty() else "%s · tier %d" % [d.rarity, int(d.tier)]), Hud.BRIGHT if mine else StepCard.DIM)
	var short: Array[String] = []
	var done: Array[String] = []
	var missing := 0
	for i: Dictionary in r.inputs:
		var have := _have(r, i.id)
		var need := int(i.n) * _times
		(done if have >= need else short).append("%s %d / %d" % [GameData.item(i.id).name, have, need])
		if have < need:
			short.append(grows(i.id))
			missing += need - have
	if not mine and _lock(r):
		_say(_lock(r), SHORT)
	if not mine:
		_say("Still missing %d material%s" % [missing, "" if missing == 1 else "s"] if missing else "All materials ready", SHORT if missing else READY)
	for i in short.size():
		if short[i]:
			_say(short[i], SHORT if i % 2 == 0 else StepCard.DIM)
	for line in done:
		_say(line, READY)
	_say(str(GameData.table("item_descriptions").get(r.out, "")), StepCard.DIM)
	if not mine and short.is_empty() and most == 0 and _lock(r) == "":
		_say("Not enough room for more healing items." if d.kind == "consumable" and d.heal > 0 else "No room for that in your pack.", SHORT)
	if most > 1:
		_say("%d / %d" % [_times, most], Hud.BRIGHT, 22)


func _say(text: String, color: Color, size_ := HudLayout.TEXT) -> void:
	if text == "":
		return
	var l := Label.new()
	l.text = text
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.add_theme_font_size_override("font_size", size_)
	l.add_theme_color_override("font_color", color)
	_card.add_child(l)
