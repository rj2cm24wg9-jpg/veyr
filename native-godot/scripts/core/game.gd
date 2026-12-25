extends Node
## Autoload. The session: which realm answers, who is playing, where, and what is around. Everything that is a rule goes
## through ask(); nodes only show what comes back.
##
##   var r: Dictionary = await Game.ask("craft", {"recipe": "r_hatchet", "station": "bench"})
##   if r.has("error"): Game.say(r.error, "bad")

const FULL_REALM := "res://scripts/rules/realm.gd"

var realm: RefCounted
var member := "me"
## what the realm shows this member of themselves: name, level, xp, items, flags, quests... Read only.
var view: Dictionary = {}

var hero: Hero
var world: Node3D
## every foe and boss that can be fought now
var foes: Array[Node3D] = []
## the other players' heroes, by member
var friends: Dictionary = {}
var zone := "over"
## 0 to 24
var hour := 17.6
var day := 1
var weather := "clear"
## true from the moment the hero can move until the title screen
var playing := false
var online := false
## this machine's realm is the one that answers (alone, or hosting)
var host := true

var offers: Array[Interact] = []
var nearest: Interact
var prompt := ""


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	Tick.add(self, 12.0)


# ------------------------------------------------------------------ the realm

func open_realm(data: Dictionary = {}) -> void:
	if ResourceLoader.exists(FULL_REALM) and data.get("kind", "") != "local":
		var script: GDScript = load(FULL_REALM)
		realm = script.call("from_data", data) if not data.is_empty() else script.new()
	else:
		realm = LocalRealm.from_data(data) if not data.is_empty() else LocalRealm.new()
	refresh("all")


## Asks the realm to do something. Alone or hosting the answer is there at once; a guest waits for the host's.
## A refusal comes back as {"error": words for the player}.
func ask(rule: String, args: Dictionary = {}) -> Dictionary:
	var was := level()
	var r: Dictionary
	if host:
		r = realm.ask(member, rule, args)
	else:
		r = await get_node(^"/root/Net").ask(rule, args)
	if r.has("error"):
		return r
	refresh(rule)
	for id: String in r.get("got", {}):
		Events.got.emit(id, int(r.got[id]))
	if level() > was:
		Events.levelled.emit(level())
	return r


func refresh(what: String) -> void:
	if host and realm:
		view = realm.member_view(member)
	Events.view_changed.emit(what)


func items() -> Array:
	return view.get("items", [])


func count(def: String) -> int:
	var n := 0
	for s: Dictionary in items():
		if s.def == def:
			n += int(s.count)
	return n


## The table entry of what is worn in a slot, or {}.
func equipped(slot: String) -> Dictionary:
	for s: Dictionary in items():
		if s.equipped and GameData.item(s.def).get("slot", "") == slot:
			return GameData.item(s.def)
	return {}


func level() -> int:
	return int(view.get("level", 1))


func power() -> float:
	return 1.0 + 0.03 * (level() - 1)


func has_flag(id: String) -> bool:
	var f: Variant = view.get("flags", [])
	return f.has(id) or view.get("member_flags", {}).has(id)


# ------------------------------------------------------------------ words

## `kind`: "plain", "good", "bad" or "item"
func say(text: String, kind := "plain", seconds := 3.5) -> void:
	Events.said.emit(text, seconds, kind)


# ------------------------------------------------------------------ what the interact button would do

func offer(i: Interact) -> Interact:
	offers.append(i)
	return i


func withdraw(i: Interact) -> void:
	offers.erase(i)
	if nearest == i:
		nearest = null
		prompt = ""


## Twelve times a second: the best thing in reach, by rank, then by how near and how much in front of the hero it is.
func think(_dt: float) -> void:
	var best: Interact
	var score := INF
	var words := ""
	if hero and playing:
		var here := hero.global_position
		var ahead := hero.forward()
		for k in range(offers.size() - 1, -1, -1):
			var i := offers[k]
			if i.owner != null and not is_instance_valid(i.owner):
				offers.remove_at(k)
				continue
			if i.node and is_instance_valid(i.node):
				i.at = i.node.global_position
			var to := i.at - here
			var far := Vector2(to.x, to.z).length()
			if far > i.r or absf(to.y) > i.r + 1.5:
				continue
			var s := far - i.rank * 10.0 - (0.8 * ahead.dot(to / maxf(far, 0.01)))
			if s < score:
				var w := i.words()
				if w:
					score = s
					best = i
					words = w
	nearest = best
	prompt = words


func interact() -> bool:
	if nearest == null or not nearest.act.is_valid():
		return false
	nearest.act.call()
	think(0.0)
	return true
