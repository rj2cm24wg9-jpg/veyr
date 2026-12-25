class_name Travel
extends Node3D
## Shrines to rest and wake at and to travel between, the ways from land to land, chests and rune stones, and the map as
## it is walked. A land is art/zones/<id>.scn; while there is none, its road says it is not open yet.

const FADE := 0.4
const NOT_YET := "That road is not open yet."
const SHUT_WAIT := 6.0

## the last shrine visited in this life: where the hero wakes
var last := ""
var walked: Dictionary = {} ## zone -> cells, see Survey

var _home: Node3D ## Hearthfen, kept while the hero is elsewhere, with everything dug there
var _offers: Array[Interact] = []
var _edges: Array[Dictionary] = []
var _shrines: Array[Dictionary] = []
var _stones := Node3D.new()
var _dark := ColorRect.new()
var _panel: DialoguePanel
var _going := false
var _said := 0.0
var _hz := 0
var _wake: Dictionary = {}


func _ready() -> void:
	_home = Play.world
	add_child(_stones)
	var over := CanvasLayer.new()
	over.layer = 90
	add_child(over)
	_dark.color = Color("0f0c13", 0.0)
	_dark.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_dark.set_anchors_preset(Control.PRESET_FULL_RECT)
	over.add_child(_dark)
	_panel = DialoguePanel.new()
	add_child(_panel)
	Events.zone_entered.connect(_furnish)
	Events.travel_wanted.connect(to_shrine)
	Events.hero_fell.connect(_on_fell)
	Events.hero_rose.connect(_on_rose)
	Tick.add(self, 6.0)


func _exit_tree() -> void:
	if is_instance_valid(_home) and not _home.is_inside_tree():
		_home.queue_free()


# ------------------------------------------------------------------ what a land has

## Puts out this land's shrines, ways, chests and stones. Done while the land comes in, never in play.
func _furnish(zone: String) -> void:
	for o in _offers:
		Play.withdraw(o)
	_offers.clear()
	_edges.clear()
	for n in _stones.get_children():
		n.free()
	_shrines = Places.of("shrines", zone, true)
	for s in _shrines:
		var bed: bool = s.id == "hearthfen"
		var where := str(s.name).to_lower().trim_prefix("the ")
		_offer(s.at, "Rest (your bedroll)" if bed else "Rest at the " + where, _rest.bind(s), 2.0 if bed else 2.6, 1)
		if bed:
			_bedroll(s.at)
		else:
			_shrine(s.at)
	for p in Places.of("portals", zone, true, "from"):
		if p.get("edge") or p.at != Vector3(p.x, p.at.y, p.z):
			_edges.append(p)
		else:
			_offer(p.at, str(p.label), enter.bind(p), float(p.r))
		_mouth(p.at)
	for f in Places.of("finds", zone):
		var chest: bool = f.kind == "cache"
		var node := _chest(f.at) if chest else _rune(f.at)
		var open: bool = f.id in Play.view.get("finds", [])
		_lid(node, open and chest)
		_offer(f.at, func() -> String:
			if chest:
				return "" if f.id in Play.view.get("finds", []) else "Open the cache"
			return "Read the rune stone", _find.bind(f, node), 2.2)
	for c in Places.of("caches", zone):
		var node := _chest(c.at)
		_lid(node, Play.view.get("member_flags", {}).has(c.id))
		_offer(c.at, func() -> String:
			return "" if Play.view.get("member_flags", {}).has(c.id) else ("Open your chest" if c.id == "chest" else "Search"),
			_open.bind(c, node), 1.8 if c.id == "chest" else 2.0)
	Batch.join(_stones)


func _offer(at: Vector3, label: Variant, act: Callable, r: float, rank := 0) -> void:
	var i := Interact.make(at, label, act, r)
	i.owner = self
	i.rank = rank
	_offers.append(Play.offer(i))


func _find(f: Dictionary, node: Node3D) -> void:
	var before: Array = Play.view.get("finds", [])
	var known: bool = f.id in before
	if not known:
		var r := await Play.ask("find", {"id": f.id})
		if r.has("error"):
			Play.say(r.error, "bad")
			return
	if f.kind == "cache":
		_lid(node, true)
	Play.say(str(f.text), "plain", 7.0)
	if known:
		return
	var n := 0
	var m := 0
	for row: Dictionary in Places.table("finds"):
		if row.kind == f.kind:
			m += 1
			n += int(row.id in Play.view.get("finds", []))
	Play.say("%s %d of %d" % ["Cache found." if f.kind == "cache" else "Rune stone read.", n, m], "good")


func _open(c: Dictionary, node: Node3D) -> void:
	var r := await Play.ask("member_flag", {"flag": c.id})
	if r.has("error"):
		Play.say(r.error, "bad")
		return
	_lid(node, true)


# ------------------------------------------------------------------ resting and travelling

static func knows(shrine: String) -> bool:
	return WorldRules.known(Play.view.get("member_flags", {}), shrine)


func _rest(s: Dictionary) -> void:
	if _going or Play.hero.hp <= 0.0:
		return
	var bed: bool = s.id == "hearthfen"
	var r := await Play.ask("rest" if bed else "shrine_rest", {} if bed else {"shrine": s.id})
	if r.has("error"):
		Play.say(r.error, "bad")
		return
	last = s.id
	if bed:
		await _dim(1.0)
		Play.hour = float(r.hour)
		Play.day = int(r.day)
		get_tree().call_group(&"daylight", &"settle")
		await _dim(0.0)
	Play.hero.hp = float(r.get("hp", Play.hero.max_hp()))
	Play.say("You rest. Mended.", "good")
	_ask_where(s)


## The other shrines the hero knows, to choose from with the stick.
func _ask_where(here: Dictionary) -> void:
	var to: Array = []
	var names: Array = []
	for s: Dictionary in Places.table("shrines"):
		if s.id != here.id and knows(s.id):
			to.append(s.id)
			names.append("%s, %s" % [s.name, Places.zone_name(s.zone)])
	if to.is_empty() or _panel.open or Pad.mode != "play":
		return
	to = to.slice(0, DialoguePanel.ROWS - 1)
	names = names.slice(0, DialoguePanel.ROWS - 1) + ["Stay here"]
	_panel.say(here.name, "", [], Callable(), names, func(i: int) -> void:
		_panel.close()
		if i < to.size():
			to_shrine(to[i]))


func to_shrine(shrine: String) -> void:
	var s := Places.find("shrines", shrine)
	if s.is_empty() or _going:
		return
	if not opened(s.zone):
		Play.say(NOT_YET)
		return
	var r := await Play.ask("travel", {"shrine": shrine})
	if r.has("error"):
		Play.say(r.error, "bad")
		return
	last = shrine
	await go(str(r.zone), Vector2(r.x, r.z), 0.0, str(s.name))


## Through a way that is walked up to and entered.
func enter(p: Dictionary) -> void:
	if p.get("flag") and not Play.has_flag(p.flag):
		Play.say(str(p.get("shut", NOT_YET)))
	elif not opened(p.to):
		Play.say(NOT_YET)
	else:
		await go(p.to, Vector2(p.tx, p.tz), float(p.get("tyaw", 0.0)), Places.zone_name(p.to))


## The scene of a land, or "" while it has none.
static func scene_of(zone: String) -> String:
	for end: String in ["scn", "tscn"]:
		var path := "res://art/zones/%s.%s" % [zone, end]
		if ResourceLoader.exists(path):
			return path
	return ""


func opened(zone: String) -> bool:
	return zone == "over" or zone == Play.zone or scene_of(zone) != ""


## Takes the hero somewhere, in this land or another, behind a short dark.
func go(zone: String, at: Vector2, yaw: float, words := "") -> void:
	if _going or not opened(zone):
		return
	_going = true
	var h := Play.hero
	h.set_physics_process(false)
	await _dim(1.0)
	if zone != Play.zone:
		await _swap(zone)
	if is_instance_valid(h):
		var p := Places.inside(at)
		h.global_position = Vector3(p.x, Play.world.height_at(p.x, p.y) + 0.1, p.y)
		h.velocity = Vector3.ZERO
		h.face(Vector3(sin(yaw), 0, cos(yaw)))
		h.reset_physics_interpolation()
		h.set_physics_process(true)
	_going = false
	if words:
		Play.say(words, "good")
	await _dim(0.0)


## The next land is read on a thread while the screen is dark; Hearthfen is put aside whole, not thrown away.
func _swap(zone: String) -> void:
	var next: Node3D = _home
	if zone != "over":
		var path := scene_of(zone)
		ResourceLoader.load_threaded_request(path, "PackedScene", true)
		while ResourceLoader.load_threaded_get_status(path) == ResourceLoader.THREAD_LOAD_IN_PROGRESS:
			await get_tree().process_frame
		var scene := ResourceLoader.load_threaded_get(path) as PackedScene
		if scene == null:
			Play.say(NOT_YET)
			return
		next = scene.instantiate()
	Events.zone_left.emit(Play.zone)
	var was: Node3D = Play.world
	was.get_parent().remove_child(was)
	if was != _home:
		was.queue_free()
	get_parent().add_child(next)
	get_parent().move_child(next, 0)
	Play.world = next
	Play.zone = zone
	Play.hero.site = next.get(&"site")
	Events.zone_entered.emit(zone)


func _dim(to: float) -> void:
	var t := create_tween().set_pause_mode(Tween.TWEEN_PAUSE_PROCESS)
	t.tween_property(_dark, "color:a", to, FADE)
	await t.finished


# ------------------------------------------------------------------ where the hero wakes (web data/death.ts)

## {zone, at, words}
func wake_place() -> Dictionary:
	var fell := Play.zone
	if Places.table_zones().get(fell, {}).get("indoor", false):
		for p: Dictionary in Places.table("portals"):
			if p.to == fell and not Places.table_zones()[p.from].indoor and (fell != "castle" or not Play.has_flag("cookie")):
				var words := "You wake at the castle door. The music box is still playing." if fell == "castle" else "You wake outside %s." % Places.zone_name(fell)
				return {"zone": p.from, "at": Vector2(p.x, p.z - 4.0), "words": words}
	var s := Places.find("shrines", last)
	if not s.is_empty() and last != "hearthfen" and opened(s.zone):
		return {"zone": s.zone, "at": Vector2(s.x, s.z + 1.5), "words": "You wake at the shrine."}
	return {"zone": "over", "at": Vector2.INF, "words": "Hearthfen. Still breathing."}





func _on_fell() -> void:
	_panel.close()
	_wake = wake_place()
	if _wake.at != Vector2.INF and _wake.zone == Play.zone:
		var p := Places.inside(_wake.at)
		Play.hero.home = Vector3(p.x, Play.world.height_at(p.x, p.y) + 0.1, p.y)
	else:
		Play.hero.home = (_home as Hearthfen).spawn + Vector3(0, 0.1, 0)


func _on_rose() -> void:
	if _wake.is_empty():
		return
	Play.say(_wake.words)
	if _wake.zone != Play.zone:
		var at: Vector2 = _wake.at
		if at == Vector2.INF:
			at = Vector2(Play.hero.home.x, Play.hero.home.z)
		go(_wake.zone, at, 0.0)
	_wake = {}


# ------------------------------------------------------------------ walking

func think(dt: float) -> void:
	var h := Play.hero
	if h == null or not Play.playing or _going or h.hp <= 0.0:
		return
	_said = maxf(0.0, _said - dt)
	for s in _shrines:
		if h.global_position.distance_to(s.at) < 3.0:
			if not knows(s.id):
				Play.ask("member_flag", {"flag": "sh_" + s.id})
				if s.id == "forest":
					Play.ask("member_flag", {"flag": "shrine"})
				last = s.id
				Play.say("Shrine found · you will wake here, and travel between shrines you know", "good", 6.0)
	for p in _edges:
		var off := h.global_position - (p.at as Vector3)
		off.y = 0.0
		if off.length() < maxf(p.r, 3.0):
			_edge(p, off)
	_hz += 1
	if _hz % 3 == 0:
		_walk(h.global_position)


## A road is taken by walking it. A shut one gives a word and a step back.
func _edge(p: Dictionary, off: Vector3) -> void:
	var shut: bool = p.get("flag") and not Play.has_flag(p.flag)
	if not shut and opened(p.to):
		enter(p)
		return
	if _said <= 0.0:
		_said = SHUT_WAIT
		Play.say(str(p.get("shut", NOT_YET)) if shut else NOT_YET)


func _walk(at: Vector3) -> void:
	var land: Dictionary = Places.table_zones().get(Play.zone, {}).get("bounds", {})
	if land.is_empty():
		return
	if not walked.has(Play.zone):
		walked[Play.zone] = Survey.read("")
	Survey.walk(walked[Play.zone], land, at.x, at.z)


## Whether the hero has been near enough to a place to have it on the map.
func seen(x: float, z: float) -> bool:
	return walked.has(Play.zone) and Survey.seen(walked[Play.zone], Places.table_zones()[Play.zone].bounds, x, z)


func to_data() -> Dictionary:
	var out: Dictionary = {}
	for z: String in walked:
		out[z] = Survey.write(walked[z])
	var at := Play.hero.global_position
	return {"last": last, "survey": out, "zone": Play.zone, "x": at.x, "z": at.z}


func from_data(d: Dictionary) -> void:
	last = str(d.get("last", ""))
	walked.clear()
	for z: String in d.get("survey", {}):
		walked[z] = Survey.read(str(d.survey[z]))
	var zone := str(d.get("zone", "over"))
	if zone != Play.zone and opened(zone):
		go.call_deferred(zone, Vector2(d.get("x", 0.0), d.get("z", 0.0)), 0.0)


# ------------------------------------------------------------------ greybox

func _place(at: Vector3) -> Node3D:
	var n := Node3D.new()
	n.position = at
	_stones.add_child(n)
	return n


func _bedroll(at: Vector3) -> void:
	var n := _place(at)
	n.rotation.y = 0.4
	Kit.put(n, Kit.box(Vector3(0.85, 0.1, 1.9)), Vector3(0, 0.06, 0), Color("6b4a4a"))
	Kit.put(n, Kit.box(Vector3(0.87, 0.08, 1.1)), Vector3(0, 0.12, -0.35), Color("55607a"))
	Kit.put(n, Kit.tube(0.14, 0.14, 0.75, 8), Vector3(0, 0.2, 0.8), Kit.BONE, Vector3(0, 0, PI / 2))


## Five leaning stones and a flame that does not go out.
func _shrine(at: Vector3) -> void:
	var n := _place(at)
	for i in 5:
		var a := TAU * i / 5.0
		Kit.put(n, Kit.box(Vector3(0.5, 1.5 + 0.5 * (i % 3), 0.35)), Vector3(sin(a) * 1.7, 0.8, cos(a) * 1.7), Kit.STONE, Vector3(0.12, a, 0.08))
	Kit.put(n, Kit.tube(0.35, 0.5, 0.8, 8), Vector3(0, 0.4, 0), Kit.STONE)
	Kit.put(n, Kit.tube(0.0, 0.16, 0.45, 6), Vector3(0, 1.05, 0), Color("ff9a4a"), Vector3.ZERO, 3.0)


## Two posts and a lintel, dark between them.
func _mouth(at: Vector3) -> void:
	var n := _place(at)
	for s: float in [-1.0, 1.0]:
		Kit.put(n, Kit.box(Vector3(0.6, 3.0, 0.7)), Vector3(s * 1.7, 1.5, 0.6), Kit.STONE, Vector3(0, 0, s * 0.06))
	Kit.put(n, Kit.box(Vector3(4.4, 0.6, 0.9)), Vector3(0, 3.1, 0.6), Kit.STONE)
	Kit.put(n, Kit.box(Vector3(2.9, 2.8, 0.1)), Vector3(0, 1.4, 0.8), Color("120e16"))


func _chest(at: Vector3) -> Node3D:
	var n := _place(at)
	Kit.put(n, Kit.box(Vector3(0.95, 0.5, 0.6)), Vector3(0, 0.25, 0), Kit.TIMBER)
	Kit.put(n, Kit.box(Vector3(1.0, 0.08, 0.64)), Vector3(0, 0.42, 0), Kit.COPPER)
	var lid := Node3D.new()
	lid.name = "Lid"
	lid.position = Vector3(0, 0.5, -0.3)
	lid.set_meta(&"loose", true)
	n.add_child(lid)
	Kit.put(lid, Kit.box(Vector3(0.95, 0.16, 0.6)), Vector3(0, 0.08, 0.3), Kit.TIMBER.darkened(0.15))
	return n


func _lid(chest: Node3D, open: bool) -> void:
	var lid := chest.get_node_or_null(^"Lid") as Node3D
	if lid:
		lid.rotation.x = -1.9 if open else 0.0


func _rune(at: Vector3) -> Node3D:
	var n := _place(at)
	Kit.put(n, Kit.box(Vector3(0.9, 1.9, 0.4)), Vector3(0, 0.9, 0), Kit.STONE, Vector3(0.05, 0.3, 0.06))
	for i in 3:
		Kit.put(n, Kit.box(Vector3(0.4 - 0.08 * i, 0.05, 0.44)), Vector3(0, 0.8 + 0.28 * i, 0), Kit.GOLD, Vector3(0.05, 0.3, 0.06), 0.6)
	return n
