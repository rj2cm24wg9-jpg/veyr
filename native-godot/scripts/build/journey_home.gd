class_name JourneyHome
extends Home
## The homestead of the journey being played, for whoever reads a Home: the same names, but the realm holds the truth
## (Game.homestead) and pays, limits and keeps. The book of recipes is a page of the diary, as in the web game (codex.rc).


func follow_game() -> void:
	if not Game.changed.is_connected(_on_changed):
		Game.changed.connect(_on_changed)
		Game.entered.connect(read)
	read()


func let_go() -> void:
	if Game.changed.is_connected(_on_changed):
		Game.changed.disconnect(_on_changed)
		Game.entered.disconnect(read)


func read() -> void:
	plot = Realm._empty_plot() if Game.homestead.is_empty() else Game.homestead
	book.clear()
	var kept: Variant = Game.codex.get("rc")
	if kept is Array:
		for k: Variant in kept:
			if k is String and not book.has(k):
				book.append(k)
	changed.emit()


func _on_changed(part: StringName) -> void:
	if part == &"homestead":
		read()


func place(p: Dictionary, bag: Inventory, heights: Array) -> String:
	var why := issue(p, bag)
	return why if why else _ask({"type": "place", "piece": p, "terrain": heights})


func salvage(p: Dictionary, _bag: Inventory) -> String:
	return _ask({"type": "remove", "key": key(p)})


func rest(p: Dictionary) -> void:
	_ask({"type": "rest", "key": key(p)})


func improve(p: Dictionary, _bag: Inventory) -> String:
	return _ask({"type": "upgrade", "key": key(p)})


func move(chest: String, id: String, putting: bool, _bag: Inventory) -> String:
	return _ask({"type": "deposit" if putting else "withdraw", "key": chest, "id": id})


func craft(r: Dictionary, _bag: Inventory, _web: Vector2) -> String:
	Game.beat() # a station is measured from the last beat
	return str(Game.at_once("homestead_craft", {"recipe": r.id}).get("error", ""))


func learn(bag: Inventory) -> Array[String]:
	var fresh := super(bag)
	if not fresh.is_empty():
		Game.note("rc", book.duplicate())
	return fresh


func from_data(_d: Variant) -> void:
	push_error("The homestead comes from the journey: Game.open or Game.begin")


func _ask(action: Dictionary) -> String:
	Game.beat() # the realm measures from where it last heard us
	return str(Game.at_once("homestead_change", {"action": action}).get("error", ""))
