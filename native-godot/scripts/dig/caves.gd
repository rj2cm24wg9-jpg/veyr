extends Node
## What the land's caves hold, as in the web game: the fall of ore before a mouth, the rune stone behind it, the hoard at
## the end, and the rooms' names. What was found is the hero's and in their save (Progress.marks); a wall belongs to the
## world (LandField.walls).

const WALL_REACH := 3.2
const DEEP := 10.0 ## metres under the grass before a layer says its name
const WALKED := 500 ## msec between two looks round for a cave's own map
const NAME_AGAIN := 90000 ## msec before a place says its name again, as in the web game

var main: Main
var site: DigLand
var land: LandSite
var _walls: Dictionary[String, OreWall] = {}
var _finds: Array[CaveFind] = []
var _dress: Array[CaveDress] = []
var _dark := CaveDark.new()
var _walked_at := -WALKED
var _room: CaveNet.Room ## the last room the hero came into
var _named: Dictionary[String, int] = {} ## when each place last said its name


func _ready() -> void:
	main = get_parent()
	site = main.world.site
	land = site.land
	main.player.mined.connect(_on_mined)
	_dark.hero = main.player
	_dark.land = land
	add_child(_dark)
	add_child(CaveLife.new())
	var ore := CaveOre.new()
	ore.site = site
	add_child(ore)
	site.dug.connect(func(_r: Dictionary, where: Vector3) -> void:
		for d in _dress:
			if d.laid and where.distance_to(d.room().at) < d.room().r + 3.0:
				d.laid = false)
	main.player.progress.changed.connect(_on_progress)
	land.replaced.connect(_furnish)
	_furnish()


## Sets everything in its place, for the land as it is now.
func _furnish() -> void:
	for n: Node3D in _walls.values() + _finds + _dress:
		n.free()
	_walls.clear()
	_finds.clear()
	_dress.clear()
	_room = null
	for l in _caves():
		if land.of_land().walls.has(l.id):
			_walls[l.id] = OreWall.make(l.mouth)
			land.add_child(_walls[l.id])
		for row in l.finds:
			var f := CaveFind.make(row, l.room_at(row.at).at)
			_finds.append(f)
			land.add_child(f)
		for i in l.rooms.size():
			var d := CaveDress.make(l, i)
			_dress.append(d)
			land.add_child(d)
	_on_progress()


func _caves() -> Array[CaveNet.Live]:
	return land.of_land().rock().net.live


func _physics_process(_dt: float) -> void:
	for id: String in _walls.keys():
		if not land.of_land().walls.has(id):
			_falls(_walls[id])
			_walls.erase(id)
	for f in _finds:
		if not f.placed:
			f.settle(land)
	for d in _dress:
		if not d.laid and d.room().at.distance_to(main.player.global_position) < CaveDress.SEEN:
			d.lay(land)
			break # one a step
	_name_room()


## What the map tells of the caves.
func journal() -> Array[Dictionary]:
	return CaveJournal.found(_caves(), main.player.progress.survey)


## What X would do here (Main._near).
func near(here: Vector3) -> Dictionary:
	for id: String in _walls:
		var m := _walls[id].global_position
		if here.distance_to(m) < WALL_REACH:
			return {"label": "Break the ore wall", "act": _break.bind(id)}
	var best := _find(here)
	return {} if best == null else {"label": best.words(), "act": _take.bind(best)}


func _find(here: Vector3) -> CaveFind:
	var best: CaveFind = null
	for f in _finds:
		if f.placed and not f.found and here.distance_to(f.global_position) < (CaveFind.REACH if best == null else here.distance_to(best.global_position)):
			best = f
	return best


## Is a hoard or a rune stone in reach, and nearer than that?
func is_nearer(here: Vector3, than: Vector3) -> bool:
	var f := _find(here)
	return f != null and here.distance_to(f.global_position) < here.distance_to(than)


# ------------------------------------------------------------------ the walls

## With the best pick in the pack, whatever is in the hand.
func _break(cave: String) -> void:
	if not land.of_land().walls.has(cave): # it fell this very moment
		return
	var hero := main.player
	var best := -1
	var tier := 0
	for i in hero.bag.stacks.size():
		var it: Dictionary = GameData.item(hero.bag.stacks[i].def)
		if it.get("family", "") == "pick" and int(it.tier) > tier:
			tier = int(it.tier)
			best = i
	var wall: Dictionary = land.of_land().walls[cave]
	if tier < int(wall.tier):
		main.hud.say(LandField.wall_words(wall, tier))
		Sound.play(&"deny")
		return
	if not hero.holding_pick() or int(hero.bag.equipped("main").tier) < int(wall.tier):
		hero.bag.equip(best)
	if hero.reach_down():
		hero.mine(_walls[cave].to_global(Vector3(0, 1.2, OreWall.IN - OreWall.THICK / 2.0)), Vector3.ZERO)


## Its loot is for whoever broke it, once.
func _on_mined(r: Dictionary, _where: Vector3) -> void:
	if not r.has("wall"):
		return
	var id: String = GameData.table("caves")[r.wall].vein
	for row: Dictionary in GameData.rows("veins"):
		if row.id == id and main.player.progress.mark(id):
			_give("Wall broken", id.left(2), GameData.rows("veins").size(), row)
			Sound.play(&"reward")


func _falls(w: OreWall) -> void:
	var at := w.to_global(Vector3(0, 1.2, OreWall.IN))
	Fx.burst(40, at, 5.0, Color("ffb060"), 1.0, 0.25, 4.0, 6.0)
	Sound.play(&"thud", at)
	if at.distance_to(main.player.global_position) < 12.0:
		Fx.shake_by(0.35)
		Pad.rumble(0.6, 0.8, 0.3)
	w.queue_free()


# ------------------------------------------------------------------ the finds

func _take(f: CaveFind) -> void:
	if not main.player.progress.mark(f.row.id):
		return
	var cache := f.is_cache()
	_give("Cache found" if cache else "Rune stone read", str(f.row.id).left(2), int(GameData.table("explore").explore.CACHES if cache else GameData.table("explore").explore.STONES), f.row)
	Sound.play(&"reward" if cache else &"quest")
	if cache:
		main.player.reach_down()
		Fx.burst(26, f.global_position + Vector3(0, 0.8, 0), 3.0, Color("ffd98a"), 0.9, 0.2, 3.0, 1.0)
	Pad.rumble(0.2, 0.4, 0.15)


## Pays, and says so: what it was, how many of them all this hero has by now, what was in it and what it tells.
func _give(what: String, kind: String, all: int, row: Dictionary) -> void:
	var p := main.player.progress
	var got: Array[String] = []
	for one: Array in row.get("loot", []):
		if one[0] == "coin_crown":
			p.crowns += int(one[1])
			got.append("%d crowns" % one[1])
		else:
			p.owe(one[0], int(one[1]))
			got.append("%d %s" % [one[1], GameData.item(one[0]).name])
	main.story.hand_over()
	p.changed.emit()
	var mine := p.marks.filter(func(m: String) -> bool: return m.begins_with(kind)).size()
	main.hud.finished(what, "%d of %d" % [mine, all], ", ".join(got), 6.0)
	main.hud.say(row.text, 9.0)


func _on_progress() -> void:
	for f in _finds:
		f.show_found(main.player.progress.marks.has(f.row.id))


# ------------------------------------------------------------------ the names

## Says where the hero is as they come into a room, or into a layer of the deep.
func _name_room() -> void:
	var here := main.player.global_position
	if not land.is_below(here):
		return
	for l in _caves():
		if not l.holds(here):
			continue
		_dark.air = CaveDress.look(l.id)
		if Time.get_ticks_msec() - _walked_at >= WALKED or not main.player.progress.survey.has(l.id):
			_walked_at = Time.get_ticks_msec()
			var on := CaveJournal.on_plan(l, here)
			main.player.progress.walked(l.id, on.x, on.y)
		for r in l.rooms:
			if r != _room and Vector2(here.x - r.at.x, here.z - r.at.z).length() < r.r * 0.9 and here.y < r.at.y + r.cap:
				_room = r
				_name_live(l, l.rooms.find(r))
				return
		return
	_dark.air = CaveDark.DEEP_AIR
	var layer: Dictionary = DeepRock.LAYERS[land.layer_at(here)]
	if land.land.height(here.x, here.z) - here.y > DEEP:
		_room = null
		_say_name(layer.name, "", "", layer.name)


func _name_live(l: CaveNet.Live, i: int) -> void:
	var c: Dictionary = GameData.table("caves")[l.id]
	if l.id == GlowcapGrotto.CAVE and i == GlowcapGrotto.ROOM:
		_say_name(GlowcapGrotto.table().CAVE_SKETCHES[0].title, "Sketched in your journal", "", l.id + str(i))
		return
	if i > 0:
		_say_name(GameData.table("cave_layouts")[l.id].rooms[i].name, c.name, "", l.id + str(i))
		return
	var hard := "%s · Lv %d–%d" % [GameData.table("cave_rules").caves.CAVE_TIERS[c.tier].name, c.level[0], c.level[1]]
	_say_name(c.name, hard, warning(c, main.player.progress.level()), l.id)


## How a cave reads to a hero of this level, or "" when it suits them (caveWarning).
static func warning(c: Dictionary, level: int) -> String:
	if level < int(c.level[0]) - 3:
		return "Far beyond you. Whatever lives here will kill you."
	if level < int(c.level[0]):
		return "Above your level. Go carefully."
	if level > int(c.level[1]) + 4:
		return "Beneath you now. Little here will trouble you."
	return ""


func _say_name(title: String, under: String, more: String, id: String) -> void:
	var now := Time.get_ticks_msec()
	if now - _named.get(id, -NAME_AGAIN) >= NAME_AGAIN:
		main.hud.finished(title, under, more, 4.5)
	_named[id] = now
