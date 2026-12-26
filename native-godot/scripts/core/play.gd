extends Node
## Autoload. One place where the screens, the people, the bosses and the land's systems ask about the journey being
## played. It adds no rule of its own: Game holds the realm's answers, Near what X does here, Land the ground, and the hero
## stands in Fighter.mine. What happens to any of them is told on in Events.

const Thing := preload("res://scripts/play/near.gd").Thing

## what the realm shows this player of themselves: name, level, xp, items, flags, quests... Read only.
var view: Dictionary = {}
## the node the land and everybody in it hang under: height_at, surface_at, water_at, bounds
var world: Node3D
var weather := "clear"
var prompt := ""

var hero: Hero:
	get: return Fighter.mine as Hero
var realm: Realm:
	get: return Game.realm
var member: String:
	get: return Game.hero
var zone: String:
	get: return Game.zone
var hour: float:
	get: return Game.hour
	set(v): Game.hour = v
var day: int:
	get: return Game.day
## true from the moment the hero can move until the title screen
var playing: bool:
	get: return Game.playing() and Fighter.mine != null
var online: bool:
	get: return Game.shared()
## this machine's realm is the one that answers (alone, or hosting)
var host: bool:
	get: return Game.realm != null
## everybody who can be fought now
var foes: Array[Target]:
	get: return Target.all
## the other players' heroes, by character
var friends: Dictionary:
	get:
		var out: Dictionary = {}
		for f in Fighter.all:
			if f != Fighter.mine:
				out[f.id] = f
		return out
var nearest: Thing:
	get: return Near.chosen

var _stale := false
var _level := 0
var _hour := -1


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	Game.changed.connect(_on_changed)
	Game.entered.connect(func() -> void:
		_level = 0
		refresh("all"))
	Game.left.connect(func() -> void: view = {})
	Game.said.connect(func(words: String) -> void: Events.said.emit(words, 3.5, "plain"))
	Game.paid.connect(_on_paid)
	Near.prompt.connect(func(words: String) -> void: prompt = words)
	Land.leaving.connect(func(from: String) -> void: Events.zone_left.emit(from))
	Land.arrived.connect(func(to: String) -> void: Events.zone_entered.emit(to))
	Foes.slain.connect(func(foe: Foe, _by_us: bool) -> void: Events.foe_fell.emit(foe))
	Sound.subtitle.connect(func(speaker: String, words: String, seconds: float, _channel: String, _line: String) -> void:
		Events.subtitle.emit(speaker, words, seconds))


# ------------------------------------------------------------------ the realm

## Asks the realm to do something; always awaited, since a guest waits for the host. {"error": words for the player} when
## the answer is no.
func ask(rule: String, args: Dictionary = {}) -> Dictionary:
	var r: Dictionary
	match rule:
		"swap_places":
			r = _swap(int(args.a), int(args.b))
		_:
			r = await Game.ask(rule, args)
	if r.has("error"):
		return r
	for id: String in r.get("got", {}) if r.get("got") is Dictionary else {}:
		Events.got.emit(id, int(r.got[id]))
	return r


## Tells the player what an answer paid.
func gained(r: Dictionary) -> void:
	Game.gained(r)


func refresh(what: String) -> void:
	_stale = false
	var s := Game.sheet
	view = s.duplicate()
	view["items"] = _in_order(Game.bag)
	view["member_flags"] = Game.member_flags
	view["nodes"] = Game.nodes
	view["hp"] = Game.hp
	view["beats"] = Game.codex.get("sb", [])
	view["finds"] = Game.codex.get("finds", [])
	view["food"] = hero.hunger if hero else 80.0
	if hero:
		view["max_hp"] = hero.max_hp
		view["max_stamina"] = hero.max_stamina
	var now := level()
	if _level > 0 and now > _level:
		Events.levelled.emit(now)
	_level = now
	Events.view_changed.emit(what)


## Many parts change in one call of the realm; the screens are told once, after it.
func _on_changed(part: StringName) -> void:
	if part == &"clock":
		if int(Game.hour) != _hour:
			_hour = int(Game.hour)
			Events.hour_struck.emit(_hour)
		return
	if not _stale:
		_stale = true
		refresh.call_deferred(String(part))


func _on_paid(r: Dictionary) -> void:
	var sum: Dictionary = {}
	for d: Variant in r.get("drops", []):
		var id: String = d.get("item", d.get("def", "")) if d is Dictionary else str(d[0])
		sum[id] = int(sum.get(id, 0)) + int(d.get("n", 1) if d is Dictionary else d[1])
	for id: String in sum:
		Events.got.emit(id, sum[id])


# ------------------------------------------------------------------ what we hold

func items() -> Array:
	return view.get("items", [])


func count(def: String) -> int:
	return Game.count(def)


## The table entry of what is worn in a slot, or {}.
func equipped(slot: String) -> Dictionary:
	var worn := Game.worn(slot)
	return GameData.item(worn["def"]) if worn else {}


func level() -> int:
	return int(Game.sheet.get("level", 1))


func has_flag(id: String) -> bool:
	return Game.flag(id)


## The realm keeps no order in the bag; ours is a page of the diary, by uid.
func _in_order(bag: Array) -> Array:
	var order: Variant = Game.codex.get("order") # anything may stand in a diary
	var out := bag.duplicate()
	if order is Array and not order.is_empty():
		var place: Dictionary = {}
		for i in order.size():
			place[order[i]] = i
		var was: Dictionary = {}
		for i in bag.size():
			was[bag[i]["uid"]] = place.get(bag[i]["uid"], order.size() + i)
		out.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return was[a["uid"]] < was[b["uid"]])
	return out


func _swap(a: int, b: int) -> Dictionary:
	var row := items().map(func(s: Dictionary) -> String: return s["uid"])
	if a < 0 or b < 0 or a >= row.size() or b >= row.size():
		return {"error": "There is nothing there"}
	var held: String = row[a]
	row[a] = row[b]
	row[b] = held
	Game.note("order", row)
	refresh("bag")
	return {"items": items()}


# ------------------------------------------------------------------ words, and what the interact button would do

## `kind`: "plain", "good", "bad" or "item"
func say(words: String, kind := "plain", seconds := 3.5) -> void:
	Events.said.emit(words, seconds, kind)


func offer(i: Interact) -> Interact:
	Near._things[i.id] = i
	return i


func withdraw(i: Interact) -> void:
	if i:
		Near.drop(i.id)
		if Near.chosen == i:
			Near.look()


func interact() -> bool:
	return Near.use()
