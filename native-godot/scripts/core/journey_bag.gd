class_name JourneyBag
extends Inventory
## The bag of the journey being played, for whoever reads an Inventory: the same names, but the realm holds the truth
## (Game.bag). Crowns are money, not a stack (see JourneyProgress). Each stack has its realm `uid` as well.

## The visit it was last read in: a new journey's bag is told of before the diary with its order, and waits for `entered`.
var _session := ""


func follow_game() -> void:
	if not Game.changed.is_connected(_on_changed):
		Game.changed.connect(_on_changed)
		Game.entered.connect(read)
	read()


func let_go() -> void:
	if Game.changed.is_connected(_on_changed):
		Game.changed.disconnect(_on_changed)
		Game.entered.disconnect(read)


## Takes the bag in as it stands now, and says so if it is not as it was.
func read() -> void:
	_session = Game.session
	var now: Array[Dictionary] = []
	for s: Dictionary in _in_order(Game.bag):
		if s.def != "coin_crown":
			now.append({"def": s.def, "count": int(s.count), "equipped": bool(s.get("equipped", false)), "uid": s.uid})
	if now != stacks:
		stacks = now
		changed.emit()


func equip(index: int) -> bool:
	if index < 0 or index >= stacks.size() or GameData.item(stacks[index].def).get("slot", "none") == "none":
		return false
	return not Game.at_once("equip", {"uid": stacks[index].uid}).has("error")


## What was made is worn at once, except a pick, as in the web game.
func craft(r: Dictionary) -> String:
	for i: Dictionary in r.inputs:
		if count_of(i.id) < int(i.n):
			return "Not enough %s." % str(GameData.item(i.id).name).to_lower()
	if r.station != "hand":
		Game.beat() # a station is measured from the last beat
	var no := str(Game.at_once("craft", {"recipe": r.id, "station": r.station}).get("error", ""))
	if no == "station":
		return "Stand at the bench or the forge for that."
	if no == "You already have one" or no.begins_with("You can carry only") or no.contains("full"):
		return "No room for that in your pack."
	return no


func add(_def: String, _n: int = 1, _past_load := false) -> int:
	push_error("Only a rule puts something in the bag: ask Game")
	return 0


func take(_def: String, _n: int = 1) -> bool:
	push_error("Only a rule takes something from the bag: ask Game")
	return false


func from_data(_data: Array) -> void:
	push_error("The bag comes from the journey: Game.open or Game.begin")


func _on_changed(part: StringName) -> void:
	if Game.session == _session and (part == &"bag" or part == &"sheet"):
		read()


## The realm keeps no order in the bag. The hero's own is a page of the diary, by uid; what is not on it comes last.
static func _in_order(bag: Array) -> Array:
	var page: Variant = Game.codex.get("order")
	if not page is Array or page.is_empty():
		return bag
	var at: Dictionary = {}
	for i in bag.size():
		var n: int = page.find(bag[i].uid)
		at[bag[i].uid] = n if n >= 0 else page.size() + i
	var out := bag.duplicate()
	out.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return at[a.uid] < at[b.uid])
	return out
