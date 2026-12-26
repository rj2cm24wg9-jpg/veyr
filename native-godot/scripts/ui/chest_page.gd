class_name ChestPage
extends HBoxContainer
## A chest and the bag side by side. A moves one thing across, left and right change sides (web/src/ui/Homestead.tsx).

signal turned
signal refused(why: String)

var home: Home
var chest := ""
var bag: Inventory
var _sides: Array[VBoxContainer] = []
var _side := 1
var _at := 0


static func make(home_: Home, chest_: String, bag_: Inventory, room: Vector2) -> ChestPage:
	var p := ChestPage.new()
	p.home = home_
	p.chest = chest_
	p.bag = bag_
	p.add_theme_constant_override("separation", 14)
	for head: String in ["In the chest", "In your bag"]:
		var side := VBoxContainer.new()
		side.custom_minimum_size.x = room.x / 2.0 - 7.0
		side.set_meta("head", head)
		p.add_child(side)
		p._sides.append(side)
	return p


func _ready() -> void:
	_draw_page()


func title() -> String:
	var p := home.at(chest)
	return "%s   %d / %d" % ["Storage chest" if p.kind == "chest" else str(Home.pieces()[p.kind].name), (home.plot.chests.get(chest, []) as Array).size(), Home.holds(p)]


func hints() -> Array:
	return [[0, "Enter", "Take one" if _side == 0 else "Store one"], [14, "Left", ""], [15, "Right", "Other side"], [1, "Escape", "Back"]]


func _draw_page() -> void:
	var stock: Array = home.plot.chests.get(chest, [])
	var rows: Array = [stock.map(func(s: Dictionary) -> Array: return [s.id, int(s.n)]), Home.storable(bag).map(func(id: String) -> Array: return [id, bag.count_of(id)])]
	var made: Array = []
	for i in 2:
		BuildPanel._clear(_sides[i])
		_sides[i].add_child(BuildPanel._label(_sides[i].get_meta("head"), Hud.BRIGHT, HudLayout.TEXT))
		if rows[i].is_empty():
			_sides[i].add_child(BuildPanel._label("Nothing stored yet." if i == 0 else "No storable items.", StepCard.DIM, HudLayout.TEXT))
		var list: Array[Button] = []
		for r: Array in rows[i]:
			var b := Button.new()
			b.text = "%s   x%d" % [GameData.item(r[0]).get("name", r[0]), r[1]]
			b.alignment = HORIZONTAL_ALIGNMENT_LEFT
			b.custom_minimum_size.y = 42
			b.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
			ItemIcon.on(b, r[0])
			b.pressed.connect(_move.bind(r[0], i == 1))
			b.focus_entered.connect(_stand.bind(i, list.size()))
			_sides[i].add_child(b)
			list.append(b)
		MenuFocus.chain(list)
		made.append(list)
	for i in 2:
		for k in made[i].size():
			var over: Array = made[1 - i]
			if not over.is_empty():
				made[i][k].set("focus_neighbor_right" if i == 0 else "focus_neighbor_left", (over[mini(k, over.size() - 1)] as Button).get_path())
	if made[_side].is_empty():
		_side = 1 - _side
	if not made[_side].is_empty():
		(made[_side][mini(_at, made[_side].size() - 1)] as Button).grab_focus()
	turned.emit()


func _stand(side: int, row: int) -> void:
	var over := side != _side
	_side = side
	_at = row
	if over:
		turned.emit()


func _move(id: String, putting: bool) -> void:
	var why := home.move(chest, id, putting, bag)
	if why:
		refused.emit(why)
	else:
		_draw_page()
