class_name Stage
extends Node3D
## The world while a journey is open: the hero in a land, the sky over it, the roads between lands, shrines, falling and
## waking. What people, bosses, benches and diggings do lives with them; they join a land on `Land.arrived` and leave it
## on `Land.leaving`. Menus say when the hero may be steered through `hold()`.

## Something to show large for a moment: a land, a district, a shrine found.
signal banner(title: String, words: String)
## The hero fell. Wake with wake().
signal fell(killer: String)
## A shrine was used: the menus open the map with the ways on from here.
signal shrine_used(id: String)

const WALK_OFF := 0.4
const FADE := 0.35

static var now: Stage

var hero: Hero
var heavens: Heavens
var last_shrine := ""
var region := ""
var _holds: Dictionary = {}
var _curtain := ColorRect.new()
var _busy := false
var _shut_at := -10000
var _look := 0.0
var _home := Vector3.INF


func _ready() -> void:
	now = self
	name = "Stage"
	Land.root = self
	heavens = Heavens.new()
	add_child(heavens)
	var over := CanvasLayer.new()
	over.layer = 50
	add_child(over)
	_curtain.color = Color.BLACK
	_curtain.set_anchors_preset(Control.PRESET_FULL_RECT)
	_curtain.mouse_filter = Control.MOUSE_FILTER_IGNORE
	over.add_child(_curtain)
	Land.arrived.connect(_on_arrived)
	Game.changed.connect(func(part: StringName) -> void:
		if part == &"world" or part == &"flags":
			_set_doors())


## Raises the curtain on the journey that `Game` has open. Awaited.
func begin() -> void:
	last_shrine = Game.codex.get("shrine", "")
	var to := Game.zone if Zones.def(Game.zone) else "over"
	var at := Game.place
	var facing := Game.yaw
	await Land.go(to)
	hero = Hero.new()
	add_child(hero)
	hero.fell.connect(func(killer: String) -> void: fell.emit(killer))
	if at.is_finite():
		hero.place_at(at, facing)
	else:
		_to_bed()
	heavens.snap()
	await get_tree().process_frame
	await get_tree().process_frame
	await _fade(0.0)


func _exit_tree() -> void:
	if now == self:
		now = null
	Foes.clear()
	Fighter.mine = null
	Land.root = null


## A menu, a talk or a scene takes the controller, or gives it back.
func hold(why: String, on: bool) -> void:
	if on:
		_holds[why] = true
	else:
		_holds.erase(why)
	if hero:
		hero.controls = _holds.is_empty()


func held() -> bool:
	return not _holds.is_empty()


func _fade(to: float) -> void:
	var t := create_tween().set_ignore_time_scale()
	_curtain.visible = true
	t.tween_property(_curtain, "color:a", to, FADE)
	await t.finished
	_curtain.visible = to > 0.0


## Behind the curtain: `change` may put the hero anywhere, in any land. Awaited.
func behind(change: Callable) -> void:
	if _busy:
		return
	_busy = true
	hold("curtain", true)
	await _fade(1.0)
	await change.call()
	heavens.snap()
	await get_tree().process_frame
	await _fade(0.0)
	hold("curtain", false)
	_busy = false


## Puts the hero in a land, going there first if it is another one.
func put(zone: String, at: Vector3, facing: float) -> void:
	if zone != Land.zone:
		hero.dismount()
		await Land.go(zone)
	hero.place_at(at, facing)


func _to_bed() -> void:
	var bed := Land.anchor("bed", Vector3(-7.4, 0, -11.9))
	hero.place_at(bed + Vector3(0, 0, 0.6), 0.4)


# ------------------------------------------------------------------ a land

func _on_arrived(zone: String) -> void:
	region = ""
	_set_doors()
	for p: Dictionary in Zones.portals_of(zone, _where()):
		if not p.get("edge", false):
			Near.put("way_" + str(p["id"]), Vector3(p["x"], Land.floor_at(p["x"], p["z"]), p["z"]), p["label"], take_way.bind(p), float(p["r"]) + 0.4)
	for s: Dictionary in GameData.rows("shrines"):
		if s["zone"] == zone and s["id"] != "hearthfen":
			var at := Vector3(s["x"], Land.floor_at(s["x"], s["z"]), s["z"])
			Near.put("shrine_" + str(s["id"]), at, _shrine_words.bind(s), rest_at.bind(s), 2.8)
	if zone == "over":
		Near.put("bed", Land.anchor("bed", Vector3(-7.4, 0, -11.9)), "Rest", sleep, 2.4)
	if not Game.sheet.get("marks", {}).get("z", []).has(zone):
		Game.deed("zone")
	var def := Zones.def(zone)
	banner.emit(def.get("name", ""), def.get("sub", ""))


func _where() -> String:
	return "realm" if Game.shared() else "solo"


## Gates and doors stand as the world's story says.
func _set_doors() -> void:
	if Land.data == null:
		return
	for d: Dictionary in Land.data.doors:
		var flag := {"castle_gate": "gate", "nursery": "nursery", "citadel_gate": "citadel_gate"}.get(str(d["name"]), "") as String
		if flag:
			Land.scene.set_door(d["name"], not Game.flag(flag))


# ------------------------------------------------------------------ roads

func way_open(p: Dictionary) -> bool:
	return p.get("flag") == null or Game.flag(p["flag"])


func take_way(p: Dictionary) -> void:
	if _busy or hero.dead:
		return
	if not way_open(p):
		if Time.get_ticks_msec() - _shut_at > 4000:
			var why: Variant = p.get("shut")
			Game.say(why if why else "It will not open.")
			_shut_at = Time.get_ticks_msec()
		return
	await behind(func() -> void:
		await Game.beat()
		await put(p["to"], Vector3(p["tx"], 0, p["tz"]), p["tyaw"])
		await Game.beat()
		Game.save())
	if p["to"] == "castle" and not Game.flag("entered"):
		Game.try_ask("member_flag", {"flag": "entered"})
		Sound.play(&"quest")


func _physics_process(dt: float) -> void:
	if hero == null or _busy or hero.dead or held():
		return
	_look -= dt
	if _look > 0.0:
		return
	_look = 0.1
	var here := hero.flat()
	for p: Dictionary in Zones.portals_of(Land.zone, _where()):
		var d := here.distance_to(Vector2(p["x"], p["z"]))
		if d < 40.0:
			Land.fetch(p["to"])
		if p.get("edge", false) and d < p["r"]:
			if not way_open(p):
				# a shut road pushes back a step
				var back := (here - Vector2(p["x"], p["z"])).normalized() * (float(p["r"]) + WALK_OFF)
				hero.global_position = Vector3(float(p["x"]) + back.x, hero.global_position.y, float(p["z"]) + back.y)
			take_way(p)
			return
	_mood()


## Which part of the land this is, for its music and its name.
func _mood() -> void:
	var r := _region()
	if r != region:
		region = r
	Sound.ambience(Land.zone, heavens.hour(), heavens.now, heavens.open_roof(), region)
	Sound.fight(hero.combat > 0.0)


func _region() -> String:
	if Land.zone != "over":
		return Land.zone
	var p := hero.global_position
	if p.z > 145.0:
		return "castle"
	if p.x > 196.0:
		return "gate"
	if p.x > 70.0 and absf(p.z) < 34.0:
		return "bridge"
	return "forest" if p.z > 46.0 else "hearthfen"


# ------------------------------------------------------------------ rest, falling, waking

func knows_shrine(id: String) -> bool:
	return id == "hearthfen" or Game.flag("sh_" + id) or id == "forest" and Game.flag("shrine")


func _shrine_words(s: Dictionary) -> String:
	return "Rest and travel" if knows_shrine(s["id"]) else "Touch the shrine"


func rest_at(s: Dictionary) -> void:
	var id: String = s["id"]
	var first := not knows_shrine(id)
	last_shrine = id
	Game.note("shrine", id)
	await Game.beat()
	if first:
		if id == "forest":
			await Game.try_ask("member_flag", {"flag": "shrine"})
		await Game.try_ask("member_flag", {"flag": "sh_" + id})
	await Game.try_ask("shrine_rest", {"shrine": id})
	_mend()
	var at := Vector3(s["x"], Land.floor_at(s["x"], s["z"]) + 1.2, s["z"])
	Fx.burst(30, at, 2.0, Color("ffd28a"), 1.2, 0.2, 1.5, -0.5)
	Sound.bell(0.12, 523.0, at)
	Game.save()
	if first:
		banner.emit(s["name"], "Shrine found · you will wake here, and travel between shrines you know")
	else:
		shrine_used.emit(id)


func _mend() -> void:
	Game.hp = hero.max_hp
	hero.stamina = hero.max_stamina
	hero.mana = hero.max_mana


func sleep() -> void:
	if hero.combat > 0.0:
		Game.say("Not with foes about")
		return
	last_shrine = ""
	Game.note("shrine", "")
	await behind(func() -> void:
		await Game.beat()
		var r := await Game.try_ask("rest")
		if r.has("hour"):
			Game.hour = r["hour"]
			Game.day = int(r["day"])
		_mend()
		Game.save())
	Game.say("You rest. The clock moves on.")


## From the shrine we stand at to another we know.
func travel(id: String) -> void:
	await behind(func() -> void:
		await Game.beat()
		var r := await Game.try_ask("travel", {"shrine": id})
		if r.has("error"):
			return
		await put(r["zone"], Vector3(float(r["x"]) - float(Zones.def(r["zone"])["ox"]), 0, r["z"]), PI)
		last_shrine = id
		Game.note("shrine", id)
		Game.save())


## Up again after a fall: at the bed of a homestead, the door of the deep place, the last shrine, or in Hearthfen.
func wake() -> void:
	if not hero.dead or _busy:
		return
	var died := Land.zone
	var words := "Hearthfen. Still breathing."
	var zone := "over"
	var at := Land.anchor("bed", Vector3(-7.4, 0, -11.9)) if died == "over" else Vector3(-7.4, 0, -11.9)
	at += Vector3(0, 0, 0.6)
	var facing := 0.4
	var door: Dictionary = {}
	if Zones.def(died).get("indoor", false) and died != "castle":
		for p: Dictionary in GameData.rows("portals"):
			if p["to"] == died and _where() in p["where"] and not Zones.def(p["from"]).get("indoor", false):
				door = p
				break
	if _home.is_finite():
		at = _home
		facing = PI
		words = "You wake at your homestead."
	elif door:
		zone = door["from"]
		at = Vector3(door["x"], 0, float(door["z"]) - 2.5)
		facing = 0.0
	elif died == "castle" and Game.flag("entered") and not Game.flag("cookie"):
		at = Vector3(0, 0, 161)
		facing = 0.0
		words = "You wake at the castle door. The music box is still playing."
	else:
		for s: Dictionary in GameData.rows("shrines"):
			if s["id"] == last_shrine and s["id"] != "hearthfen" and knows_shrine(s["id"]):
				zone = s["zone"]
				at = Vector3(s["x"], 0, float(s["z"]) + 1.4)
				facing = PI
				words = "You wake at the shrine."
	await behind(func() -> void:
		await Game.try_ask("died")
		await put(zone, at, facing)
		hero.stand_up()
		await Game.beat()
		Game.save())
	Game.say(words)
